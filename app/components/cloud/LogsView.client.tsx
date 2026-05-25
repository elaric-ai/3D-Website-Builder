import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { cloudStore, fetchLogs } from '~/lib/stores/cloud';

export function LogsView() {
  const { currentProject, logs, isLoading } = useStore(cloudStore);
  const [expandedLog, setExpandedLog] = useState<string | null>(null);

  useEffect(() => {
    if (currentProject) fetchLogs(currentProject);
  }, [currentProject]);

  const getMethodColor = (method: string) => {
    const colors: Record<string, string> = {
      API: 'text-blue-500',
      SQL: 'text-green-500',
      DDL: 'text-purple-500',
      STORAGE: 'text-orange-500',
      AUTH: 'text-pink-500',
    };
    return colors[method] || 'text-gray-500';
  };

  const getStatusColor = (status: number) => {
    if (status >= 200 && status < 300) return 'text-green-500';
    if (status >= 400) return 'text-red-500';
    return 'text-yellow-500';
  };

  return (
    <div className="p-6 w-full">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-bolt-elements-textPrimary">Activity Logs</h2>
        <button
          onClick={() => currentProject && fetchLogs(currentProject)}
          disabled={isLoading}
          className="px-4 py-2 bg-bolt-elements-background-depth-3 hover:bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded-md flex items-center gap-2"
        >
          <div className={`i-ph:arrow-clockwise ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="space-y-2">
        {logs.map((log) => (
          <div
            key={log.id}
            className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor overflow-hidden"
          >
            <button
              onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
              className="w-full p-4 text-left bg-bolt-elements-background-depth-2 hover:bg-bolt-elements-background-depth-3 transition-colors"
            >
              <div className="flex items-center gap-4">
                <span className="text-xs text-bolt-elements-textTertiary font-mono">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className={`text-xs font-semibold ${getMethodColor(log.method)}`}>
                  {log.method}
                </span>
                <span className={`text-xs font-mono ${getStatusColor(log.status)}`}>
                  {log.status}
                </span>
                <span className="text-sm text-bolt-elements-textPrimary flex-1">{log.action}</span>
                <div className={`i-ph:caret-${expandedLog === log.id ? 'up' : 'down'} text-bolt-elements-textSecondary`} />
              </div>
            </button>
            
            {expandedLog === log.id && (
              <div className="px-4 pb-4 border-t border-bolt-elements-borderColor">
                <pre className="text-xs text-bolt-elements-textSecondary font-mono bg-bolt-elements-background-depth-1 p-3 rounded mt-2 overflow-auto">
                  {JSON.stringify(log.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        ))}
      </div>

      {logs.length === 0 && (
        <div className="text-center py-12 text-bolt-elements-textSecondary">No logs yet</div>
      )}
    </div>
  );
}
