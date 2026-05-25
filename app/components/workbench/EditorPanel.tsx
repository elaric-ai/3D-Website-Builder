import { useStore } from '@nanostores/react';
import { memo, useEffect, useMemo, useState, useCallback } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import {
  CodeMirrorEditor,
  type EditorDocument,
  type EditorSettings,
  type OnChangeCallback as OnEditorChange,
  type OnSaveCallback as OnEditorSave,
  type OnScrollCallback as OnEditorScroll,
} from '~/components/editor/codemirror/CodeMirrorEditor';
import { IconButton } from '~/components/ui/IconButton';
import { PanelHeader } from '~/components/ui/PanelHeader';
import { PanelHeaderButton } from '~/components/ui/PanelHeaderButton';
import type { FileMap } from '~/lib/stores/files';
import { themeStore } from '~/lib/stores/theme';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { WORK_DIR } from '~/utils/constants';
import { renderLogger } from '~/utils/logger';
import { isMobile } from '~/utils/mobile';
import { FileTree } from './FileTree';
import { exportFiles } from '~/lib/runtime/file-operations';

interface EditorPanelProps {
  files?: FileMap;
  unsavedFiles?: Set<string>;
  editorDocument?: EditorDocument;
  selectedFile?: string | undefined;
  isStreaming?: boolean;
  onEditorChange?: OnEditorChange;
  onEditorScroll?: OnEditorScroll;
  onFileSelect?: (value?: string) => void;
  onFileSave?: OnEditorSave;
  onFileReset?: () => void;
  onDownload?: () => void;
  isDownloading?: boolean;
}

const editorSettings: EditorSettings = { tabSize: 2 };

export const EditorPanel = memo(
  ({
    files,
    unsavedFiles,
    editorDocument,
    selectedFile,
    isStreaming,
    onFileSelect,
    onEditorChange,
    onEditorScroll,
    onFileSave,
    onFileReset,
    onDownload,
    isDownloading,
  }: EditorPanelProps) => {
    renderLogger.trace('EditorPanel');

    const theme = useStore(themeStore);

    const activeFileSegments = useMemo(() => {
      if (!editorDocument) {
        return undefined;
      }

      return editorDocument.filePath.split('/');
    }, [editorDocument]);

    const activeFileUnsaved = useMemo(() => {
      return editorDocument !== undefined && unsavedFiles?.has(editorDocument.filePath);
    }, [editorDocument, unsavedFiles]);

    const handleFilesAdded = useCallback(async () => {
      try {
        // The files are already in filesStore, we just need to trigger a refresh
        // by calling setDocuments which will cause the workbench to re-read from files store
        const { filesStore } = await import('~/lib/stores/files');
        const currentFiles = filesStore.exportFiles();
        
        console.log('[EditorPanel] Refreshing file tree with', Object.keys(currentFiles).length, 'files');
        
        // This will trigger a re-render of the FileTree
        workbenchStore.setDocuments(currentFiles);
        
        // IMPORTANT: Save files to database so they persist
        const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
        const projectId = currentProjectId.get();
        if (projectId) {
          console.log('[EditorPanel] Saving files to database after upload...');
          const saveResponse = await fetch('/api/project/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectId, files: currentFiles })
          });
          
          if (!saveResponse.ok) {
            console.error('[EditorPanel] Failed to save files to database');
          } else {
            console.log('[EditorPanel] ✅ Files saved to database');
          }
        }
      } catch (error) {
        console.error('[EditorPanel] Error refreshing files:', error);
      }
    }, []);

    useEffect(() => {
      const unsubscribeFromThemeStore = themeStore.subscribe(() => {
        // Theme updates handled by CodeMirror
      });

      return () => {
        unsubscribeFromThemeStore();
      };
    }, []);

    return (
      <PanelGroup direction="horizontal" className="h-full">
        <Panel defaultSize={25} minSize={15}>
          <div className="flex flex-col border-r border-bolt-elements-borderColor h-full">
            <PanelHeader>
              <div className="i-ph:tree-structure-duotone shrink-0" />
              Files
              <div className="flex items-center gap-1 ml-auto">
                <IconButton
                  icon="i-ph:upload-simple"
                  title="Upload files to root"
                  size="md"
                  onClick={() => {
                    const fileInput = document.querySelector('input[data-upload-root]') as HTMLInputElement;
                    fileInput?.click();
                  }}
                />
                {onDownload && (
                  <IconButton
                    icon={isDownloading ? "i-ph:circle-notch animate-spin" : "i-ph:download-simple"}
                    title={isDownloading ? "Downloading..." : "Download project as ZIP"}
                    size="md"
                    onClick={onDownload}
                    disabled={isDownloading}
                  />
                )}
              </div>
            </PanelHeader>
            <FileTree
              className="h-full"
              files={files}
              hideRoot={true}
              unsavedFiles={unsavedFiles}
              rootFolder="/"
              selectedFile={selectedFile}
              onFileSelect={onFileSelect}
              onFilesAdded={handleFilesAdded}
            />
          </div>
        </Panel>
        <PanelResizeHandle />
        <Panel className="flex flex-col" defaultSize={75} minSize={30}>
          <PanelHeader className="overflow-x-auto">
            {editorDocument ? (
              <div className="flex items-center flex-1 text-sm gap-2">
                <div className="i-ph:file-duotone text-lg shrink-0" />
                <span className="font-medium text-bolt-elements-textPrimary">
                  {editorDocument.filePath.split('/').pop()}
                </span>
                <span className="text-bolt-elements-textSecondary text-xs truncate max-w-xs">
                  {editorDocument.filePath}
                </span>
                {activeFileUnsaved && (
                  <>
                    <span className="i-ph:circle-fill scale-68 shrink-0 text-orange-500 ml-auto" />
                    <div className="flex gap-1 -mr-1.5">
                      <PanelHeaderButton onClick={onFileSave}>
                        <div className="i-ph:floppy-disk-duotone" />
                        Save
                      </PanelHeaderButton>
                      <PanelHeaderButton onClick={onFileReset}>
                        <div className="i-ph:clock-counter-clockwise-duotone" />
                        Reset
                      </PanelHeaderButton>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center flex-1 text-sm text-bolt-elements-textSecondary">
                <div className="i-ph:file-dashed-duotone text-lg mr-2" />
                No file selected
              </div>
            )}
          </PanelHeader>
          <div className="h-full flex-1 overflow-hidden">
            <CodeMirrorEditor
              theme={theme}
              editable={!isStreaming && editorDocument !== undefined}
              settings={editorSettings}
              doc={editorDocument}
              autoFocusOnDocumentChange={!isMobile()}
              onScroll={onEditorScroll}
              onChange={onEditorChange}
              onSave={onFileSave}
            />
          </div>
        </Panel>
      </PanelGroup>
    );
  },
);
