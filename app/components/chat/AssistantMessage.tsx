import { memo, useState } from 'react';
import { Markdown } from './Markdown';
import { UsageStats } from './UsageStats';

interface AssistantMessageProps {
  content: string;
  usage?: {
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    cost?: number;
    creditsUsed?: number;
  };
}

export const AssistantMessage = memo(({ content, usage }: AssistantMessageProps) => {
  const [showCopyFeedback, setShowCopyFeedback] = useState(false);

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setShowCopyFeedback(true);
      setTimeout(() => setShowCopyFeedback(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* Message content */}
      <Markdown html>{content}</Markdown>
      
      {/* Usage stats */}
      {usage && (
        <UsageStats
          model={usage.model}
          promptTokens={usage.promptTokens}
          completionTokens={usage.completionTokens}
          totalTokens={usage.totalTokens}
          cost={usage.cost}
          creditsUsed={usage.creditsUsed}
        />
      )}
      
      {/* Copy button - always visible */}
      <div className="flex justify-start mt-3 mb-2">
        <button
          onClick={copyToClipboard}
          className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors p-2 rounded bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor"
          title="Copy response"
        >
          {showCopyFeedback ? (
            <div className="i-ph:check text-green-500" />
          ) : (
            <div className="i-ph:copy" />
          )}
        </button>
      </div>
    </div>
  );
});
