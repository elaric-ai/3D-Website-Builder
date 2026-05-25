import { useStore } from '@nanostores/react';
import { useEffect, useState, useRef } from 'react';
import { cloudStore, fetchTables, fetchTableData, setSelectedTable, createTable, initializeCloudProject } from '~/lib/stores/cloud';
import { currentProjectId } from '~/lib/persistence/useChatHistory';
import { classNames } from '~/utils/classNames';

export function DatabaseView() {
  const { currentProject, tables, selectedTable, tableData, isLoading } = useStore(cloudStore);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [columns, setColumns] = useState([{ name: 'id', type: 'uuid', nullable: false, primaryKey: true }]);
  const [leftWidth, setLeftWidth] = useState<number | null>(null); // null = auto width
  const [isResizing, setIsResizing] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Initialize cloud project from Bolt project
  useEffect(() => {
    const boltProjectId = currentProjectId.get();
    if (boltProjectId) {
      console.log('[DATABASE-VIEW] Initializing with Bolt project:', boltProjectId);
      initializeCloudProject(boltProjectId);
    }
  }, []);

  // Periodically check for cloud project if none exists (in case AI just created one)
  useEffect(() => {
    if (!currentProject) {
      const boltProjectId = currentProjectId.get();
      if (boltProjectId) {
        const interval = setInterval(() => {
          console.log('[DATABASE-VIEW] Checking for new cloud project...');
          initializeCloudProject(boltProjectId);
        }, 3000); // Check every 3 seconds

        return () => clearInterval(interval);
      }
    }
  }, [currentProject]);

  useEffect(() => {
    if (currentProject) {
      fetchTables(currentProject);
    }
  }, [currentProject]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsResizing(true);
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;
      
      const containerRect = containerRef.current.getBoundingClientRect();
      const newWidth = e.clientX - containerRect.left;
      
      const minWidth = 0; // Allow collapsing to 0
      const maxWidth = containerRect.width * 0.9; // Allow up to 90% width
      
      const constrainedWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
      setLeftWidth(constrainedWidth);
      
      // Auto-collapse when dragged very small
      if (constrainedWidth < 50) {
        setIsCollapsed(true);
      } else if (constrainedWidth > 100) {
        setIsCollapsed(false);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  useEffect(() => {
    if (currentProject && selectedTable) {
      fetchTableData(currentProject, selectedTable);
    }
  }, [currentProject, selectedTable]);

  const handleCreateTable = async () => {
    if (!currentProject || !newTableName) return;

    try {
      await createTable(currentProject, newTableName, columns);
      setShowCreateForm(false);
      setNewTableName('');
      setColumns([{ name: 'id', type: 'uuid', nullable: false, primaryKey: true }]);
      // Refresh the tables list after a short delay
      setTimeout(async () => {
        await fetchTables(currentProject);
      }, 1500);
    } catch (error) {
      console.error('Failed to create table:', error);
    }
  };

  const addColumn = () => {
    setColumns([...columns, { name: '', type: 'text', nullable: true, primaryKey: false }]);
  };

  const updateColumn = (index: number, field: string, value: any) => {
    const updated = [...columns];
    updated[index] = { ...updated[index], [field]: value };
    setColumns(updated);
  };

  const removeColumn = (index: number) => {
    setColumns(columns.filter((_, i) => i !== index));
  };

  return (
    <div ref={containerRef} className="flex h-full w-full">
      {/* Tables List */}
      <div 
        className="border-r border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 flex flex-col flex-shrink-0"
        style={{ width: isCollapsed ? '48px' : leftWidth ? `${leftWidth}px` : 'fit-content' }}
      >
        <div className="p-4 border-b border-bolt-elements-borderColor flex justify-between items-center">
          {!isCollapsed && <h3 className="font-semibold text-bolt-elements-textPrimary">Tables</h3>}
          <div className="flex gap-1">
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 bg-transparent hover:bg-bolt-elements-background-depth-3 rounded transition-colors"
              title={isCollapsed ? "Expand" : "Collapse"}
            >
              <div className={`text-lg text-bolt-elements-textPrimary ${isCollapsed ? 'i-ph:caret-right' : 'i-ph:caret-left'}`} />
            </button>
            {!isCollapsed && (
              <button
                onClick={() => setShowCreateForm(true)}
                className="p-1 bg-transparent hover:bg-bolt-elements-background-depth-3 rounded transition-colors"
                title="Create Table"
              >
                <div className="i-ph:plus text-lg text-bolt-elements-textPrimary" />
              </button>
            )}
          </div>
        </div>
        {!isCollapsed && (
          <div className="flex-1 overflow-y-auto p-2">
            {isLoading ? (
              <div className="text-center py-4 text-bolt-elements-textSecondary">Loading...</div>
            ) : tables.length === 0 ? (
              <div className="text-center py-4 text-bolt-elements-textSecondary text-sm">No tables yet</div>
            ) : (
              tables.map((table) => (
                <button
                  key={table.name}
                  onClick={() => setSelectedTable(table.name)}
                  className={classNames(
                    'w-full text-left px-3 py-2 rounded-md text-sm transition-colors mb-1',
                    selectedTable === table.name
                      ? 'bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary'
                      : 'bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary hover:bg-bolt-elements-background-depth-1 hover:text-bolt-elements-textPrimary'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <div className="i-ph:table text-base" />
                    <span className="truncate">{table.name}</span>
                  </div>
                  <div className="text-xs text-bolt-elements-textTertiary mt-1">
                    {table.columns.length} columns
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Resizer */}
      <div
        className={classNames(
          'w-1.5 bg-bolt-elements-borderColor hover:bg-accent-500 cursor-col-resize transition-colors flex items-center justify-center',
          { 'bg-accent-500': isResizing }
        )}
        onMouseDown={handleMouseDown}
      >
        <div className="w-0.5 h-8 bg-bolt-elements-textTertiary rounded-full opacity-50" />
      </div>

      {/* Table Content */}
      <div className="flex-1 flex flex-col overflow-auto">
        {showCreateForm ? (
          <div className="p-6 w-full">
            <div className="max-w-4xl">
              <h2 className="text-xl font-bold text-bolt-elements-textPrimary mb-4">Create Table</h2>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-bolt-elements-textSecondary mb-2">
                  Table Name
                </label>
                <input
                  type="text"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  className="w-full px-3 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary"
                  placeholder="users"
                />
              </div>

              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-medium text-bolt-elements-textSecondary">Columns</label>
                  <button
                    onClick={addColumn}
                    className="text-sm text-accent-500 hover:text-accent-400 flex items-center gap-1 bg-transparent"
                  >
                    <div className="i-ph:plus" />
                    Add Column
                  </button>
                </div>
                
                <div className="space-y-2">
                  {columns.map((col, index) => (
                    <div key={index} className="flex gap-2 items-start">
                      <input
                        type="text"
                        value={col.name}
                        onChange={(e) => updateColumn(index, 'name', e.target.value)}
                        className="flex-1 px-3 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary text-sm"
                        placeholder="column_name"
                      />
                      <select
                        value={col.type}
                        onChange={(e) => updateColumn(index, 'type', e.target.value)}
                        className="px-3 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary text-sm"
                      >
                        <option value="text">text</option>
                        <option value="integer">integer</option>
                        <option value="boolean">boolean</option>
                        <option value="uuid">uuid</option>
                        <option value="timestamp">timestamp</option>
                        <option value="jsonb">jsonb</option>
                      </select>
                      <label className="flex items-center gap-1 text-sm text-bolt-elements-textSecondary">
                        <input
                          type="checkbox"
                          checked={!col.nullable}
                          onChange={(e) => updateColumn(index, 'nullable', !e.target.checked)}
                        />
                        Required
                      </label>
                      {index > 0 && (
                        <button
                          onClick={() => removeColumn(index)}
                          className="p-2 hover:bg-bolt-elements-background-depth-3 rounded text-red-500"
                        >
                          <div className="i-ph:trash" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleCreateTable}
                  disabled={!newTableName || isLoading}
                  className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create Table
                </button>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 bg-bolt-elements-background-depth-3 hover:bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        ) : selectedTable && tableData ? (
          <div className="flex-1 flex flex-col">
            <div className="p-4 border-b border-bolt-elements-borderColor">
              <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">{selectedTable}</h2>
              <p className="text-sm text-bolt-elements-textSecondary">
                {tableData.totalCount} rows
              </p>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {tableData.rows.length === 0 ? (
                <div className="text-center py-8 text-bolt-elements-textSecondary">No data in this table</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-bolt-elements-background-depth-3 sticky top-0">
                    <tr>
                      {tableData.columns.map((col) => (
                        <th
                          key={col}
                          className="px-4 py-2 text-left text-bolt-elements-textSecondary font-medium border-b border-bolt-elements-borderColor"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tableData.rows.map((row, i) => (
                      <tr key={i} className="border-b border-bolt-elements-borderColor hover:bg-bolt-elements-background-depth-3">
                        {tableData.columns.map((col) => (
                          <td key={col} className="px-4 py-2 text-bolt-elements-textPrimary">
                            {typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-bolt-elements-textSecondary">
            Select a table to view its data
          </div>
        )}
      </div>
    </div>
  );
}
