/**
 * MobileWorkbenchPanel
 * Full-screen mobile panels for Code, Cloud, and Preview.
 * Slides in from the right when activated via the ... menu.
 * Desktop is completely unaffected — this is md:hidden only.
 */
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ClientOnly } from 'remix-utils/client-only';
import { PreviewContainer } from '~/components/workbench/IframePreview';
import { EditorPanel } from '~/components/workbench/EditorPanel';
import { CloudTab } from '~/components/cloud/CloudTab.client';
import { useStore } from '@nanostores/react';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { DeployButton } from '~/components/workbench/DeployButton.client';

export type MobilePanel = 'code' | 'cloud' | 'preview' | null;

interface MobileWorkbenchPanelProps {
  activePanel: MobilePanel;
  onClose: () => void;
  isStreaming?: boolean;
  projectId?: string;
}

export function MobileWorkbenchPanel({ activePanel, onClose, isStreaming, projectId }: MobileWorkbenchPanelProps) {
  const currentDocument = useStore(workbenchStore.currentDocument);
  const selectedFile = useStore(workbenchStore.selectedFile);
  const files = useStore(workbenchStore.files);
  const unsavedFiles = useStore(workbenchStore.unsavedFiles);
  const isClosingRef = React.useRef(false);

  const handleClose = React.useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    onClose();
    // Reset after animation completes
    setTimeout(() => { isClosingRef.current = false; }, 350);
  }, [onClose]);

  const title = activePanel === 'code' ? 'Code' : activePanel === 'cloud' ? 'Cloud' : 'Preview';
  const icon = activePanel === 'code' ? 'i-ph:code-bold' : activePanel === 'cloud' ? 'i-ph:cloud-bold' : 'i-ph:eye-bold';

  return (
    <AnimatePresence>
      {activePanel && (
        <motion.div
          key="mobile-panel"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
          className="fixed inset-0 z-[60] flex flex-col md:hidden"
          style={{ backgroundColor: 'var(--bolt-elements-bg-depth-1, #0a0a0f)' }}
        >
          {/* Preview: no header — full screen with bottom bar (same as swipe-right) */}
          {activePanel === 'preview' ? (
            <>
              <div className="flex-1 overflow-hidden" style={{ backgroundColor: '#000' }}>
                <ClientOnly>{() => <PreviewContainer />}</ClientOnly>
              </div>

              {/* Bottom bar — matches swipe-right preview */}
              <div
                className="flex-shrink-0 flex items-center px-4 py-3 gap-3"
                style={{
                  backgroundColor: 'rgba(10,10,15,0.95)',
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                  backdropFilter: 'blur(12px)',
                  paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                }}
              >
                {/* ← Back */}
                <button
                  onClick={handleClose}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium transition-colors bg-transparent"
                  style={{ border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)' }}
                >
                  <div className="i-ph:arrow-left text-sm" />
                  <span>Chat</span>
                </button>

                <div className="flex-1" />

                {/* Reload */}
                <ClientOnly>{() => {
                  const reloadPreview = () => {
                    const iframe = document.querySelector('iframe') as HTMLIFrameElement;
                    if (iframe) iframe.src = iframe.src;
                  };
                  return (
                    <button
                      onClick={reloadPreview}
                      className="w-10 h-10 rounded-full flex items-center justify-center transition-colors"
                      style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}
                      title="Reload"
                    >
                      <div className="i-ph:arrow-clockwise text-lg" />
                    </button>
                  );
                }}</ClientOnly>

                {/* Deploy */}
                <ClientOnly>{() => <DeployButton />}</ClientOnly>
              </div>
            </>
          ) : (
            <>
              {/* Header for Code and Cloud */}
              <div
                className="flex items-center gap-3 px-4 py-3 flex-shrink-0"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
              >
                <button
                  onClick={handleClose}
                  className="w-9 h-9 rounded-full flex items-center justify-center transition-colors bg-transparent text-bolt-elements-textPrimary"
                  style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                  aria-label="Back"
                >
                  <div className="i-ph:arrow-left text-base" />
                </button>
                <div className={`${icon} text-lg text-bolt-elements-textPrimary`} />
                <span className="text-base font-semibold text-bolt-elements-textPrimary">{title}</span>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-hidden">
                <ClientOnly>
                  {() => {
                    if (activePanel === 'cloud') {
                      return (
                        <div className="w-full h-full overflow-y-auto">
                          <CloudTab projectId={projectId} />
                        </div>
                      );
                    }

                    if (activePanel === 'code') {
                      return (
                        <div className="w-full h-full">
                          <EditorPanel
                            editorDocument={currentDocument}
                            isStreaming={isStreaming ?? false}
                            selectedFile={selectedFile}
                            files={files}
                            unsavedFiles={unsavedFiles}
                            onFileSelect={(file) => workbenchStore.setSelectedFile(file)}
                            onEditorScroll={() => {}}
                            onEditorChange={(update) => workbenchStore.setCurrentDocumentContent(update.content)}
                            onFileSave={() => workbenchStore.saveCurrentDocument()}
                            onFileReset={() => workbenchStore.resetCurrentDocument()}
                            onDownload={() => {}}
                            isDownloading={false}
                          />
                        </div>
                      );
                    }

                    return null;
                  }}
                </ClientOnly>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
