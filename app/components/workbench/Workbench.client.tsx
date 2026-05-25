import { useStore } from '@nanostores/react';
import { motion, type HTMLMotionProps, type Variants } from 'framer-motion';
import { computed } from 'nanostores';
import { memo, useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  type OnChangeCallback as OnEditorChange,
  type OnScrollCallback as OnEditorScroll,
} from '~/components/editor/codemirror/CodeMirrorEditor';
import { PanelHeaderButton } from '~/components/ui/PanelHeaderButton';
import { Slider, type SliderOptions } from '~/components/ui/Slider';
import { workbenchStore, type WorkbenchViewType } from '~/lib/stores/workbench-factory';
import { DeployButton } from './DeployButton.client';
import { classNames } from '~/utils/classNames';
import { cubicEasingFn } from '~/utils/easings';
import { renderLogger } from '~/utils/logger';
import { EditorPanel } from './EditorPanel';
import { PreviewControls } from './PreviewControls';
import { CloudTab } from '~/components/cloud/CloudTab.client';
import { exportFiles } from '~/lib/runtime/file-operations';
import { currentProjectId } from '~/lib/persistence/useChatHistory';
import { DesignPanel } from './DesignPanel';
import { PreviewContainer } from './IframePreview';
import { downloadProjectAsZip } from '~/lib/utils/download-zip';

interface WorkspaceProps {
  chatStarted?: boolean;
  isStreaming?: boolean;
  inPanel?: boolean;
}

const viewTransition = { ease: cubicEasingFn };

const sliderOptions: SliderOptions<WorkbenchViewType> = {
  left: {
    value: 'code',
    text: 'Code',
  },
  middle: {
    value: 'cloud',
    text: 'Cloud',
  },
  right: {
    value: 'preview',
    text: 'Preview',
  },
};

