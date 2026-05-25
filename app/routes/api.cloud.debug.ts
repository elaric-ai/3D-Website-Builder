/**
 * Debug endpoint for conversation state and database schema
 */

import { type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  
  const url = new URL(request.url);
  const action = url.searchParams.get('action');

  if (action === 'schema') {
    // Check database schema
    try {
      const platform = getPlatformSupabase(context.cloudflare.env as Env);
      
      // Method 1: Direct table introspection
      const { data: directData, error: directError } = await platform
        .from('projects')
        .select('*')
        .limit(0); // Get structure without data
      
      // Method 2: RPC query (original method)
      const { data: rpcData, error: rpcError } = await platform.rpc('query_sql', {
        sql: `
          SELECT column_name, data_type, is_nullable, column_default
          FROM information_schema.columns 
          WHERE table_name = 'projects' 
            AND table_schema = 'public'
          ORDER BY ordinal_position
        `
      });

      return Response.json({
        success: true,
        directMethod: {
          error: directError?.message || null,
          hasCloudProjectId: directData ? 'cloud_project_id' in (directData[0] || {}) : false,
        },
        rpcMethod: {
          error: rpcError?.message || null,
          columns: rpcData?.map((row: any) => row.result || row) || [],
        },
      });
    } catch (error) {
      return Response.json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  if (action === 'env-check') {
    // Check which database we're connecting to
    try {
      const platform = getPlatformSupabase(context.cloudflare.env as Env);
      
      // Get database info
      const { data, error } = await platform.rpc('query_sql', {
        sql: `SELECT current_database(), current_user, inet_server_addr(), inet_server_port()`
      });

      return Response.json({
        success: true,
        environment: {
          SUPABASE_URL: context.cloudflare.env.SUPABASE_URL,
        },
        database: data?.[0]?.result || data?.[0] || null,
        error: error?.message || null,
      });
    } catch (error) {
      return Response.json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  if (action === 'projects') {
    // List all projects with cloud_project_id
    try {
      const platform = getPlatformSupabase(context.cloudflare.env as Env);
      
      const { data: projects, error } = await platform
        .from('projects')
        .select('id, name, cloud_project_id, created_at')
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        return Response.json({
          success: false,
          error: error.message,
        });
      }

      return Response.json({
        success: true,
        projects: projects || [],
      });
    } catch (error) {
      return Response.json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  if (action === 'test-mapping') {
    // Test the mapping functionality
    const boltProjectId = url.searchParams.get('boltProjectId');
    const cloudProjectId = url.searchParams.get('cloudProjectId');
    
    if (!boltProjectId || !cloudProjectId) {
      return Response.json({
        success: false,
        error: 'boltProjectId and cloudProjectId parameters required',
      });
    }

    try {
      const platform = getPlatformSupabase(context.cloudflare.env as Env);
      
      // Try to update the mapping
      const { error: updateError } = await platform
        .from('projects')
        .update({ cloud_project_id: cloudProjectId })
        .eq('id', boltProjectId);

      if (updateError) {
        return Response.json({
          success: false,
          error: `Update failed: ${updateError.message}`,
        });
      }

      // Verify the mapping
      const { data: verifyData, error: verifyError } = await platform
        .from('projects')
        .select('id, name, cloud_project_id')
        .eq('id', boltProjectId)
        .single();

      if (verifyError) {
        return Response.json({
          success: false,
          error: `Verify failed: ${verifyError.message}`,
        });
      }

      return Response.json({
        success: true,
        message: 'Mapping test successful',
        project: verifyData,
      });
    } catch (error) {
      return Response.json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  // Access global conversation state store
  const conversationStateStore = (global as any).conversationStateStore as Map<string, any>;

  if (!conversationStateStore) {
    return Response.json({
      success: false,
      error: 'Conversation state store not initialized',
    });
  }

  switch (action) {
    case 'list':
      // List all conversation states
      const states = Array.from(conversationStateStore.entries()).map(([key, state]) => ({
        key,
        lastProjectId: state.lastProjectId,
        lastToolCall: state.lastToolCall,
        timestamp: new Date(state.timestamp).toISOString(),
        age: Math.round((Date.now() - state.timestamp) / 1000) + 's',
      }));

      return Response.json({
        success: true,
        count: states.length,
        states,
      });

    case 'get':
      // Get specific conversation state
      const sessionId = url.searchParams.get('sessionId');
      if (!sessionId) {
        return Response.json({
          success: false,
          error: 'sessionId parameter required',
        });
      }

      const state = conversationStateStore.get(sessionId);
      if (!state) {
        return Response.json({
          success: false,
          error: 'Conversation state not found',
        });
      }

      return Response.json({
        success: true,
        state: {
          ...state,
          timestamp: new Date(state.timestamp).toISOString(),
        },
      });

    case 'clear':
      // Clear all conversation states
      conversationStateStore.clear();
      return Response.json({
        success: true,
        message: 'All conversation states cleared',
      });

    default:
      return Response.json({
        success: false,
        error: 'Invalid action. Use: list, get, clear, schema, projects, or test-mapping',
      });
  }
}
