import type { Message } from 'ai';
import React from 'react';
import { classNames } from '~/utils/classNames';
import { AssistantMessage } from './AssistantMessage';
import { UserMessage } from './UserMessage';
import { TerminalLog } from '~/components/TerminalLog.client';

interface MessagesProps {
  id?: string;
  className?: string;
  isStreaming?: boolean;
  messages?: Message[];
  onRetry?: (messageContent: string) => void;
  on3DWorkflowSendMessage?: (message: string) => void;
  on3DWorkflowCancel?: () => void;
}

export const Messages = React.forwardRef<HTMLDivElement, MessagesProps>((props: MessagesProps, ref) => {
  const { id, isStreaming = false, messages = [], onRetry } = props;
  const [copiedIndex, setCopiedIndex] = React.useState<number | null>(null);

  const handleCopy = (content: string, index: number) => {
    navigator.clipboard.writeText(content);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div id={id} ref={ref} className={props.className}>
      {messages.length > 0
        ? messages.map((message, index) => {
            const { role, content } = message;
            const isUserMessage = role === 'user';
            const isFirst = index === 0;
            
            // Always show retry on user messages
            const shouldShowRetry = isUserMessage;
            
            // Debug: Log attachments for user messages
            if (isUserMessage && (message as any).experimental_attachments) {
              console.log('[Messages] User message has attachments:', (message as any).experimental_attachments);
            }

            return (
              <div
                key={index}
                className={classNames('w-full group', {
                  'mt-4': !isFirst,
                })}
              >
                {/* Timestamp above user message - center aligned to full chat width */}
                {isUserMessage && (message as any).createdAt && (
                  <div className="text-xs text-bolt-elements-textSecondary mb-2 text-center w-full px-3 sm:px-0">
                    {new Date((message as any).createdAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true
                    })}
                  </div>
                )}
                
                {/* Message row with proper alignment */}
                <div className={classNames('flex gap-4 px-3 sm:px-6', {
                  'justify-end': isUserMessage,
                })}>
                  <div className={classNames('grid grid-col-1 min-w-0', {
                    'max-w-[85%] sm:max-w-[80%] w-fit': isUserMessage,
                    'w-full min-w-0': !isUserMessage,
                  })}>
                    {/* Message container */}
                    <div className={classNames('min-w-0', {
                      'bg-bolt-elements-messages-background rounded-lg p-4': isUserMessage,
                    })}>
                      {isUserMessage ? (
                        <UserMessage 
                          content={content}
                          showRetry={shouldShowRetry}
                          onRetry={() => onRetry?.(content)}
                          attachments={
                            (message as any).experimental_attachments 
                              ? (message as any).experimental_attachments.map((att: any) => ({
                                  id: att.url || att.name,
                                  fileName: att.name || 'attachment',
                                  fileType: att.contentType?.startsWith('image/') ? 'image' : 'file',
                                  mimeType: att.contentType || 'application/octet-stream',
                                  fileSize: att.size || 0,
                                  storageUrl: att.url,
                                  thumbnailUrl: att.url,
                                  storageProvider: 'cloudinary',
                                  createdAt: new Date().toISOString(),
                                }))
                              : undefined
                          }
                        />
                      ) : (
                        <AssistantMessage content={content} usage={(message as any).usage} />
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Action buttons below user message - outside container, right aligned */}
                {isUserMessage && (
                  <div className="flex justify-end gap-1 px-3 sm:px-6 mt-2">
                    {shouldShowRetry && onRetry && (
                      <button
                        onClick={() => onRetry(content)}
                        className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors duration-200 p-1 rounded bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-background-depth-3"
                        title="Retry message"
                      >
                        <div className="i-ph:arrow-clockwise" />
                      </button>
                    )}
                    <button
                      onClick={() => handleCopy(content, index)}
                      className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors duration-200 p-1 px-2 rounded bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-background-depth-3 flex items-center gap-1"
                      title="Copy message"
                    >
                      {copiedIndex === index ? (
                        <>
                          <div className="i-ph:check text-green-500" />
                          <span className="text-xs text-green-500">Copied!</span>
                        </>
                      ) : (
                        <div className="i-ph:copy" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        : null}
      {isStreaming && (
        <div className="text-center w-full text-bolt-elements-textSecondary i-svg-spinners:3-dots-fade text-4xl mt-4"></div>
      )}
      <div className="w-full p-3 sm:p-6">
        <TerminalLog />
      </div>
    </div>
  );
});