const workbenchVariants = {
  closed: {
    width: 0,
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
  open: {
    width: 'var(--workbench-width)',
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
} satisfies Variants;

export const Workbench = memo(({ chatStarted, isStreaming, inPanel = false }: WorkspaceProps) => {
  renderLogger.trace('Workbench');

  const hasPreview = useStore(computed(workbenchStore.previews, (previews) => previews.length > 0));
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  const selectedFile = useStore(workbenchStore.selectedFile);
  const currentDocument = useStore(workbenchStore.currentDocument);
  const unsavedFiles = useStore(workbenchStore.unsavedFiles);
  const files = useStore(workbenchStore.files);
  const selectedView = useStore(workbenchStore.currentView);
  const selectedElement = useStore(workbenchStore.selectedElement);
  const showDesignPanel = useStore(workbenchStore.showDesignPanel);
  const [isDownloading, setIsDownloading] = useState(false);

  const setSelectedView = (view: WorkbenchViewType) => {
    workbenchStore.currentView.set(view);
  };

  const handleDownload = useCallback(async () => {
    try {
      setIsDownloading(true);
      const projectId = currentProjectId.get();
      const projectName = projectId || 'project';
      
      const result = await downloadProjectAsZip(files, projectName);
      
      toast.success(`Downloaded ${result.fileCount} files (${(result.size / 1024 / 1024).toFixed(2)} MB)`);
    } catch (error) {
      console.error('[WORKBENCH] Download error:', error);
      toast.error('Failed to download project');
    } finally {
      setIsDownloading(false);
    }
  }, [files]);

  useEffect(() => {
    if (hasPreview) {
      setSelectedView('preview');
    }
  }, [hasPreview]);

  useEffect(() => {
    workbenchStore.setDocuments(files);
  }, [files]);

  // Note: We do NOT save files on mount here - that would overwrite
  // files that were just restored from the database with an empty set.
  // Files are saved when the AI generates them or when the user uploads assets.

  const onEditorChange = useCallback<OnEditorChange>((update) => {
    workbenchStore.setCurrentDocumentContent(update.content);
  }, []);

  const onEditorScroll = useCallback<OnEditorScroll>((position) => {
    workbenchStore.setCurrentDocumentScrollPosition(position);
  }, []);

  const onFileSelect = useCallback((filePath: string | undefined) => {
    workbenchStore.setSelectedFile(filePath);
  }, []);

  const onFileSave = useCallback(async () => {
    try {
      // Save file to WebContainer (existing)
      await workbenchStore.saveCurrentDocument();
      
      // Also save all files to database
      const projectId = currentProjectId.get();
      if (projectId) {
        console.log('[WORKBENCH] Saving files to database after manual edit...');
        const files = await exportFiles();
        
        const response = await fetch('/api/project/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, files })
        });
        
        const data = await response.json() as any;
        if (data.success) {
          console.log('[WORKBENCH] ✅ Files saved to database');
          toast.success('File saved successfully');
        } else {
          console.error('[WORKBENCH] Failed to save to database:', (data as any).error);
          toast.error('File saved locally but failed to sync to database');
        }
      }
    } catch (error) {
      console.error('[WORKBENCH] Error saving file:', error);
      toast.error('Failed to update file content');
    }
  }, []);

  const onFileReset = useCallback(() => {
    workbenchStore.resetCurrentDocument();
  }, []);

  return (
    chatStarted && (
      <>
        {inPanel ? (
          <div className="h-full w-full flex flex-col bg-bolt-elements-background-depth-2 border-l border-bolt-elements-borderColor overflow-hidden">
            {/* Header — desktop: tabs + preview controls | mobile: tabs centered */}
            <div className="px-3 py-2 border-b border-bolt-elements-borderColor flex flex-col md:flex-row md:items-center md:justify-between gap-2 overflow-x-auto">
              <div className="flex md:flex-row justify-center md:justify-start">
                <Slider selected={selectedView} options={sliderOptions} setSelected={setSelectedView} />
              </div>
              {selectedView === 'preview' && (
                <div className="hidden md:flex">
                  <PreviewControls />
                </div>
              )}
              {/* Mobile: preview controls below tabs when in preview */}
              {selectedView === 'preview' && (
                <div className="flex md:hidden justify-center">
                  <PreviewControls />
                </div>
              )}
            </div>
            
            <div className="relative flex-1 overflow-hidden">
              <View
                initial={{ x: selectedView === 'code' ? 0 : '-100%' }}
                animate={{ x: selectedView === 'code' ? 0 : '-100%' }}
              >
                <EditorPanel
                  editorDocument={currentDocument}
                  isStreaming={isStreaming}
                  selectedFile={selectedFile}
                  files={files}
                  unsavedFiles={unsavedFiles}
                  onFileSelect={onFileSelect}
                  onEditorScroll={onEditorScroll}
                  onEditorChange={onEditorChange}
                  onFileSave={onFileSave}
                  onFileReset={onFileReset}
                  onDownload={handleDownload}
                  isDownloading={isDownloading}
                />
              </View>
              <View
                initial={{ x: selectedView === 'cloud' ? 0 : selectedView === 'code' ? '100%' : '-100%' }}
                animate={{ x: selectedView === 'cloud' ? 0 : selectedView === 'code' ? '100%' : '-100%' }}
              >
                <CloudTab />
              </View>
              <View
                initial={{ x: selectedView === 'preview' ? 0 : '100%' }}
                animate={{ x: selectedView === 'preview' ? 0 : '100%' }}
              >
                <div className="flex h-full">
                  <div className="flex-1">
                    <PreviewContainer />
                  </div>
                  {showDesignPanel && selectedView === 'preview' && (
                    <DesignPanel 
                      selectedElement={selectedElement}
                      onClose={() => {
                        workbenchStore.setShowDesignPanel(false);
                        workbenchStore.setSelectedElement(null);
                      }}
                    />
                  )}
                </div>
              </View>
            </div>
          </div>
        ) : (
      <motion.div
        initial="closed"
        animate={showWorkbench ? 'open' : 'closed'}
        variants={workbenchVariants}
        className="z-workbench"
      >
        <div
          className={classNames(
            'fixed top-[var(--header-height)] bottom-0 w-[var(--workbench-inner-width)] z-0 transition-[left,width] duration-200 bolt-ease-cubic-bezier',
            {
              'left-[var(--workbench-left)]': showWorkbench,
              'left-[100%]': !showWorkbench,
            },
          )}
        >
          <div className="absolute inset-0 pr-6">
            <div className="h-full flex flex-col bg-bolt-elements-background-depth-2 border-l border-bolt-elements-borderColor overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-bolt-elements-borderColor">
                <Slider selected={selectedView} options={sliderOptions} setSelected={setSelectedView} />
                {selectedView === 'preview' && (
                  <div className="flex items-center gap-1 flex-1 justify-center" id="preview-controls-container">
                    {/* Preview controls will be rendered here via portal */}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <DeployButton />
                  <button
                    onClick={() => workbenchStore.showWorkbench.set(false)}
                    title="Close workbench"
                    className="-mr-1 flex items-center justify-center w-7 h-7 rounded-md transition-all"
                    style={{ background: 'transparent', color: 'rgba(255,255,255,0.4)', border: '1px solid transparent' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,80,80,0.12)'; e.currentTarget.style.color = '#f87171'; e.currentTarget.style.borderColor = 'rgba(248,113,113,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; e.currentTarget.style.borderColor = 'transparent'; }}
                  >
                    <div className="i-ph:x-circle text-xl" />
                  </button>
                </div>
              </div>
              <div className="relative flex-1 overflow-hidden">
                <View
                  initial={{ x: selectedView === 'code' ? 0 : '-100%' }}
                  animate={{ x: selectedView === 'code' ? 0 : '-100%' }}
                >
                  <EditorPanel
                    editorDocument={currentDocument}
                    isStreaming={isStreaming}
                    selectedFile={selectedFile}
                    files={files}
                    unsavedFiles={unsavedFiles}
                    onFileSelect={onFileSelect}
                    onEditorScroll={onEditorScroll}
                    onEditorChange={onEditorChange}
                    onFileSave={onFileSave}
                    onFileReset={onFileReset}
                    onDownload={handleDownload}
                    isDownloading={isDownloading}
                  />
                </View>
                <View
                  initial={{ x: selectedView === 'cloud' ? 0 : selectedView === 'code' ? '100%' : '-100%' }}
                  animate={{ x: selectedView === 'cloud' ? 0 : selectedView === 'code' ? '100%' : '-100%' }}
                >
                  <CloudTab />
                </View>
                <View
                  initial={{ x: selectedView === 'preview' ? 0 : '100%' }}
                  animate={{ x: selectedView === 'preview' ? 0 : '100%' }}
                >
                  <div className="flex h-full">
                    <div className="flex-1">
                      <PreviewContainer />
                    </div>
                    {showDesignPanel && selectedView === 'preview' && (
                      <DesignPanel 
                        selectedElement={selectedElement}
                        onClose={() => {
                          workbenchStore.setShowDesignPanel(false);
                          workbenchStore.setSelectedElement(null);
                        }}
                      />
                    )}
                  </div>
                </View>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
        )}
      </>
    )
  );
});

interface ViewProps extends HTMLMotionProps<'div'> {
  children: JSX.Element;
}

const View = memo(({ children, ...props }: ViewProps) => {
  return (
    <motion.div className="absolute inset-0" transition={viewTransition} {...props}>
      {children}
    </motion.div>
  );
});
