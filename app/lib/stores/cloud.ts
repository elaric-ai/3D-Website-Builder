/**
 * Cloud Store - State management for Cloud features
 */

import { atom, map } from 'nanostores';
import { addToast } from './toast';
import { startOperation, completeOperation } from './operations';
import { addTerminalEvent } from './terminal-events';
import type {
  CloudState,
  CloudTable,
  AppLog,
  AuthUser,
  StorageBucket,
  CloudTableData,
  Project,
} from '~/types/cloud';

/**
 * Main cloud state
 */
export const cloudStore = map<CloudState>({
  currentProject: null,
  activeTab: 'deploy', // Default to deploy tab
  tables: [],
  logs: [],
  users: [],
  buckets: [],
  selectedTable: null,
  tableData: null,
  isLoading: false,
  error: null,
});

/**
 * Current project details
 */
export const currentProjectDetails = atom<Project | null>(null);

/**
 * SQL editor state
 */
export const sqlEditorStore = map({
  query: '',
  result: null as any,
  isExecuting: false,
  error: null as string | null,
});

/**
 * Actions
 */

export function setCurrentProject(projectId: string | null) {
  cloudStore.setKey('currentProject', projectId);
  if (!projectId) {
    currentProjectDetails.set(null);
  }
}

/**
 * Initialize cloud project from Bolt project
 * Checks if Bolt project has a cloud_project_id and sets it
 */
export async function initializeCloudProject(boltProjectId: string) {
  try {
    console.log('[CLOUD] Initializing cloud project for Bolt project:', boltProjectId);
    
    // Fetch the Bolt project to get cloud_project_id
    const response = await fetch(`/api/cloud/bolt-project/${boltProjectId}`);
    
    if (!response.ok) {
      if (response.status === 404) {
        // Bolt project doesn't exist yet or has no cloud_project_id - this is NORMAL
        console.log('[CLOUD] No cloud project found for this Bolt project (expected for new chats)');
        setCurrentProject(null);
        return;
      }
      console.warn('[CLOUD] Failed to fetch Bolt project:', response.status);
      setCurrentProject(null);
      return;
    }
    
    const result = await response.json();
    
    if (result.success && result.data?.cloud_project_id) {
      console.log('[CLOUD] ✅ Found cloud project:', result.data.cloud_project_id);
      setCurrentProject(result.data.cloud_project_id);
      await fetchProjectDetails(result.data.cloud_project_id);
    } else {
      // No cloud_project_id yet - user hasn't created a database
      console.log('[CLOUD] No cloud project created yet - waiting for user to add database');
      setCurrentProject(null);
    }
  } catch (error) {
    console.error('[CLOUD] Error initializing cloud project:', error);
    setCurrentProject(null);
  }
}

export function setActiveTab(tab: CloudState['activeTab']) {
  cloudStore.setKey('activeTab', tab);
}

export function setTables(tables: CloudTable[]) {
  cloudStore.setKey('tables', tables);
}

export function setLogs(logs: AppLog[]) {
  cloudStore.setKey('logs', logs);
}

export function setUsers(users: AuthUser[]) {
  cloudStore.setKey('users', users);
}

export function setBuckets(buckets: StorageBucket[]) {
  cloudStore.setKey('buckets', buckets);
}

export function setSelectedTable(tableName: string | null) {
  cloudStore.setKey('selectedTable', tableName);
  if (!tableName) {
    cloudStore.setKey('tableData', null);
  }
}

export function setTableData(data: CloudTableData | null) {
  cloudStore.setKey('tableData', data);
}

export function setLoading(isLoading: boolean) {
  cloudStore.setKey('isLoading', isLoading);
}

export function setError(error: string | null) {
  cloudStore.setKey('error', error);
}

export function setSQLQuery(query: string) {
  sqlEditorStore.setKey('query', query);
}

export function setSQLResult(result: any) {
  sqlEditorStore.setKey('result', result);
}

export function setSQLExecuting(isExecuting: boolean) {
  sqlEditorStore.setKey('isExecuting', isExecuting);
}

export function setSQLError(error: string | null) {
  sqlEditorStore.setKey('error', error);
}

/**
 * API Helpers
 */

export async function fetchProjects(): Promise<Project[]> {
  try {
    const response = await fetch('/api/cloud/projects');
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch projects');
    }
    return data.data || [];
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch projects');
    return [];
  }
}

export async function fetchProjectDetails(projectId: string): Promise<void> {
  try {
    setLoading(true);
    const response = await fetch(`/api/cloud/projects?id=${projectId}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch project');
    }
    currentProjectDetails.set(data.data);
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch project');
  } finally {
    setLoading(false);
  }
}

export async function fetchTables(projectId: string, silent = false): Promise<void> {
  try {
    if (!silent) {
      setLoading(true);
    }
    const response = await fetch(`/api/cloud/database?projectId=${projectId}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch tables');
    }
    setTables(data.data || []);
    setError(null);
  } catch (error) {
    if (!silent) {
      setError(error instanceof Error ? error.message : 'Failed to fetch tables');
    }
  } finally {
    if (!silent) {
      setLoading(false);
    }
  }
}

