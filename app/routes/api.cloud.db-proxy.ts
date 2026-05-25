/**
 * Database Proxy API
 * Allows WebContainer apps to securely access their isolated database schemas
 * without exposing platform credentials
 * 
 * Supports TWO modes:
 * 1. Default Mode: Uses platform's Supabase with schema isolation (project_xxx)
 * 2. External Mode: Uses user's own Supabase project with their credentials
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

interface ProxyRequest {
  projectId: string;
  operation: 'select' | 'insert' | 'update' | 'delete';
  table: string;
  columns?: string;
  data?: any;
  filters?: {
    eq?: { column: string; value: any };
    neq?: { column: string; value: any };
    gt?: { column: string; value: any };
    lt?: { column: string; value: any };
    limit?: number;
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  
  try {
    // Parse request body
    const body: ProxyRequest = await request.json();
    const { projectId, operation, table, columns, data, filters } = body;

    console.log('[DB-PROXY] Request:', { projectId, operation, table });

    // Validate required fields
    if (!projectId || !operation || !table) {
      return json(
        { error: 'Missing required fields: projectId, operation, table' },
        { status: 400 }
      );
    }

    // Verify project exists and user owns it (using platform DB)
    const headers = new Headers();
    const platformSupabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);

    const { data: project, error: projectError } = await platformSupabase
      .from('projects')
      .select('id, user_id, cloud_mode')
      .eq('id', projectId as any)
      .single();

    if (projectError || !project) {
      console.error('[DB-PROXY] Project not found:', projectId);
      return json({ error: 'Project not found' }, { status: 404 });
    }

    // Get the correct Supabase client (handles both default and external modes)
    // This automatically uses user's credentials if they connected external Supabase
    const { client: supabase, mode } = await getProjectSupabase(
      projectId,
      context.cloudflare.env as Env
    );

    console.log('[DB-PROXY] Mode:', mode);

    // Determine schema based on mode
    let schema: string;
    if (mode === 'external') {
      // External Supabase: Use public schema (user's own project)
      schema = 'public';
      console.log('[DB-PROXY] Using external Supabase (user\'s credentials) with public schema');
    } else {
      // Default mode: Use project-specific schema for isolation
      schema = `project_${projectId.replace(/-/g, '_')}`;
      console.log('[DB-PROXY] Using platform Supabase with schema:', schema);
    }

    // Execute operation based on type
    let result;

    switch (operation) {
      case 'select':
        result = await executeSelect(supabase, schema, table, columns, filters);
        break;

      case 'insert':
        result = await executeInsert(supabase, schema, table, data);
        break;

      case 'update':
        result = await executeUpdate(supabase, schema, table, data, filters);
        break;

      case 'delete':
        result = await executeDelete(supabase, schema, table, filters);
        break;

      default:
        return json({ error: `Unsupported operation: ${operation}` }, { status: 400 });
    }

    console.log('[DB-PROXY] Operation successful');
    return json(result, { 
      headers: {
        ...Object.fromEntries(headers.entries()),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      }
    });
  } catch (error) {
    console.error('[DB-PROXY] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { 
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        }
      }
    );
  }
}

// Handle OPTIONS preflight request for CORS
export async function loader() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

/**
 * Execute SELECT query
 */
async function executeSelect(
  supabase: any,
  schema: string,
  table: string,
  columns?: string,
  filters?: ProxyRequest['filters']
) {
  const selectColumns = columns || '*';
  
  // Build query with schema context
  const query = `
    SELECT ${selectColumns}
    FROM ${schema}.${table}
    ${buildWhereClause(filters)}
    ${filters?.limit ? `LIMIT ${filters.limit}` : ''}
  `;

  console.log('[DB-PROXY] SELECT query:', query);

  const { data, error } = await supabase.rpc('query_sql', { sql: query });

  if (error) {
    console.error('[DB-PROXY] SELECT error:', error);
    return { data: null, error };
  }

  // Parse JSONB results
  const parsedData = data?.map((row: any) => row.result) || [];
  return { data: parsedData, error: null };
}

