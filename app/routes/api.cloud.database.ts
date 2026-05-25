import { type ActionFunctionArgs, type LoaderFunctionArgs, json } from '@remix-run/cloudflare';
import type { ApiResponse, CloudTable, CloudTableData, SQLQueryResult } from '~/types/cloud';

/**
 * GET /api/cloud/database?projectId=xxx - List tables
 * GET /api/cloud/database?projectId=xxx&table=yyy - Get table data
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase, getProjectSchema, getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  /**
   * Verify user owns the project (using cookies)
   */
  async function verifyProjectOwnership(projectId: string, request: Request): Promise<{ authorized: boolean; userId?: string; error?: string }> {
    try {
      // Create Supabase client that reads from cookies
      const headers = new Headers();
      const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
      
      // Get user from session (cookies)
      const { data: { user }, error: authError } = await supabase.auth.getUser();

      if (authError || !user) {
        return { authorized: false, error: 'Not authenticated' };
      }

      // Check if user owns the project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('user_id')
        .eq('id', projectId)
        .single();

      if (projectError || !project) {
        return { authorized: false, error: 'Project not found' };
      }

      if (project.user_id !== user.id) {
        return { authorized: false, error: 'Unauthorized: You do not own this project' };
      }

      return { authorized: true, userId: user.id };
    } catch (error) {
      console.error('[AUTH] Error verifying project ownership:', error);
      return { authorized: false, error: 'Authorization check failed' };
    }
  }
  
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    const tableName = url.searchParams.get('table');
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const offset = parseInt(url.searchParams.get('offset') || '0');

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    // 🔒 VERIFY USER OWNS THIS PROJECT
    const authCheck = await verifyProjectOwnership(projectId, request);
    if (!authCheck.authorized) {
      console.warn('[DATABASE-API] Unauthorized access attempt to project:', projectId);
      return json<ApiResponse>({ success: false, error: authCheck.error || 'Unauthorized' }, { status: 401 });
    }

    console.log('[DATABASE-API] ✅ User authorized for project:', projectId);

    const { client, mode } = await getProjectSupabase(projectId, context.cloudflare.env as Env);
    const schema = mode === 'default' ? getProjectSchema(projectId) : 'public';

    if (tableName) {
      // Get table data using raw SQL
      const dataSQL = `
        SELECT * FROM ${schema}.${tableName}
        LIMIT ${limit} OFFSET ${offset}
      `;
      
      const countSQL = `
        SELECT COUNT(*) as total FROM ${schema}.${tableName}
      `;

      const { data: tableRows, error: dataError } = await client.rpc('query_sql', { sql: dataSQL });
      const { data: countData, error: countError } = await client.rpc('query_sql', { sql: countSQL });

      if (dataError) {
        return json<ApiResponse>({ success: false, error: dataError.message }, { status: 500 });
      }

      const rows = Array.isArray(tableRows) ? tableRows.map((row: any) => row.result || row) : [];
      const totalCount = Array.isArray(countData) && countData.length > 0 
        ? parseInt((countData[0].result || countData[0]).total)
        : 0;

      const tableData: CloudTableData = {
        columns: rows.length > 0 ? Object.keys(rows[0]) : [],
        rows,
        totalCount,
      };

      return json<ApiResponse<CloudTableData>>({ success: true, data: tableData });
    }

    // List tables using raw SQL query
    const listTablesSQL = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = '${schema}'
        AND table_name NOT IN ('app_logs', 'migrations')
      ORDER BY table_name
    `;

    const { data: tablesData, error } = await client.rpc('query_sql', { sql: listTablesSQL });

    if (error) {
      console.error('[DATABASE-API] Error listing tables:', error);
      return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
    }

    console.log('[DATABASE-API] Tables query result:', tablesData);
    const tableNames = Array.isArray(tablesData) 
      ? tablesData.map((row: any) => row.result?.table_name || row.table_name).filter(Boolean)
      : [];
    console.log('[DATABASE-API] Extracted table names:', tableNames);

    // Get column info for each table
    const tables: CloudTable[] = await Promise.all(
      tableNames.map(async (tableName: string) => {
        const columnsSQL = `
          SELECT column_name, data_type, is_nullable, column_default
          FROM information_schema.columns
          WHERE table_schema = '${schema}'
            AND table_name = '${tableName}'
          ORDER BY ordinal_position
        `;

        const { data: columnsData } = await client.rpc('query_sql', { sql: columnsSQL });
        const columns = Array.isArray(columnsData) 
          ? columnsData.map((row: any) => row.result || row)
          : [];

        return {
          schema,
          name: tableName,
          columns: columns.map((c: any) => ({
            name: c.column_name,
            type: c.data_type,
            nullable: c.is_nullable === 'YES',
            default: c.column_default,
          })),
        };
      })
    );

    return json<ApiResponse<CloudTable[]>>({ success: true, data: tables });
  } catch (error) {
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/cloud/database - Create table or execute SQL
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase, getProjectSchema, getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  const {
    validateSQL,
    wrapWithSchema,
    validateTableName,
    validateColumnDefinition,
    buildCreateTableSQL,
  } = await import('~/lib/.server/supabase/sql-guard');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  /**
   * Verify user owns the project (using cookies)
   */
  async function verifyProjectOwnership(projectId: string, request: Request): Promise<{ authorized: boolean; userId?: string; error?: string }> {
    try {
      // Create Supabase client that reads from cookies
      const headers = new Headers();
      const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
      
      // Get user from session (cookies)
      const { data: { user }, error: authError } = await supabase.auth.getUser();

      if (authError || !user) {
        return { authorized: false, error: 'Not authenticated' };
      }

      // Check if user owns the project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('user_id')
        .eq('id', projectId)
        .single();

      if (projectError || !project) {
        return { authorized: false, error: 'Project not found' };
      }

      if (project.user_id !== user.id) {
        return { authorized: false, error: 'Unauthorized: You do not own this project' };
      }

      return { authorized: true, userId: user.id };
    } catch (error) {
      console.error('[AUTH] Error verifying project ownership:', error);
      return { authorized: false, error: 'Authorization check failed' };
    }
  }
  
  try {
    const body = await request.json();
    const { projectId, action: actionType } = body;

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    // 🔒 VERIFY USER OWNS THIS PROJECT
    const authCheck = await verifyProjectOwnership(projectId, request);
    if (!authCheck.authorized) {
      console.warn('[DATABASE-API] Unauthorized action attempt on project:', projectId);
      return json<ApiResponse>({ success: false, error: authCheck.error || 'Unauthorized' }, { status: 401 });
    }

    console.log('[DATABASE-API] ✅ User authorized for project action:', projectId);

    const { client, mode } = await getProjectSupabase(projectId, context.cloudflare.env as Env);
    const logger = new ProjectLogger(client, projectId);

    if (actionType === 'create_table') {
      // Create table
      const { tableName, columns } = body;

      // Validate table name
      const tableValidation = validateTableName(tableName);
      if (!tableValidation.valid) {
        return json<ApiResponse>({ success: false, error: tableValidation.error }, { status: 400 });
      }

      // Validate columns
      for (const col of columns) {
        const colValidation = validateColumnDefinition(col);
        if (!colValidation.valid) {
          return json<ApiResponse>({ success: false, error: colValidation.error }, { status: 400 });
        }
      }

      // Build SQL
      const sql = buildCreateTableSQL(tableName, columns);

      // Wrap with schema if default mode
      const finalSQL = mode === 'default' ? wrapWithSchema(sql, projectId) : sql;

      // Execute
      const { error } = await client.rpc('execute_sql', { sql: finalSQL });

      if (error) {
        await logger.logError('create_table', new Error(error.message), { tableName });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logTableCreation(tableName, columns);

      return json<ApiResponse>({
        success: true,
        message: `Table '${tableName}' created successfully`,
      });
    }

    if (actionType === 'execute_sql') {
      // Execute SQL query
      const { sql } = body;

      if (!sql) {
        return json<ApiResponse>({ success: false, error: 'SQL query is required' }, { status: 400 });
      }

      // Validate SQL
      const validation = validateSQL(sql);
      if (!validation.valid) {
        return json<ApiResponse>({ success: false, error: validation.error }, { status: 400 });
      }

      // Determine if this is a SELECT query (returns results) or a command (no results)
      const isSelectQuery = /^\s*SELECT/i.test(sql.trim());
      
      // For SELECT queries, we need to fully qualify table names instead of using SET search_path
      let finalSQL;
      if (isSelectQuery && mode === 'default') {
        // Replace table references with schema-qualified names
        const schema = getProjectSchema(projectId);
        // Quote the schema name to handle hyphens
        const quotedSchema = `"${schema}"`;
        // Simple regex to add schema prefix to FROM and JOIN clauses
        finalSQL = sql.replace(/FROM\s+(\w+)/gi, `FROM ${quotedSchema}.$1`)
                      .replace(/JOIN\s+(\w+)/gi, `JOIN ${quotedSchema}.$1`);
      } else {
        // For non-SELECT queries, use the normal schema wrapping
        finalSQL = mode === 'default' ? wrapWithSchema(sql, projectId) : sql;
      }

      // Remove trailing semicolon for query_sql (it doesn't like it)
      if (isSelectQuery) {
        finalSQL = finalSQL.trim().replace(/;+$/, '');
      }

      const startTime = Date.now();
      const rpcFunction = isSelectQuery ? 'query_sql' : 'execute_sql';

      console.log('[SQL-EXECUTE] Original SQL:', sql);
      console.log('[SQL-EXECUTE] Final SQL:', finalSQL);
      console.log('[SQL-EXECUTE] Is SELECT query:', isSelectQuery);
      console.log('[SQL-EXECUTE] Using RPC function:', rpcFunction);

      // Execute
      const { data: rawData, error } = await client.rpc(rpcFunction, { sql: finalSQL });

      console.log('[SQL-EXECUTE] Raw data:', rawData);
      console.log('[SQL-EXECUTE] Error:', error);

      const executionTime = Date.now() - startTime;

      if (error) {
        console.error('[SQL-EXECUTE] Execution error:', error);
        await logger.logError('execute_sql', new Error(error.message), { sql });
        return json<ApiResponse<SQLQueryResult>>(
          {
            success: false,
            data: {
              success: false,
              error: error.message,
              executionTime,
            },
          },
          { status: 500 }
        );
      }

      // Parse results based on query type
      let data;
      if (isSelectQuery && Array.isArray(rawData)) {
        // Extract results from query_sql format
        data = rawData.map((row: any) => row.result || row);
      } else {
        data = rawData || [];
      }

      console.log('[SQL-EXECUTE] Parsed data:', data);

      await logger.logSQL(sql, data, executionTime);

      return json<ApiResponse<SQLQueryResult>>({
        success: true,
        data: {
          success: true,
          data: data,
          rowCount: Array.isArray(data) ? data.length : 0,
          executionTime,
        },
      });
    }

    return json<ApiResponse>({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