export async function fetchTableData(projectId: string, tableName: string, limit = 50): Promise<void> {
  try {
    setLoading(true);
    const response = await fetch(`/api/cloud/database?projectId=${projectId}&table=${tableName}&limit=${limit}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch table data');
    }
    setTableData(data.data);
    setError(null);
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch table data');
  } finally {
    setLoading(false);
  }
}

export async function executeSQL(projectId: string, sql: string): Promise<any> {
  try {
    setSQLExecuting(true);
    setSQLError(null);

    const response = await fetch('/api/cloud/database', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        action: 'execute_sql',
        sql,
      }),
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to execute SQL');
    }

    setSQLResult(data.data);
    return data.data;
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to execute SQL';
    setSQLError(errorMsg);
    throw error;
  } finally {
    setSQLExecuting(false);
  }
}

export async function fetchLogs(projectId: string, limit = 100): Promise<void> {
  try {
    setLoading(true);
    const response = await fetch(`/api/cloud/logs?projectId=${projectId}&limit=${limit}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch logs');
    }
    setLogs(data.data?.logs || []);
    setError(null);
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch logs');
  } finally {
    setLoading(false);
  }
}

export async function fetchUsers(projectId: string): Promise<void> {
  try {
    setLoading(true);
    const response = await fetch(`/api/cloud/auth?projectId=${projectId}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch users');
    }
    setUsers(data.data || []);
    setError(null);
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch users');
  } finally {
    setLoading(false);
  }
}

export async function fetchBuckets(projectId: string): Promise<void> {
  try {
    setLoading(true);
    const response = await fetch(`/api/cloud/storage?projectId=${projectId}`);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to fetch buckets');
    }
    setBuckets(data.data || []);
    setError(null);
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Failed to fetch buckets');
  } finally {
    setLoading(false);
  }
}

export async function createTable(
  projectId: string,
  tableName: string,
  columns: Array<{ name: string; type: string; nullable?: boolean; primaryKey?: boolean }>
): Promise<void> {
  const opId = startOperation('create', `Create Table`, `Creating table "${tableName}" with ${columns.length} columns`);
  addTerminalEvent('command', `CREATE TABLE ${tableName} (${columns.map(c => `${c.name} ${c.type}`).join(', ')})`);
  
  try {
    setLoading(true);
    const response = await fetch('/api/cloud/database', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        action: 'create_table',
        tableName,
        columns,
      }),
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to create table');
    }

    completeOperation(opId, 'success', `Table "${tableName}" created`);
    addTerminalEvent('success', `Table "${tableName}" created successfully`);
    addToast(`Table "${tableName}" created successfully`, 'success');
    // Refresh tables list
    await fetchTables(projectId);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to create table';
    setError(errorMsg);
    completeOperation(opId, 'error', errorMsg);
    addTerminalEvent('error', errorMsg);
    addToast(errorMsg, 'error');
    throw error;
  } finally {
    setLoading(false);
  }
}

export async function createUser(projectId: string, email: string, password: string): Promise<void> {
  const opId = startOperation('create', `Create User`, `Creating user account for "${email}"`);
  addTerminalEvent('command', `CREATE USER ${email}`);
  
  try {
    setLoading(true);
    const response = await fetch('/api/cloud/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        action: 'create_user',
        email,
        password,
        emailConfirm: true,
      }),
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to create user');
    }

    completeOperation(opId, 'success', `User "${email}" created`);
    addTerminalEvent('success', `User "${email}" created successfully`);
    addToast(`User "${email}" created successfully`, 'success');
    // Refresh users list
    await fetchUsers(projectId);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to create user';
    setError(errorMsg);
    completeOperation(opId, 'error', errorMsg);
    addTerminalEvent('error', errorMsg);
    addToast(errorMsg, 'error');
    throw error;
  } finally {
    setLoading(false);
  }
}

export async function deleteUser(projectId: string, userId: string): Promise<void> {
  const opId = startOperation('delete', `Delete User`, `Deleting user account`);
  addTerminalEvent('command', `DELETE USER ${userId}`);
  
  try {
    setLoading(true);
    const response = await fetch('/api/cloud/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        action: 'delete_user',
        userId,
      }),
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to delete user');
    }

    completeOperation(opId, 'success', `User deleted`);
    addTerminalEvent('success', `User deleted successfully`);
    addToast('User deleted successfully', 'success');
    // Refresh users list
    await fetchUsers(projectId);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to delete user';
    setError(errorMsg);
    completeOperation(opId, 'error', errorMsg);
    addTerminalEvent('error', errorMsg);
    addToast(errorMsg, 'error');
    throw error;
  } finally {
    setLoading(false);
  }
}

export async function createBucket(projectId: string, bucketName: string, isPublic = false): Promise<void> {
  const opId = startOperation('create', `Create Bucket`, `Creating storage bucket "${bucketName}"`);
  addTerminalEvent('command', `CREATE BUCKET ${bucketName} (public: ${isPublic})`);
  
  try {
    setLoading(true);
    const response = await fetch('/api/cloud/storage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        action: 'create_bucket',
        bucketName,
        isPublic,
      }),
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to create bucket');
    }

    completeOperation(opId, 'success', `Bucket "${bucketName}" created`);
    addTerminalEvent('success', `Bucket "${bucketName}" created successfully`);
    addToast(`Bucket "${bucketName}" created successfully`, 'success');
    // Refresh buckets list
    await fetchBuckets(projectId);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to create bucket';
    setError(errorMsg);
    completeOperation(opId, 'error', errorMsg);
    addTerminalEvent('error', errorMsg);
    addToast(errorMsg, 'error');
    throw error;
  } finally {
    setLoading(false);
  }
}

/**
 * Reset store
 */
export function resetCloudStore() {
  cloudStore.set({
    currentProject: null,
    activeTab: 'deploy', // Default to deploy tab
    tables: [],
    logs: [],
    users: [],
    buckets: [],
    selectedTable: null,
    tableData: null,
    isLoading: false,
    error: null,
  });
  currentProjectDetails.set(null);
  sqlEditorStore.set({
    query: '',
    result: null,
    isExecuting: false,
    error: null,
  });
}