/**
 * Execute INSERT query
 */
async function executeInsert(supabase: any, schema: string, table: string, data: any) {
  if (!data) {
    return { data: null, error: { message: 'No data provided for insert' } };
  }

  // Handle array of records or single record
  const records = Array.isArray(data) ? data : [data];
  
  // Build INSERT query
  const columns = Object.keys(records[0]);
  const values = records
    .map((record) => {
      const vals = columns.map((col) => {
        const val = record[col];
        if (val === null) return 'NULL';
        if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
        if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
        return val;
      });
      return `(${vals.join(', ')})`;
    })
    .join(', ');

  const query = `
    INSERT INTO ${schema}.${table} (${columns.join(', ')})
    VALUES ${values}
    RETURNING *
  `;

  console.log('[DB-PROXY] INSERT query:', query);

  const { data: result, error } = await supabase.rpc('query_sql', { sql: query });

  if (error) {
    console.error('[DB-PROXY] INSERT error:', error);
    return { data: null, error };
  }

  const parsedData = result?.map((row: any) => row.result) || [];
  return { data: parsedData, error: null };
}

/**
 * Execute UPDATE query
 */
async function executeUpdate(
  supabase: any,
  schema: string,
  table: string,
  data: any,
  filters?: ProxyRequest['filters']
) {
  if (!data) {
    return { data: null, error: { message: 'No data provided for update' } };
  }

  // Build SET clause
  const setClause = Object.entries(data)
    .map(([key, val]) => {
      if (val === null) return `${key} = NULL`;
      if (typeof val === 'string') return `${key} = '${val.replace(/'/g, "''")}'`;
      if (typeof val === 'object') return `${key} = '${JSON.stringify(val).replace(/'/g, "''")}'`;
      return `${key} = ${val}`;
    })
    .join(', ');

  const query = `
    UPDATE ${schema}.${table}
    SET ${setClause}
    ${buildWhereClause(filters)}
    RETURNING *
  `;

  console.log('[DB-PROXY] UPDATE query:', query);

  const { data: result, error } = await supabase.rpc('query_sql', { sql: query });

  if (error) {
    console.error('[DB-PROXY] UPDATE error:', error);
    return { data: null, error };
  }

  const parsedData = result?.map((row: any) => row.result) || [];
  return { data: parsedData, error: null };
}

/**
 * Execute DELETE query
 */
async function executeDelete(
  supabase: any,
  schema: string,
  table: string,
  filters?: ProxyRequest['filters']
) {
  const query = `
    DELETE FROM ${schema}.${table}
    ${buildWhereClause(filters)}
    RETURNING *
  `;

  console.log('[DB-PROXY] DELETE query:', query);

  const { data: result, error } = await supabase.rpc('query_sql', { sql: query });

  if (error) {
    console.error('[DB-PROXY] DELETE error:', error);
    return { data: null, error };
  }

  const parsedData = result?.map((row: any) => row.result) || [];
  return { data: parsedData, error: null };
}

/**
 * Build WHERE clause from filters
 */
function buildWhereClause(filters?: ProxyRequest['filters']): string {
  if (!filters) return '';

  const conditions: string[] = [];

  if (filters.eq) {
    const { column, value } = filters.eq;
    const val = typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value;
    conditions.push(`${column} = ${val}`);
  }

  if (filters.neq) {
    const { column, value } = filters.neq;
    const val = typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value;
    conditions.push(`${column} != ${val}`);
  }

  if (filters.gt) {
    const { column, value } = filters.gt;
    conditions.push(`${column} > ${value}`);
  }

  if (filters.lt) {
    const { column, value } = filters.lt;
    conditions.push(`${column} < ${value}`);
  }

  return conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
}
