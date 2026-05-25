import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore } from '@nanostores/react';
import type { FileMap } from '~/lib/stores/files';
import { filesStore } from '~/lib/stores/files';
import { selectedAssetsStore, toggleAssetSelection, clearAssetSelection } from '~/lib/stores/asset-selection';
import { classNames } from '~/utils/classNames';
import { createScopedLogger, renderLogger } from '~/utils/logger';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { toast } from 'react-toastify';
import { WORK_DIR } from '~/utils/constants';
import { currentProjectId } from '~/lib/persistence/useChatHistory';

const logger = createScopedLogger('FileTree');

const NODE_PADDING_LEFT = 8;
const DEFAULT_HIDDEN_FILES = [/\/node_modules\//, /\/\.next/, /\/\.astro/];

interface Props {
  files?: FileMap;
  selectedFile?: string;
  onFileSelect?: (filePath: string) => void;
  rootFolder?: string;
  hideRoot?: boolean;
  collapsed?: boolean;
  allowFolderSelection?: boolean;
  hiddenFiles?: Array<string | RegExp>;
  unsavedFiles?: Set<string>;
  className?: string;
  onFilesAdded?: () => void;
}

export const FileTree = memo(
  ({
    files: filesProp,
    onFileSelect,
    selectedFile,
    rootFolder = '/',
    hideRoot = true,
    collapsed = false,
    allowFolderSelection = false,
    hiddenFiles,
    className,
    unsavedFiles,
    onFilesAdded,
  }: Props) => {
    renderLogger.trace('FileTree');

    // Always read directly from the store for reactivity
    const storeFiles = useStore(filesStore.files);
    // Use store files (always reactive), fall back to prop if store is empty
    const files = Object.keys(storeFiles).length > 0 ? storeFiles : (filesProp ?? {});
    
    // Asset selection state
    const selectedAssets = useStore(selectedAssetsStore);
    
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; folderPath: string; itemPath?: string; itemType?: 'file' | 'folder' } | null>(null);
    const [showCreateDialog, setShowCreateDialog] = useState<{ type: 'file' | 'folder'; folderPath: string } | null>(null);
    const [inputValue, setInputValue] = useState('');
    const [dragOverPath, setDragOverPath] = useState<string | null>(null);

    const computedHiddenFiles = useMemo(() => [...DEFAULT_HIDDEN_FILES, ...(hiddenFiles ?? [])], [hiddenFiles]);

    const fileList = useMemo(() => {
      return buildFileList(files, rootFolder, hideRoot, computedHiddenFiles);
    }, [files, rootFolder, hideRoot, computedHiddenFiles]);

    const [collapsedFolders, setCollapsedFolders] = useState(() => {
      // Always start with all folders collapsed by default
      return new Set(fileList.filter((item) => item.kind === 'folder').map((item) => item.fullPath));
    });

    useEffect(() => {
      if (collapsed) {
        setCollapsedFolders(new Set(fileList.filter((item) => item.kind === 'folder').map((item) => item.fullPath)));
        return;
      }

      // Keep folders collapsed by default, only expand if explicitly requested
      setCollapsedFolders((prevCollapsed) => {
        const newCollapsed = new Set<string>();

        for (const folder of fileList) {
          if (folder.kind === 'folder') {
            // Keep all folders collapsed by default
            newCollapsed.add(folder.fullPath);
          }
        }

        return newCollapsed;
      });
    }, [fileList, collapsed]);

    const filteredFileList = useMemo(() => {
      const list = [];

      let lastDepth = Number.MAX_SAFE_INTEGER;

      for (const fileOrFolder of fileList) {
        const depth = fileOrFolder.depth;

        // if the depth is equal we reached the end of the collaped group
        if (lastDepth === depth) {
          lastDepth = Number.MAX_SAFE_INTEGER;
        }

        // ignore collapsed folders
        if (collapsedFolders.has(fileOrFolder.fullPath)) {
          lastDepth = Math.min(lastDepth, depth);
        }

        // ignore files and folders below the last collapsed folder
        if (lastDepth < depth) {
          continue;
        }

        list.push(fileOrFolder);
      }

      return list;
    }, [fileList, collapsedFolders]);

    const toggleCollapseState = (fullPath: string) => {
      setCollapsedFolders((prevSet) => {
        const newSet = new Set(prevSet);

        if (newSet.has(fullPath)) {
          newSet.delete(fullPath);
        } else {
          newSet.add(fullPath);
        }

        return newSet;
      });
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, folderPath: string) => {
      const uploadedFiles = e.currentTarget.files;
      if (!uploadedFiles) return;

      try {
        let uploadedCount = 0;

        for (let i = 0; i < uploadedFiles.length; i++) {
          const file = uploadedFiles[i];
          const isImage = file.type.startsWith('image/');
          const isVideo = file.type.startsWith('video/');
          const isAudio = file.type.startsWith('audio/');
          const isBinary = isImage || isVideo || isAudio;

          if (isBinary) {
            // Upload to Cloudinary directly from browser (avoids proxying large files)
            toast.info(`Uploading ${file.name}...`, { autoClose: false, toastId: `upload-${file.name}` });

            try {
              // Step 1: Get signed upload token from server
              const signRes = await fetch('/api/assets/sign', { method: 'POST' });
              const signData = await signRes.json() as any;

              if (!signData.uploadUrl) {
                toast.update(`upload-${file.name}`, { render: `Failed to get upload token`, type: 'error', autoClose: 3000 });
                continue;
              }

              // Step 2: Upload directly to Cloudinary with progress
              const url = await new Promise<string>((resolve, reject) => {
                const formData = new FormData();
                formData.append('file', file);
                formData.append('api_key', signData.apiKey);
                formData.append('timestamp', signData.timestamp);
                formData.append('signature', signData.signature);
                formData.append('folder', signData.folder);

                const xhr = new XMLHttpRequest();
                xhr.open('POST', signData.uploadUrl);

                xhr.upload.onprogress = (e) => {
                  if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 100);
                    toast.update(`upload-${file.name}`, {
                      render: `Uploading ${file.name}... ${pct}%`,
                      progress: pct / 100,
                    });
                  }
                };

                xhr.onload = () => {
                  if (xhr.status === 200) {
                    const result = JSON.parse(xhr.responseText);
                    resolve(result.secure_url);
                  } else {
                    reject(new Error(`Upload failed: ${xhr.status}`));
                  }
                };

                xhr.onerror = () => reject(new Error('Network error'));
                xhr.send(formData);
              });

              toast.update(`upload-${file.name}`, {
                render: `✅ ${file.name} uploaded`,
                type: 'success',
                autoClose: 2000,
                progress: undefined,
              });

              // Save to file store
              const virtualPath = `/assets/${file.name}`;
              const { filesStore: store } = await import('~/lib/stores/files');
              await store.createDirectory('assets');
              await store.saveFile(virtualPath, url);

              // Also save to user_assets DB
              try {
                await fetch('/api/assets', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: file.name,
                    url,
                    thumbnail_url: url,
                    mime_type: file.type,
                    file_size: file.size,
                    source: 'upload',
                  }),
                });
              } catch {}

              console.log('[FileTree] Asset uploaded directly:', virtualPath, '→', url);
              uploadedCount++;
            } catch (err) {
              toast.update(`upload-${file.name}`, {
                render: `Failed to upload ${file.name}`,
                type: 'error',
                autoClose: 3000,
              });
              console.error('[FileTree] Direct upload error:', err);
            }
          } else {
            // Text files go directly into the store
            let cleanFolderPath = folderPath;
            if (cleanFolderPath.startsWith(WORK_DIR)) {
              cleanFolderPath = cleanFolderPath.slice(WORK_DIR.length);
            }
            cleanFolderPath = cleanFolderPath.replace(/^\//, '');

            const filePath = `/${cleanFolderPath ? `${cleanFolderPath}/${file.name}` : file.name}`;
            const content = await file.text();
            const { filesStore: store } = await import('~/lib/stores/files');
            await store.saveFile(filePath, content);
            uploadedCount++;
            console.log('[FileTree] Text file saved:', filePath);
          }
        }

        if (uploadedCount > 0) {
          toast.success(`Uploaded ${uploadedCount} file(s)`);
          await persistFilesToDatabase();
          onFilesAdded?.();
        }
      } catch (error) {
        console.error('[FileTree] Upload error:', error);
        toast.error('Failed to upload files');
      }

      e.currentTarget.value = '';
    };

    const handleCreateFile = async (folderPath: string, fileName: string) => {
      if (!fileName.trim()) return;

      try {
        const { filesStore } = await import('~/lib/stores/files');
        // Remove WORK_DIR prefix if it exists
        let cleanFolderPath = folderPath;
        if (cleanFolderPath.startsWith(WORK_DIR)) {
          cleanFolderPath = cleanFolderPath.slice(WORK_DIR.length);
        }
        // Remove leading slash
        cleanFolderPath = cleanFolderPath.replace(/^\//, '');
        
        const filePath = cleanFolderPath ? `${cleanFolderPath}/${fileName}` : fileName;
        await filesStore.saveFile(filePath, '');
        console.log('[FileTree] Created file:', filePath);
        toast.success(`Created file: ${fileName}`);
        onFilesAdded?.();
      } catch (error) {
        console.error('[FileTree] Create file error:', error);
        toast.error('Failed to create file');
      }

      setShowCreateDialog(null);
      setInputValue('');
    };

    const handleCreateFolder = async (folderPath: string, folderName: string) => {
      if (!folderName.trim()) return;

      try {
        const { filesStore } = await import('~/lib/stores/files');
        // Remove WORK_DIR prefix if it exists
        let cleanFolderPath = folderPath;
        if (cleanFolderPath.startsWith(WORK_DIR)) {
          cleanFolderPath = cleanFolderPath.slice(WORK_DIR.length);
        }
        // Remove leading slash
        cleanFolderPath = cleanFolderPath.replace(/^\//, '');
        
        const newFolderPath = cleanFolderPath ? `${cleanFolderPath}/${folderName}` : folderName;
        await filesStore.createDirectory(newFolderPath);
        console.log('[FileTree] Created folder:', newFolderPath);
        toast.success(`Created folder: ${folderName}`);
        onFilesAdded?.();
      } catch (error) {
        console.error('[FileTree] Create folder error:', error);
        toast.error('Failed to create folder');
      }

      setShowCreateDialog(null);
      setInputValue('');
    };

    const handleDelete = async (itemPath: string, itemType: 'file' | 'folder') => {
      try {
        const { filesStore } = await import('~/lib/stores/files');
        // Normalize: ensure path starts with / (files are stored with leading slash)
        let cleanPath = itemPath;
        if (cleanPath.startsWith(WORK_DIR)) {
          cleanPath = cleanPath.slice(WORK_DIR.length);
        }
        if (!cleanPath.startsWith('/')) {
          cleanPath = '/' + cleanPath;
        }

        if (itemType === 'folder') {
          await filesStore.deleteDirectory(cleanPath);
          console.log('[FileTree] Deleted folder:', cleanPath);
          toast.success(`Deleted folder: ${itemPath.split('/').pop()}`);
        } else {
          await filesStore.deleteFile(cleanPath);
          console.log('[FileTree] Deleted file:', cleanPath);
          toast.success(`Deleted file: ${itemPath.split('/').pop()}`);
        }
        
        // Persist to database
        const { exportFiles } = await import('~/lib/runtime/file-operations');
        const updatedFiles = await exportFiles();
        const projectId = currentProjectId.get();
        if (projectId) {
          await fetch('/api/project/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectId, files: updatedFiles }),
          });
        }
        
        onFilesAdded?.();
      } catch (error) {
        console.error('[FileTree] Delete error:', error);
        toast.error('Failed to delete');
      }

      setContextMenu(null);
    };

    // Persist all current files to database immediately
    const persistFilesToDatabase = async () => {
      try {
        const projectId = currentProjectId.get();
        if (!projectId) {
          console.log('[FileTree] No projectId, skipping persist');
          return;
        }

        // Use dynamic import to always get the singleton instance
        const { filesStore: store } = await import('~/lib/stores/files');
        const allFiles = store.exportFiles();
        
        console.log('[FileTree] Persisting', Object.keys(allFiles).length, 'files to database');

        const response = await fetch('/api/project/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, files: allFiles }),
        });

        if (response.ok) {
          console.log('[FileTree] ✅ Files persisted to database:', Object.keys(allFiles).length);
        } else {
          console.error('[FileTree] Failed to persist files to database');
        }
      } catch (error) {
        console.error('[FileTree] Error persisting files:', error);
      }
    };

    const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverPath(WORK_DIR);
    };

    const handleDragLeave = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverPath(null);
    };

    const handleDrop = async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverPath(null);

      const droppedFiles = e.dataTransfer.files;
      if (!droppedFiles || droppedFiles.length === 0) return;

      try {
        let uploadedCount = 0;

        for (let i = 0; i < droppedFiles.length; i++) {
          const file = droppedFiles[i];
          const isImage = file.type.startsWith('image/');
          const isVideo = file.type.startsWith('video/');
          const isAudio = file.type.startsWith('audio/');
          const isBinary = isImage || isVideo || isAudio;

          if (isBinary) {
            toast.info(`Uploading ${file.name}...`, { autoClose: false, toastId: `upload-${file.name}` });

            try {
              const signRes = await fetch('/api/assets/sign', { method: 'POST' });
              const signData = await signRes.json() as any;

              const url = await new Promise<string>((resolve, reject) => {
                const fd = new FormData();
                fd.append('file', file);
                fd.append('api_key', signData.apiKey);
                fd.append('timestamp', signData.timestamp);
                fd.append('signature', signData.signature);
                fd.append('folder', signData.folder);

                const xhr = new XMLHttpRequest();
                xhr.open('POST', signData.uploadUrl);

                xhr.upload.onprogress = (e) => {
                  if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 100);
                    toast.update(`upload-${file.name}`, {
                      render: `Uploading ${file.name}... ${pct}%`,
                      progress: pct / 100,
                    });
                  }
                };

                xhr.onload = () => {
                  if (xhr.status === 200) {
                    resolve(JSON.parse(xhr.responseText).secure_url);
                  } else {
                    reject(new Error(`Upload failed: ${xhr.status}`));
                  }
                };
                xhr.onerror = () => reject(new Error('Network error'));
                xhr.send(fd);
              });

              toast.update(`upload-${file.name}`, { render: `✅ ${file.name} uploaded`, type: 'success', autoClose: 2000, progress: undefined });

              const virtualPath = `/assets/${file.name}`;
              await filesStore.createDirectory('assets');
              await filesStore.saveFile(virtualPath, url);

              try {
                await fetch('/api/assets', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: file.name, url, thumbnail_url: url, mime_type: file.type, file_size: file.size, source: 'upload' }),
                });
              } catch {}

              uploadedCount++;
            } catch (err) {
              toast.update(`upload-${file.name}`, { render: `Failed to upload ${file.name}`, type: 'error', autoClose: 3000 });
            }
          } else {
            const filePath = `/${file.name}`;
            const content = await file.text();
            await filesStore.saveFile(filePath, content);
            uploadedCount++;
          }
        }

        if (uploadedCount > 0) {
          toast.success(`Uploaded ${uploadedCount} file(s)`);
          await persistFilesToDatabase();
          onFilesAdded?.();
        }
      } catch (error) {
        console.error('[FileTree] Drag-drop upload error:', error);
        toast.error('Failed to upload files via drag and drop');
      }
    };

    return (
      <div className={classNames('text-sm overflow-y-auto flex flex-col', className)}>
        {/* Select All bar — shown when there are Cloudinary assets */}
        {(() => {
          const assetFiles = filteredFileList.filter(f => {
            if (f.kind !== 'file') return false;
            const entry = storeFiles[f.fullPath];
            return entry?.type === 'file' && typeof entry.content === 'string' && entry.content.startsWith('https://res.cloudinary.com');
          });
          if (assetFiles.length === 0) return null;
          const allSelected = assetFiles.every(f => selectedAssets.some(a => a.path === f.fullPath));
          return (
            <div className="flex items-center justify-between px-2 py-1 border-b border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 flex-shrink-0">
              <span className="text-xs text-bolt-elements-textTertiary">
                {selectedAssets.length > 0 ? `${selectedAssets.length} selected` : `${assetFiles.length} asset${assetFiles.length > 1 ? 's' : ''}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (allSelected) {
                      clearAssetSelection();
                    } else {
                      const toSelect = assetFiles.map(f => {
                        const entry = storeFiles[f.fullPath] as any;
                        return { path: f.fullPath, name: f.name, url: entry.content };
                      });
                      selectedAssetsStore.set(toSelect);
                    }
                  }}
                  className="text-xs text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                  style={{ background: 'transparent', border: 'none' }}
                >
                  {allSelected ? 'Deselect all' : 'Select all'}
                </button>
                {selectedAssets.length > 0 && (
                  <button
                    onClick={() => clearAssetSelection()}
                    className="text-xs text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary transition-colors"
                    style={{ background: 'transparent', border: 'none' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          );
        })()}
        <div 
          className={classNames('flex-1 overflow-y-auto relative', dragOverPath ? 'bg-bolt-elements-background-depth-2/50 border-2 border-dashed border-bolt-elements-borderColor' : '')}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onContextMenu={(e) => {
            // Allow right-click on empty space to show context menu for root
            if ((e.target as HTMLElement).className.includes('flex-1')) {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, folderPath: WORK_DIR });
            }
          }}
        >
          {filteredFileList.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-bolt-elements-textSecondary p-4">
              <div className="i-ph:folder-open text-4xl mb-2 opacity-50" />
              <p className="text-sm text-center">No files yet</p>
              <p className="text-xs text-center mt-1 opacity-75">Right-click to upload or create files</p>
            </div>
          ) : (
            <>
              {filteredFileList.map((fileOrFolder) => {
                switch (fileOrFolder.kind) {
                  case 'file': {
                    return (
                      <File
                        key={fileOrFolder.id}
                        selected={selectedFile === fileOrFolder.fullPath}
                        file={fileOrFolder}
                        unsavedChanges={unsavedFiles?.has(fileOrFolder.fullPath)}
                        onClick={() => {
                          onFileSelect?.(fileOrFolder.fullPath);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({ x: e.clientX, y: e.clientY, folderPath: fileOrFolder.fullPath, itemPath: fileOrFolder.fullPath, itemType: 'file' });
                        }}
                        onDelete={() => handleDelete(fileOrFolder.fullPath, 'file')}
                      />
                    );
                  }
                  case 'folder': {
                    return (
                      <Folder
                        key={fileOrFolder.id}
                        folder={fileOrFolder}
                        selected={allowFolderSelection && selectedFile === fileOrFolder.fullPath}
                        collapsed={collapsedFolders.has(fileOrFolder.fullPath)}
                        onClick={() => {
                          toggleCollapseState(fileOrFolder.fullPath);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({ x: e.clientX, y: e.clientY, folderPath: fileOrFolder.fullPath, itemPath: fileOrFolder.fullPath, itemType: 'folder' });
                        }}
                        onDelete={() => handleDelete(fileOrFolder.fullPath, 'folder')}
                      />
                    );
                  }
                  default: {
                    return undefined;
                  }
                }
              })}
            </>
          )}
        </div>

        {/* Context Menu */}
        {contextMenu && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setContextMenu(null)}
            />
            <div
              className="fixed z-50 bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-md shadow-lg py-1 min-w-[180px]"
              style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
            >
              <button
                className="w-full px-3 py-2 text-left text-sm text-bolt-elements-textPrimary bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-item-backgroundActive flex items-center gap-2 transition-colors"
                onClick={() => {
                  const fileInput = document.querySelector(`input[data-upload-folder="${contextMenu.folderPath}"]`) as HTMLInputElement;
                  fileInput?.click();
                  setContextMenu(null);
                }}
              >
                <div className="i-ph:upload-simple" />
                Upload Files
              </button>
              <button
                className="w-full px-3 py-2 text-left text-sm text-bolt-elements-textPrimary bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-item-backgroundActive flex items-center gap-2 transition-colors"
                onClick={() => {
                  setShowCreateDialog({ type: 'file', folderPath: contextMenu.folderPath });
                  setContextMenu(null);
                }}
              >
                <div className="i-ph:file-plus" />
                New File
              </button>
              <button
                className="w-full px-3 py-2 text-left text-sm text-bolt-elements-textPrimary bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-item-backgroundActive flex items-center gap-2 transition-colors"
                onClick={() => {
                  setShowCreateDialog({ type: 'folder', folderPath: contextMenu.folderPath });
                  setContextMenu(null);
                }}
              >
                <div className="i-ph:folder-plus" />
                New Folder
              </button>
              {contextMenu.itemPath && (
                <>
                  <div className="border-t border-bolt-elements-borderColor my-1" />
                  <button
                    className="w-full px-3 py-2 text-left text-sm text-red-400 bg-bolt-elements-background-depth-2 hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                    onClick={() => {
                      if (contextMenu.itemPath && contextMenu.itemType) {
                        handleDelete(contextMenu.itemPath, contextMenu.itemType);
                      }
                    }}
                  >
                    <div className="i-ph:trash" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* Create Dialog */}
        {showCreateDialog && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/50"
              onClick={() => setShowCreateDialog(null)}
            />
            <div className="fixed inset-0 z-50 flex items-center justify-center">
              <div className="bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg p-4 w-96 shadow-lg">
                <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-4">
                  {showCreateDialog.type === 'file' ? 'Create New File' : 'Create New Folder'}
                </h3>
                <input
                  type="text"
                  placeholder={showCreateDialog.type === 'file' ? 'filename.ext' : 'folder-name'}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (showCreateDialog.type === 'file') {
                        handleCreateFile(showCreateDialog.folderPath, inputValue);
                      } else {
                        handleCreateFolder(showCreateDialog.folderPath, inputValue);
                      }
                    } else if (e.key === 'Escape') {
                      setShowCreateDialog(null);
                    }
                  }}
                  autoFocus
                  className="w-full px-3 py-2 bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded text-bolt-elements-textPrimary mb-4 focus:outline-none focus:border-bolt-elements-button-primary-background"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setShowCreateDialog(null)}
                    className="px-3 py-2 text-sm text-bolt-elements-textPrimary bg-bolt-elements-background-depth-1 hover:bg-bolt-elements-item-backgroundActive rounded transition-colors border border-bolt-elements-borderColor"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (showCreateDialog.type === 'file') {
                        handleCreateFile(showCreateDialog.folderPath, inputValue);
                      } else {
                        handleCreateFolder(showCreateDialog.folderPath, inputValue);
                      }
                    }}
                    className="px-3 py-2 text-sm bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text rounded hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
                  >
                    Create
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Hidden file input */}
        <input
          type="file"
          multiple
          data-upload-folder={WORK_DIR}
          onChange={(e) => {
            handleFileUpload(e, WORK_DIR);
          }}
          className="hidden"
        />
        {filteredFileList.map((item) => {
          if (item.kind === 'folder') {
            return (
              <input
                key={`upload-${item.fullPath}`}
                type="file"
                multiple
                data-upload-folder={item.fullPath}
                onChange={(e) => {
                  handleFileUpload(e, item.fullPath);
                }}
                className="hidden"
              />
            );
          }
          return null;
        })}
        <input
          type="file"
          multiple
          data-upload-root="true"
          onChange={(e) => handleFileUpload(e, WORK_DIR)}
          className="hidden"
        />
      </div>
    );
  },
);

export default FileTree;

interface FolderProps {
  folder: FolderNode;
  collapsed: boolean;
  selected?: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDelete?: () => void;
}

function Folder({ folder: { depth, name }, collapsed, selected = false, onClick, onContextMenu, onDelete }: FolderProps) {
  return (
    <NodeButton
      className={classNames('group', {
        'bg-transparent text-bolt-elements-item-contentDefault hover:text-bolt-elements-item-contentActive hover:bg-bolt-elements-item-backgroundActive':
          !selected,
        'bg-bolt-elements-item-backgroundAccent text-bolt-elements-item-contentAccent': selected,
      })}
      depth={depth}
      iconClasses={classNames({
        'i-ph:caret-right scale-98': collapsed,
        'i-ph:caret-down scale-98': !collapsed,
      })}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <div className="flex items-center flex-1">
        <div className="flex-1">{name}</div>
        {onDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-bolt-elements-background-depth-2 hover:bg-red-500/20 text-bolt-elements-textTertiary hover:text-red-400"
            title="Delete folder"
          >
            <div className="i-ph:trash text-sm" />
          </button>
        )}
      </div>
    </NodeButton>
  );
}

interface FileProps {
  file: FileNode;
  selected: boolean;
  unsavedChanges?: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDelete?: () => void;
}

function File({ file: { depth, name, fullPath }, onClick, selected, unsavedChanges = false, onContextMenu, onDelete }: FileProps) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif'].includes(ext);
  const isVideo = ['mp4', 'webm', 'mov', 'avi'].includes(ext);
  
  // Check if this is a Cloudinary asset
  const allFiles = useStore(filesStore.files);
  const storeFile = allFiles[fullPath];
  const isCloudinaryAsset = storeFile?.type === 'file' && 
    typeof storeFile.content === 'string' && 
    storeFile.content.startsWith('https://res.cloudinary.com');

  // Multi-select state
  const selectedAssets = useStore(selectedAssetsStore);
  const isAssetSelected = isCloudinaryAsset && selectedAssets.some(a => a.path === fullPath);

  const handleClick = (e: React.MouseEvent) => {
    if (isCloudinaryAsset && (e.ctrlKey || e.metaKey)) {
      // Ctrl/Cmd+click = toggle selection without opening file
      e.preventDefault();
      e.stopPropagation();
      toggleAssetSelection({ path: fullPath, name, url: (storeFile as any).content });
      return;
    }
    // Normal click — clear selection and open file
    if (!e.ctrlKey && !e.metaKey) {
      clearAssetSelection();
    }
    onClick();
  };

  const handleDragStart = (e: React.DragEvent) => {
    if (!isCloudinaryAsset || storeFile?.type !== 'file') return;

    const currentSelected = selectedAssetsStore.get();

    // If this asset is part of a multi-selection, drag all selected
    if (isAssetSelected && currentSelected.length > 1) {
      const allUrls = currentSelected.map(a => a.url);
      const allNames = currentSelected.map(a => a.name);
      // Pack as JSON for multi-asset drop
      e.dataTransfer.setData('application/x-assets-json', JSON.stringify(currentSelected));
      e.dataTransfer.setData('text/plain', allUrls.join('\n'));
      e.dataTransfer.effectAllowed = 'copy';

      // Custom drag image showing count
      const ghost = document.createElement('div');
      ghost.textContent = `${currentSelected.length} assets`;
      ghost.style.cssText = 'position:fixed;top:-100px;background:#3b82f6;color:white;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:600;';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => document.body.removeChild(ghost), 0);
    } else {
      // Single asset drag
      e.dataTransfer.setData('application/x-asset-url', storeFile.content);
      e.dataTransfer.setData('application/x-asset-name', name);
      e.dataTransfer.setData('text/plain', storeFile.content);
      e.dataTransfer.effectAllowed = 'copy';
    }
  };

  return (
    <NodeButton
      className={classNames('group', {
        'bg-transparent hover:bg-bolt-elements-item-backgroundActive text-bolt-elements-item-contentDefault': !selected && !isAssetSelected,
        'bg-bolt-elements-item-backgroundAccent text-bolt-elements-item-contentAccent': selected && !isAssetSelected,
        'bg-blue-500/20 text-blue-300': isAssetSelected,
      })}
      depth={depth}
      iconClasses={classNames({
        'i-ph:image-duotone scale-98 text-blue-400': isCloudinaryAsset && isImage,
        'i-ph:video-duotone scale-98 text-purple-400': isCloudinaryAsset && isVideo,
        'i-ph:file-duotone scale-98': !isCloudinaryAsset,
        'group-hover:text-bolt-elements-item-contentActive': !selected && !isAssetSelected,
      })}
      onClick={handleClick}
      onContextMenu={onContextMenu}
      draggable={isCloudinaryAsset}
      onDragStart={handleDragStart}
    >
      <div className="flex items-center w-full">
        {/* Selection checkbox for assets */}
        {isCloudinaryAsset && (
          <div
            className={classNames(
              'w-3.5 h-3.5 rounded border mr-1.5 flex-shrink-0 flex items-center justify-center transition-all',
              isAssetSelected
                ? 'bg-blue-500 border-blue-500'
                : 'border-bolt-elements-borderColor opacity-0 group-hover:opacity-100'
            )}
            onClick={(e) => {
              e.stopPropagation();
              toggleAssetSelection({ path: fullPath, name, url: (storeFile as any).content });
            }}
          >
            {isAssetSelected && <div className="i-ph:check-bold text-[8px] text-white" />}
          </div>
        )}
        <div className="flex-1 truncate pr-2">
          {name}
          {isCloudinaryAsset && (
            <span className="ml-1 text-xs opacity-40" title="Ctrl+click to select, drag to chat">☁</span>
          )}
        </div>
        {unsavedChanges && <span className="i-ph:circle-fill scale-68 shrink-0 text-orange-500" />}
        {onDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-bolt-elements-background-depth-2 hover:bg-red-500/20 text-bolt-elements-textTertiary hover:text-red-400"
            title="Delete file"
          >
            <div className="i-ph:trash text-sm" />
          </button>
        )}
      </div>
    </NodeButton>
  );
}

interface ButtonProps {
  depth: number;
  iconClasses: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}

function NodeButton({ depth, iconClasses, onClick, className, children, onContextMenu, draggable, onDragStart }: ButtonProps) {
  return (
    <button
      className={classNames(
        'flex items-center gap-1.5 w-full pr-2 border-2 border-transparent text-faded py-0.5',
        className,
        { 'cursor-grab active:cursor-grabbing': draggable }
      )}
      style={{ paddingLeft: `${6 + depth * NODE_PADDING_LEFT}px` }}
      onClick={() => onClick?.()}
      onContextMenu={onContextMenu}
      draggable={draggable}
      onDragStart={onDragStart}
    >
      <div className={classNames('scale-120 shrink-0', iconClasses)}></div>
      <div className="truncate w-full text-left">{children}</div>
    </button>
  );
}

type Node = FileNode | FolderNode;

interface BaseNode {
  id: number;
  depth: number;
  name: string;
  fullPath: string;
}

interface FileNode extends BaseNode {
  kind: 'file';
}

interface FolderNode extends BaseNode {
  kind: 'folder';
}

function buildFileList(
  files: FileMap,
  rootFolder = '/',
  hideRoot: boolean,
  hiddenFiles: Array<string | RegExp>,
): Node[] {
  const folderPaths = new Set<string>();
  const fileList: Node[] = [];

  let defaultDepth = 0;

  if (rootFolder === '/' && !hideRoot) {
    defaultDepth = 1;
    fileList.push({ kind: 'folder', name: '/', depth: 0, id: 0, fullPath: '/' });
  }

  for (const [filePath, dirent] of Object.entries(files)) {
    const segments = filePath.split('/').filter((segment) => segment);
    const fileName = segments.at(-1);

    if (!fileName || isHiddenFile(filePath, fileName, hiddenFiles)) {
      continue;
    }

    let currentPath = '';

    let i = 0;
    let depth = 0;

    while (i < segments.length) {
      const name = segments[i];
      const fullPath = (currentPath += `/${name}`);

      if (!fullPath.startsWith(rootFolder) || (hideRoot && fullPath === rootFolder)) {
        i++;
        continue;
      }

      if (i === segments.length - 1 && dirent?.type === 'file') {
        fileList.push({
          kind: 'file',
          id: fileList.length,
          name,
          fullPath,
          depth: depth + defaultDepth,
        });
      } else if (!folderPaths.has(fullPath)) {
        folderPaths.add(fullPath);

        fileList.push({
          kind: 'folder',
          id: fileList.length,
          name,
          fullPath,
          depth: depth + defaultDepth,
        });
      }

      i++;
      depth++;
    }
  }

  return sortFileList(rootFolder, fileList, hideRoot);
}

function isHiddenFile(filePath: string, fileName: string, hiddenFiles: Array<string | RegExp>) {
  return hiddenFiles.some((pathOrRegex) => {
    if (typeof pathOrRegex === 'string') {
      return fileName === pathOrRegex;
    }

    return pathOrRegex.test(filePath);
  });
}

/**
 * Sorts the given list of nodes into a tree structure (still a flat list).
 *
 * This function organizes the nodes into a hierarchical structure based on their paths,
 * with folders appearing before files and all items sorted alphabetically within their level.
 *
 * @note This function mutates the given `nodeList` array for performance reasons.
 *
 * @param rootFolder - The path of the root folder to start the sorting from.
 * @param nodeList - The list of nodes to be sorted.
 *
 * @returns A new array of nodes sorted in depth-first order.
 */
function sortFileList(rootFolder: string, nodeList: Node[], hideRoot: boolean): Node[] {
  logger.trace('sortFileList');

  const nodeMap = new Map<string, Node>();
  const childrenMap = new Map<string, Node[]>();

  // pre-sort nodes by name and type
  nodeList.sort((a, b) => compareNodes(a, b));

  for (const node of nodeList) {
    nodeMap.set(node.fullPath, node);

    const parentPath = node.fullPath.slice(0, node.fullPath.lastIndexOf('/'));

    // Normalize: treat '' and '/' both as root
    const normalizedParent = parentPath === '' ? '/' : parentPath;

    if (!childrenMap.has(normalizedParent)) {
      childrenMap.set(normalizedParent, []);
    }

    childrenMap.get(normalizedParent)?.push(node);
  }

  const sortedList: Node[] = [];

  const depthFirstTraversal = (path: string): void => {
    const node = nodeMap.get(path);

    if (node) {
      sortedList.push(node);
    }

    const children = childrenMap.get(path);

    if (children) {
      for (const child of children) {
        if (child.kind === 'folder') {
          depthFirstTraversal(child.fullPath);
        } else {
          sortedList.push(child);
        }
      }
    }
  };

  if (hideRoot) {
    // if root is hidden, start traversal from its immediate children
    const rootChildren = childrenMap.get(rootFolder) || [];

    for (const child of rootChildren) {
      depthFirstTraversal(child.fullPath);
    }
  } else {
    depthFirstTraversal(rootFolder);
  }

  return sortedList;
}

function compareNodes(a: Node, b: Node): number {
  if (a.kind !== b.kind) {
    return a.kind === 'folder' ? -1 : 1;
  }

  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
}