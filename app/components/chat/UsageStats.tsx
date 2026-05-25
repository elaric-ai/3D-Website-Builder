/**
 * Usage Statistics Component
 * Displays AI usage metrics for the current chat
 */

import { memo } from 'react';

interface UsageStatsProps {
  model?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  cost?: number;
  creditsUsed?: number;  // Add credits field
  responseTimeMs?: number;
}

export const UsageStats = memo(({
  model,
  promptTokens,
  completionTokens,
  totalTokens,
  cost,
  creditsUsed,
  responseTimeMs,
}: UsageStatsProps) => {
  if (!totalTokens) {
    return null;
  }

  return (
    <div className="usage-stats text-xs text-bolt-elements-textTertiary mt-2 flex flex-wrap gap-3">
      {model && (
        <div className="flex items-center gap-1">
          <span className="i-ph:cpu text-sm" />
          <span>{model.split('/').pop()}</span>
        </div>
      )}
      
      {totalTokens && (
        <div className="flex items-center gap-1">
          <span className="i-ph:coins text-sm" />
          <span>{totalTokens.toLocaleString()} tokens</span>
        </div>
      )}
      
      {promptTokens && completionTokens && (
        <div className="flex items-center gap-1">
          <span className="i-ph:arrow-right text-sm" />
          <span>{promptTokens.toLocaleString()} → {completionTokens.toLocaleString()}</span>
        </div>
      )}
      
      {cost !== undefined && cost > 0 && (
        <div className="flex items-center gap-1">
          <span className="i-ph:currency-dollar text-sm" />
          <span>${cost.toFixed(6)}</span>
        </div>
      )}
      
      {creditsUsed !== undefined && creditsUsed > 0 && (
        <div className="flex items-center gap-1">
          <span className="i-ph:lightning text-sm text-yellow-500" />
          <span className="font-medium text-yellow-500">{creditsUsed.toFixed(4)} credits</span>
        </div>
      )}
      
      {responseTimeMs && (
        <div className="flex items-center gap-1">
          <span className="i-ph:timer text-sm" />
          <span>{(responseTimeMs / 1000).toFixed(2)}s</span>
        </div>
      )}
    </div>
  );
});

UsageStats.displayName = 'UsageStats';
