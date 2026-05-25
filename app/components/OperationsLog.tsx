import { useStore } from '@nanostores/react';
import { operationsStore } from '~/lib/stores/operations';
import { classNames } from '~/utils/classNames';

export function OperationsLog() {
  const operations = useStore(operationsStore);

  if (operations.length === 0) {
    return null;
  }

  return (
    <div className="bg-bolt-elements-background-depth-2 rounded-lg p-4 border border-bolt-elements-borderColor">
      <h3 className="text-sm font-semibold text-bolt-elements-textPrimary mb-3">Operations</h3>
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {operations.map((op) => (
          <div
            key={op.id}
            className={classNames(
              'p-2 rounded text-sm border-l-4 flex items-start gap-2',
              {
                'bg-blue-500/10 border-blue-500 text-blue-600': op.status === 'pending',
                'bg-green-500/10 border-green-500 text-green-600': op.status === 'success',
                'bg-red-500/10 border-red-500 text-red-600': op.status === 'error',
              }
            )}
          >
            <div className="flex-1">
              <div className="font-medium">{op.title}</div>
              <div className="text-xs opacity-75">{op.description}</div>
              {op.details && <div className="text-xs mt-1 opacity-75">{op.details}</div>}
              {op.duration && (
                <div className="text-xs opacity-75 mt-1">
                  {op.duration}ms
                </div>
              )}
            </div>
            <div className="flex-shrink-0">
              {op.status === 'pending' && (
                <div className="i-ph:spinner text-lg animate-spin" />
              )}
              {op.status === 'success' && (
                <div className="i-ph:check-circle text-lg" />
              )}
              {op.status === 'error' && (
                <div className="i-ph:warning-circle text-lg" />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
