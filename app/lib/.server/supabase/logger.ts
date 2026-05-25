import type { SupabaseClient } from '@supabase/supabase-js';
import { getProjectSchema } from './client';

/**
 * Log an action to the project's app_logs table
 */
export async function logAction(
  client: SupabaseClient,
  projectId: string,
  action: string,
  metadata: Record<string, any>,
  status: number = 200,
  method: string = 'API'
): Promise<void> {
  try {
    const schema = getProjectSchema(projectId);

    await client.rpc('insert_log', {
      p_schema: schema,
      p_timestamp: Date.now(),
      p_method: method,
      p_path: action,
      p_status: status,
      p_action: action,
      p_metadata: metadata,
    });
  } catch (error) {
    // Log to console but don't throw - logging failures shouldn't break operations
    console.error('Failed to log action:', error);
  }
}

/**
 * Wrap an async function with automatic logging
 */
export function withLogging<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  actionName: string
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    const startTime = Date.now();
    let status = 200;
    let error: any = null;

    try {
      const result = await fn(...args);
      return result;
    } catch (err) {
      status = 500;
      error = err;
      throw err;
    } finally {
      const executionTime = Date.now() - startTime;

      // Extract projectId and client from args if available
      const projectId = args.find((arg) => typeof arg === 'string' && arg.match(/^[0-9a-f-]{36}$/i));
      const client = args.find((arg) => arg?.constructor?.name === 'SupabaseClient');

      if (projectId && client) {
        await logAction(
          client,
          projectId,
          actionName,
          {
            executionTime,
            error: error ? error.message : undefined,
            args: args.map((arg) => {
              // Sanitize args for logging
              if (typeof arg === 'string' && arg.length > 100) {
                return arg.substring(0, 100) + '...';
              }
              if (typeof arg === 'object' && arg !== null) {
                return '[Object]';
              }
              return arg;
            }),
          },
          status
        );
      }
    }
  }) as T;
}

/**
 * Create a logger instance for a specific project
 */
export class ProjectLogger {
  constructor(
    private client: SupabaseClient,
    private projectId: string
  ) {}

  async log(action: string, metadata: Record<string, any> = {}, status: number = 200): Promise<void> {
    await logAction(this.client, this.projectId, action, metadata, status);
  }

  async logError(action: string, error: Error, metadata: Record<string, any> = {}): Promise<void> {
    await logAction(
      this.client,
      this.projectId,
      action,
      {
        ...metadata,
        error: error.message,
        stack: error.stack,
      },
      500
    );
  }

  async logSQL(sql: string, result: any, executionTime: number): Promise<void> {
    await logAction(
      this.client,
      this.projectId,
      'sql_query',
      {
        sql: sql.length > 500 ? sql.substring(0, 500) + '...' : sql,
        rowCount: result?.length || 0,
        executionTime,
      },
      200,
      'SQL'
    );
  }

  async logTableCreation(tableName: string, columns: any[]): Promise<void> {
    await logAction(
      this.client,
      this.projectId,
      'create_table',
      {
        tableName,
        columnCount: columns.length,
        columns: columns.map((c) => ({ name: c.name, type: c.type })),
      },
      200,
      'DDL'
    );
  }

  async logStorageAction(action: string, bucketName: string, metadata: Record<string, any> = {}): Promise<void> {
    await logAction(
      this.client,
      this.projectId,
      action,
      {
        bucketName,
        ...metadata,
      },
      200,
      'STORAGE'
    );
  }

  async logAuthAction(action: string, userId: string, metadata: Record<string, any> = {}): Promise<void> {
    await logAction(
      this.client,
      this.projectId,
      action,
      {
        userId,
        ...metadata,
      },
      200,
      'AUTH'
    );
  }
}

/**
 * Get logs for a project
 */
export async function getProjectLogs(
  client: SupabaseClient,
  projectId: string,
  options: {
    limit?: number;
    offset?: number;
    action?: string;
    method?: string;
    startTime?: number;
    endTime?: number;
  } = {}
): Promise<{ logs: any[]; total: number }> {
  const schema = getProjectSchema(projectId);
  const { limit = 100, offset = 0, action, method, startTime, endTime } = options;

  // Build WHERE clauses
  const conditions: string[] = [];
  if (action) conditions.push(`action = '${action}'`);
  if (method) conditions.push(`method = '${method}'`);
  if (startTime) conditions.push(`timestamp >= ${startTime}`);
  if (endTime) conditions.push(`timestamp <= ${endTime}`);

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Query logs using raw SQL
  const logsSQL = `
    SELECT * FROM ${schema}.app_logs
    ${whereClause}
    ORDER BY timestamp DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  const countSQL = `
    SELECT COUNT(*) as total FROM ${schema}.app_logs
    ${whereClause}
  `;

  const { data: logsData, error: logsError } = await client.rpc('query_sql', { sql: logsSQL });
  const { data: countData, error: countError } = await client.rpc('query_sql', { sql: countSQL });

  if (logsError) {
    throw new Error(`Failed to fetch logs: ${logsError.message}`);
  }

  const logs = Array.isArray(logsData) ? logsData.map((row: any) => row.result || row) : [];
  const total = Array.isArray(countData) && countData.length > 0 
    ? parseInt((countData[0].result || countData[0]).total) 
    : 0;

  return {
    logs,
    total,
  };
}
