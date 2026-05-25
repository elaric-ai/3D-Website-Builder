import { useStore } from '@nanostores/react';
import { useState } from 'react';
import { cloudStore, sqlEditorStore, executeSQL, setSQLQuery } from '~/lib/stores/cloud';
import { classNames } from '~/utils/classNames';

export function SQLEditor() {
  const { currentProject } = useStore(cloudStore);
  const { query, result, isExecuting, error } = useStore(sqlEditorStore);
  const [localQuery, setLocalQuery] = useState(query);

  const handleExecute = async () => {
    if (!currentProject || !localQuery.trim()) return;

    setSQLQuery(localQuery);
    try {
      await executeSQL(currentProject, localQuery);
    } catch (err) {
      // Error is handled in store
    }
  };

  const exampleQueries = [
    'SELECT * FROM users LIMIT 10;',
    'INSERT INTO users (email, name) VALUES (\'user@example.com\', \'John Doe\');',
    'UPDATE users SET name = \'Jane Doe\' WHERE email = \'user@example.com\';',
    'DELETE FROM users WHERE email = \'user@example.com\';',
  ];

  return (
    <div className="flex flex-col h-full w-full">
      {/* Editor Header */}
      <div className="p-4 border-b border-bolt-elements-borderColor flex justify-between items-center">
        <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">SQL Editor</h2>
        <button
          onClick={handleExecute}
          disabled={!localQuery.trim() || isExecuting}
          className={classNames(
            'px-4 py-2 rounded-md flex items-center gap-2 transition-colors',
            {
              'bg-accent-500 hover:bg-accent-600 text-white': !isExecuting,
              'bg-bolt-elements-background-depth-3 text-bolt-elements-textTertiary cursor-not-allowed': isExecuting,
            }
          )}
        >
          {isExecuting ? (
            <>
              <div className="i-svg-spinners:90-ring-with-bg" />
              Executing...
            </>
          ) : (
            <>
              <div className="i-ph:play-fill" />
              Run Query
            </>
          )}
        </button>
      </div>

      {/* SQL Editor */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 flex">
          {/* Query Input */}
          <div className="flex-1 flex flex-col border-r border-bolt-elements-borderColor">
            <div className="p-2 bg-bolt-elements-background-depth-2 border-b border-bolt-elements-borderColor text-xs text-bolt-elements-textSecondary">
              Query
            </div>
            <textarea
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              className="flex-1 p-4 bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary font-mono text-sm resize-none focus:outline-none"
              placeholder="Enter your SQL query here..."
              spellCheck={false}
            />
            
            {/* Example Queries */}
            <div className="p-4 border-t border-bolt-elements-borderColor bg-bolt-elements-background-depth-2">
              <div className="text-xs text-bolt-elements-textSecondary mb-2">Example Queries:</div>
              <div className="space-y-1">
                {exampleQueries.map((ex, i) => (
                  <button
                    key={i}
                    onClick={() => setLocalQuery(ex)}
                    className="block w-full text-left px-2 py-1 text-xs font-mono text-bolt-elements-textSecondary bg-bolt-elements-background-depth-3 hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-1 rounded"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="flex-1 flex flex-col">
            <div className="p-2 bg-bolt-elements-background-depth-2 border-b border-bolt-elements-borderColor text-xs text-bolt-elements-textSecondary flex justify-between items-center">
              <span>Results</span>
              {result && (
                <span className="text-bolt-elements-textTertiary">
                  {result.rowCount} rows • {result.executionTime}ms
                </span>
              )}
            </div>
            
            <div className="flex-1 overflow-auto p-4">
              {error ? (
                <div className="bg-red-500/10 border border-red-500/30 rounded-md p-4">
                  <div className="flex items-start gap-2">
                    <div className="i-ph:warning-circle text-red-500 text-xl flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-red-500 mb-1">Error</div>
                      <div className="text-sm text-bolt-elements-textSecondary">{error}</div>
                    </div>
                  </div>
                </div>
              ) : result && result.data ? (
                result.data.length === 0 ? (
                  <div className="text-center py-8 text-bolt-elements-textSecondary">
                    Query executed successfully. No rows returned.
                  </div>
                ) : (
                  <div className="overflow-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-bolt-elements-background-depth-3 sticky top-0">
                        <tr>
                          {Object.keys(result.data[0]).map((key) => (
                            <th
                              key={key}
                              className="px-4 py-2 text-left text-bolt-elements-textSecondary font-medium border-b border-bolt-elements-borderColor"
                            >
                              {key}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.data.map((row: any, i: number) => (
                          <tr
                            key={i}
                            className="border-b border-bolt-elements-borderColor hover:bg-bolt-elements-background-depth-3"
                          >
                            {Object.values(row).map((val: any, j: number) => (
                              <td key={j} className="px-4 py-2 text-bolt-elements-textPrimary font-mono text-xs">
                                {typeof val === 'object' ? JSON.stringify(val) : String(val ?? 'NULL')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="flex items-center justify-center h-full text-bolt-elements-textSecondary">
                  <div className="text-center">
                    <div className="i-ph:database text-4xl mb-2 opacity-50" />
                    <p>Run a query to see results</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
