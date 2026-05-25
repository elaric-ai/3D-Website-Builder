import { useStore } from '@nanostores/react';
import { AnimatePresence, motion } from 'framer-motion';
import { computed } from 'nanostores';
import { memo, useEffect, useRef, useState } from 'react';
import { createHighlighter, type BundledLanguage, type BundledTheme, type HighlighterGeneric } from 'shiki';
import type { ActionState } from '~/lib/runtime/action-runner';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { checkpointMessages, revertingCheckpointId, truncateAfterMessageId } from '~/lib/stores/checkpoint';
import { classNames } from '~/utils/classNames';
import { cubicEasingFn } from '~/utils/easings';
import { toast } from 'react-toastify';

const highlighterOptions = {
  langs: ['shell'],
  themes: ['light-plus', 'dark-plus'],
};

const shellHighlighter: HighlighterGeneric<BundledLanguage, BundledTheme> =
  import.meta.hot?.data.shellHighlighter ?? (await createHighlighter(highlighterOptions));

if (import.meta.hot) {
  import.meta.hot.data.shellHighlighter = shellHighlighter;
}

interface ArtifactProps {
  messageId: string;
}

/**
 * Extract all file actions from assistant messages up to and including the
 * message with the given messageId. Returns a FileMap of the final state.
 */
function extractFilesUpToMessage(messages: any[], targetMessageId: string): Record<string, { type: 'file'; content: string }> {
  const files: Record<string, { type: 'file'; content: string }> = {};

  const ARTIFACT_ACTION_OPEN = '<boltAction';
  const ARTIFACT_ACTION_CLOSE = '</boltAction>';

  for (const message of messages) {
    if (message.role !== 'assistant') continue;

    const content: string = message.content || '';

    // Parse all boltAction file entries from this message
    let searchPos = 0;
    while (true) {
      const openIdx = content.indexOf(ARTIFACT_ACTION_OPEN, searchPos);
      if (openIdx === -1) break;

      const tagEnd = content.indexOf('>', openIdx);
      if (tagEnd === -1) break;

      const tagStr = content.slice(openIdx, tagEnd + 1);

      // Only process file actions
      const typeMatch = tagStr.match(/type="([^"]+)"/);
      const filePathMatch = tagStr.match(/filePath="([^"]+)"/);

      if (typeMatch?.[1] === 'file' && filePathMatch?.[1]) {
        const filePath = filePathMatch[1];
        const closeIdx = content.indexOf(ARTIFACT_ACTION_CLOSE, tagEnd);
        if (closeIdx !== -1) {
          const fileContent = content.slice(tagEnd + 1, closeIdx);
          files[filePath] = { type: 'file', content: fileContent };
        }
        searchPos = closeIdx !== -1 ? closeIdx + ARTIFACT_ACTION_CLOSE.length : tagEnd + 1;
      } else {
        searchPos = tagEnd + 1;
      }
    }

    // Stop after processing the target message
    if (message.id === targetMessageId) break;
  }

  return files;
}

