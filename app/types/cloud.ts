/**
 * Cloud System Type Definitions
 */

export type CloudMode = 'default' | 'external';

export interface Project {
  id: string;
  name: string;
  cloudMode: CloudMode;
  supabaseUrl?: string;
  encryptedKey?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CloudTable {
  schema: string;
  name: string;
  columns: CloudColumn[];
  rowCount?: number;
}

export interface CloudColumn {
  name: string;
  type: string;
  nullable: boolean;
  default?: string;
  isPrimaryKey?: boolean;
}

export interface CloudTableData {
  columns: string[];
  rows: Record<string, any>[];
  totalCount: number;
}

export interface AppLog {
  id: string;
  timestamp: number;
  method: string;
  path: string;
  status: number;
  action: string;
  metadata: Record<string, any>;
  createdAt?: string;
}

export interface CloudCredentials {
  projectId: string;
  supabaseUrl: string;
  serviceRoleKey: string;
}

export interface StorageBucket {
  id: string;
  name: string;
  public: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StorageFile {
  name: string;
  id: string;
  size: number;
  mimeType: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
  createdAt: string;
  lastSignIn?: string;
}

export interface SQLQueryResult {
  success: boolean;
  data?: any[];
  error?: string;
  rowCount?: number;
  executionTime?: number;
}

export interface CreateTableParams {
  projectId: string;
  tableName: string;
  columns: Array<{
    name: string;
    type: string;
    nullable?: boolean;
    default?: string;
    primaryKey?: boolean;
  }>;
}

export interface RunSQLParams {
  projectId: string;
  sql: string;
}

export interface CreateBucketParams {
  projectId: string;
  bucketName: string;
  isPublic?: boolean;
}

export interface CreateUserParams {
  projectId: string;
  email: string;
  password: string;
  emailConfirm?: boolean;
}

export interface ConnectSupabaseParams {
  projectId: string;
  supabaseUrl: string;
  serviceRoleKey: string;
}

// Cloud Store State
export interface CloudState {
  currentProject: string | null;
  activeTab: 'overview' | 'database' | 'sql' | 'users' | 'storage' | 'logs' | 'deploy' | 'settings' | 'skills' | 'assets' | 'videos' | 'video-to-frames';
  tables: CloudTable[];
  logs: AppLog[];
  users: AuthUser[];
  buckets: StorageBucket[];
  selectedTable: string | null;
  tableData: CloudTableData | null;
  isLoading: boolean;
  error: string | null;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface LogsResponse {
  logs: AppLog[];
  total: number;
  page: number;
  pageSize: number;
}