export const Artifact = memo(({ messageId }: ArtifactProps) => {
  const userToggledActions = useRef(false);
  const [showActions, setShowActions] = useState(false);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);

  const artifacts = useStore(workbenchStore.artifacts);
  const artifact = artifacts[messageId];
  const messages = useStore(checkpointMessages);
  const revertingId = useStore(revertingCheckpointId);
  const isReverting = revertingId === messageId;

  const actions = useStore(
    computed(artifact.runner.actions, (actions) => {
      return Object.values(actions);
    }),
  );

  const toggleActions = () => {
    userToggledActions.current = true;
    setShowActions(!showActions);
  };

  useEffect(() => {
    // Removed auto-expand behavior - actions stay collapsed by default
  }, [actions]);

  const handleRevert = async () => {
    setShowRevertConfirm(false);

    if (!messages.length) {
      toast.error('No message history available to revert');
      return;
    }

    revertingCheckpointId.set(messageId);

    try {
      // 1. Extract files from all messages up to this checkpoint
      const rawFiles = extractFilesUpToMessage(messages, messageId);

      if (Object.keys(rawFiles).length === 0) {
        toast.error('No files found in this checkpoint');
        revertingCheckpointId.set(null);
        return;
      }

      // 2. Normalize all paths to have a leading slash (store uses /index.html format)
      const restoredFiles: Record<string, { type: 'file'; content: string }> = {};
      for (const [path, entry] of Object.entries(rawFiles)) {
        const normalizedPath = path.startsWith('/') ? path : `/${path}`;
        restoredFiles[normalizedPath] = entry;
      }

      // 3. Clear the current file store completely, then import the checkpoint files.
      //    This prevents duplicate entries (e.g. both /index.html and index.html).
      const { filesStore } = await import('~/lib/stores/files');
      filesStore.clear();

      const { importFiles } = await import('~/lib/runtime/file-operations');
      await importFiles(restoredFiles);

      // 4. Update the editor documents so the Code tab reflects the restored files
      const { workbenchStore } = await import('~/lib/stores/workbench-factory');
      workbenchStore.setDocuments(filesStore.files.get());

      // 5. Persist to database
      const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
      const projectId = currentProjectId.get();

      if (projectId) {
        const response = await fetch('/api/project/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, files: restoredFiles }),
        });

        if (!response.ok) {
          console.error('[CHECKPOINT] Failed to persist reverted files');
        }
      }

      // 6. Switch to preview so user immediately sees the restored state
      workbenchStore.setShowWorkbench(true);
      workbenchStore.currentView.set('preview');

      // 7. Truncate messages after this checkpoint in the DB and in local state.
      //    Find the index of the target message to know what message_order to keep up to.
      const targetIndex = messages.findIndex(m => m.id === messageId);
      if (targetIndex !== -1 && projectId) {
        // message_order in DB is 0-indexed and matches the array index
        await fetch('/api/chat/truncate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, keepUpToMessageOrder: targetIndex }),
        });
      }

      // Signal Chat.client.tsx to trim its local messages array
      truncateAfterMessageId.set(messageId);

      toast.success(`✅ Reverted to: "${artifact?.title}"`, { autoClose: 3000 });
    } catch (error) {
      console.error('[CHECKPOINT] Revert failed:', error);
      toast.error('Failed to revert to checkpoint');
    } finally {
      revertingCheckpointId.set(null);
    }
  };

  return (
    <div className="artifact border border-bolt-elements-borderColor flex flex-col overflow-hidden rounded-lg w-full max-w-full transition-border duration-150">
      <div className="flex min-w-0 w-full">
        <button
          className="flex items-stretch bg-bolt-elements-artifacts-background hover:bg-bolt-elements-artifacts-backgroundHover min-w-0 flex-1 overflow-hidden"
          onClick={() => {
            const showWorkbench = workbenchStore.showWorkbench.get();
            workbenchStore.showWorkbench.set(!showWorkbench);
          }}
        >
          <div className="px-4 p-3.5 min-w-0 flex-1 text-left overflow-hidden">
            <div className="text-bolt-elements-textPrimary font-medium leading-5 text-sm truncate min-w-0">{artifact?.title}</div>
            <div className="text-bolt-elements-textSecondary text-xs mt-0.5 truncate">Click to open Workbench</div>
          </div>
        </button>

        {/* Revert to checkpoint button */}
        <div className="bg-bolt-elements-artifacts-borderColor w-[1px]" />
        <div className="relative flex items-center">
          {showRevertConfirm ? (
            /* Confirmation inline */
            <div className="flex items-center gap-1 px-2 bg-bolt-elements-artifacts-background">
              <span className="text-xs text-bolt-elements-textSecondary hidden sm:inline whitespace-nowrap">Revert?</span>
              <button
                onClick={handleRevert}
                className="px-2 py-1 text-xs rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-400 hover:text-amber-300 transition-colors font-medium"
                title="Confirm revert"
              >
                ✓
              </button>
              <button
                onClick={() => setShowRevertConfirm(false)}
                className="px-2 py-1 text-xs rounded bg-bolt-elements-background-depth-3 hover:bg-bolt-elements-background-depth-2 text-bolt-elements-textSecondary transition-colors"
                title="Cancel"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowRevertConfirm(true)}
              disabled={isReverting}
              className={classNames(
                'flex items-center gap-1.5 px-3 h-full bg-bolt-elements-artifacts-background hover:bg-bolt-elements-artifacts-backgroundHover transition-colors',
                { 'opacity-50 cursor-not-allowed': isReverting }
              )}
              title="Revert files to this checkpoint"
            >
              {isReverting ? (
                <div className="i-svg-spinners:90-ring-with-bg text-amber-400 text-base" />
              ) : (
                <div className="i-ph:clock-counter-clockwise text-bolt-elements-textSecondary hover:text-amber-400 text-base transition-colors" />
              )}
            </button>
          )}
        </div>

        <div className="bg-bolt-elements-artifacts-borderColor w-[1px]" />
        <AnimatePresence>
          {actions.length && (
            <motion.button
              initial={{ width: 0 }}
              animate={{ width: 'auto' }}
              exit={{ width: 0 }}
              transition={{ duration: 0.15, ease: cubicEasingFn }}
              className="bg-bolt-elements-artifacts-background hover:bg-bolt-elements-artifacts-backgroundHover"
              onClick={toggleActions}
            >
              <div className="p-4">
                <div className={showActions ? 'i-ph:caret-up-bold' : 'i-ph:caret-down-bold'}></div>
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {showActions && actions.length > 0 && (
          <motion.div
            className="actions"
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: '0px' }}
            transition={{ duration: 0.15 }}
          >
            <div className="bg-bolt-elements-artifacts-borderColor h-[1px]" />
            <div className="p-5 text-left bg-bolt-elements-actions-background">
              <ActionList actions={actions} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

interface ShellCodeBlockProps {
  classsName?: string;
  code: string;
}

function ShellCodeBlock({ classsName, code }: ShellCodeBlockProps) {
  return (
    <div
      className={classNames('text-xs', classsName)}
      dangerouslySetInnerHTML={{
        __html: shellHighlighter.codeToHtml(code, {
          lang: 'shell',
          theme: 'dark-plus',
        }),
      }}
    ></div>
  );
}

interface ActionListProps {
  actions: ActionState[];
}

const actionVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const ActionList = memo(({ actions }: ActionListProps) => {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <ul className="list-none space-y-2.5">
        {actions.map((action, index) => {
          const { status, type, content } = action;
          const isLast = index === actions.length - 1;

          return (
            <motion.li
              key={index}
              variants={actionVariants}
              initial="hidden"
              animate="visible"
              transition={{
                duration: 0.2,
                ease: cubicEasingFn,
              }}
            >
              <div className="flex items-center gap-1.5 text-sm">
                <div className={classNames('text-lg', getIconColor(action.status))}>
                  {status === 'running' ? (
                    <div className="i-svg-spinners:90-ring-with-bg"></div>
                  ) : status === 'pending' ? (
                    <div className="i-ph:circle-duotone"></div>
                  ) : status === 'complete' ? (
                    <div className="i-ph:check"></div>
                  ) : status === 'failed' || status === 'aborted' ? (
                    <div className="i-ph:x"></div>
                  ) : null}
                </div>
                {type === 'file' ? (
                  <div>
                    Create{' '}
                    <code className="bg-bolt-elements-artifacts-inlineCode-background text-bolt-elements-artifacts-inlineCode-text px-1.5 py-1 rounded-md">
                      {action.filePath}
                    </code>
                  </div>
                ) : type === 'shell' ? (
                  <div className="flex items-center w-full min-h-[28px]">
                    <span className="flex-1">Run command</span>
                  </div>
                ) : null}
              </div>
              {type === 'shell' && (
                <ShellCodeBlock
                  classsName={classNames('mt-1', {
                    'mb-3.5': !isLast,
                  })}
                  code={content}
                />
              )}
            </motion.li>
          );
        })}
      </ul>
    </motion.div>
  );
});

function getIconColor(status: ActionState['status']) {
  switch (status) {
    case 'pending': {
      return 'text-bolt-elements-textTertiary';
    }
    case 'running': {
      return 'text-bolt-elements-loader-progress';
    }
    case 'complete': {
      return 'text-bolt-elements-icon-success';
    }
    case 'aborted': {
      return 'text-bolt-elements-textSecondary';
    }
    case 'failed': {
      return 'text-bolt-elements-icon-error';
    }
    default: {
      return undefined;
    }
  }
}
