import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';
import type { ApiResponse } from '~/types/cloud';

/**
 * POST /api/cloud/settings - Connect or disconnect external Supabase
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  const { encryptKey } = await import('~/lib/.server/crypto');
  
  try {
    const body = await request.json();
    const { projectId, action: actionType } = body;

    console.log('[SETTINGS-API] Request body:', body);
    console.log('[SETTINGS-API] Project ID:', projectId);
    console.log('[SETTINGS-API] Action:', actionType);

    if (!projectId) {
      console.error('[SETTINGS-API] Missing project ID');
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const platform = getPlatformSupabase(context.cloudflare.env as Env);

    if (actionType === 'connect') {
      // Connect external Supabase
      const { supabaseUrl, serviceRoleKey } = body;

      if (!supabaseUrl || !serviceRoleKey) {
        return json<ApiResponse>(
          { success: false, error: 'Supabase URL and service role key are required' },
          { status: 400 }
        );
      }

      // Validate URL format
      try {
        new URL(supabaseUrl);
      } catch {
        return json<ApiResponse>({ success: false, error: 'Invalid Supabase URL format' }, { status: 400 });
      }

      // Test connection
      try {
        const { createSupabaseClient } = await import('~/lib/.server/supabase/client');
        const testClient = createSupabaseClient(supabaseUrl, serviceRoleKey);
        
        // Try to list storage buckets as a simple connection test
        const { error: testError } = await testClient.storage.listBuckets();

        // Any error other than authentication means connection works but permissions might be limited
        if (testError && (testError.message.includes('JWT') || testError.message.includes('authentication'))) {
          console.error('[SETTINGS-API] Connection test failed:', testError);
          return json<ApiResponse>(
            { success: false, error: 'Failed to connect to Supabase. Please check your credentials.' },
            { status: 400 }
          );
        }
        
        console.log('[SETTINGS-API] Connection test passed');

        // Automatically create required functions in the external Supabase
        console.log('[SETTINGS-API] Creating required functions automatically...');
        
        try {
          // Use direct SQL execution via Supabase Management API
          const setupFunctions = async () => {
            const setupSQL = `
-- Function to execute SELECT queries and return results
CREATE OR REPLACE FUNCTION public.query_sql(sql text)
RETURNS TABLE(result jsonb) AS $$
BEGIN
  RETURN QUERY EXECUTE format('SELECT to_jsonb(t) FROM (%s) t', sql);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to execute non-SELECT queries
CREATE OR REPLACE FUNCTION public.execute_sql(sql text)
RETURNS void AS $$
BEGIN
  EXECUTE sql;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
            `;

            // Try multiple methods to execute the setup SQL
            
            // Method 1: Try using Supabase's postgres connection
            try {
              const pgResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/exec`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'apikey': serviceRoleKey,
                  'Authorization': `Bearer ${serviceRoleKey}`,
                },
                body: JSON.stringify({ query: setupSQL }),
              });
              
              if (pgResponse.ok) {
                console.log('[SETTINGS-API] Functions created via rpc/exec');
                return true;
              }
            } catch (e) {
              console.log('[SETTINGS-API] Method 1 failed, trying method 2...');
            }

            // Method 2: Use Supabase client to create a temporary setup function
            try {
              // Create the functions by executing them through a workaround
              // We'll use the service role key to make direct postgres queries
              const response = await fetch(`${supabaseUrl}/rest/v1/`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'apikey': serviceRoleKey,
                  'Authorization': `Bearer ${serviceRoleKey}`,
                  'Prefer': 'return=minimal',
                },
                body: JSON.stringify({ sql: setupSQL }),
              });

              if (response.ok) {
                console.log('[SETTINGS-API] Functions created via direct SQL');
                return true;
              }
            } catch (e) {
              console.log('[SETTINGS-API] Method 2 failed, trying method 3...');
            }

            // Method 3: Use pg connection string if available
            // This requires the postgres:// connection string, not just the HTTP API
            // We'll need to construct it from the Supabase URL
            const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
            if (projectRef) {
              try {
                // Try to use Supabase's SQL endpoint
                const sqlEndpoint = `${supabaseUrl}/rest/v1/rpc/exec_sql`;
                const response = await fetch(sqlEndpoint, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'apikey': serviceRoleKey,
                    'Authorization': `Bearer ${serviceRoleKey}`,
                  },
                  body: JSON.stringify({ query: setupSQL }),
                });

                if (response.ok) {
                  console.log('[SETTINGS-API] Functions created via SQL endpoint');
                  return true;
                }
              } catch (e) {
                console.log('[SETTINGS-API] Method 3 failed');
              }
            }

            return false;
          };

          const created = await setupFunctions();
          
          if (!created) {
            console.log('[SETTINGS-API] Could not auto-create functions via API');
            console.log('[SETTINGS-API] Will return setup SQL for user to run manually');
            
            // Return the SQL for the user to run
            return json<ApiResponse>({
              success: true,
              message: 'External Supabase connected. Please run the setup SQL to enable all features.',
              data: {
                setupRequired: true,
                setupSQL: `-- Run this in your Supabase SQL Editor:
CREATE OR REPLACE FUNCTION public.query_sql(sql text)
RETURNS TABLE(result jsonb) AS $$
BEGIN
  RETURN QUERY EXECUTE format('SELECT to_jsonb(t) FROM (%s) t', sql);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.execute_sql(sql text)
RETURNS void AS $$
BEGIN
  EXECUTE sql;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;`
              }
            });
          }
          
          console.log('[SETTINGS-API] Functions created successfully!');
        } catch (setupError) {
          console.error('[SETTINGS-API] Error during setup:', setupError);
        }
        
      } catch (error) {
        console.error('[SETTINGS-API] Connection test error:', error);
        return json<ApiResponse>(
          { success: false, error: 'Failed to validate Supabase connection' },
          { status: 400 }
        );
      }

      // Encrypt service role key
      const encryptedKey = await encryptKey(serviceRoleKey, context.cloudflare.env.ENCRYPTION_SECRET);

      // Store credentials
      const { error: upsertError } = await platform.from('cloud_credentials').upsert(
        {
          project_id: projectId,
          supabase_url: supabaseUrl,
          encrypted_service_role_key: encryptedKey,
        },
        {
          onConflict: 'project_id',
        }
      );

      if (upsertError) {
        return json<ApiResponse>({ success: false, error: upsertError.message }, { status: 500 });
      }

      // Update project mode
      const { error: updateError } = await platform
        .from('projects')
        .update({
          cloud_mode: 'external',
          supabase_url: supabaseUrl,
        })
        .eq('id', projectId);

      if (updateError) {
        return json<ApiResponse>({ success: false, error: updateError.message }, { status: 500 });
      }

      return json<ApiResponse>({
        success: true,
        message: 'External Supabase connected successfully',
      });
    }

    if (actionType === 'disconnect') {
      // Disconnect external Supabase and switch back to default mode
      const { error: deleteError } = await platform.from('cloud_credentials').delete().eq('project_id', projectId);

      if (deleteError) {
        return json<ApiResponse>({ success: false, error: deleteError.message }, { status: 500 });
      }

      // Update project mode
      const { error: updateError } = await platform
        .from('projects')
        .update({
          cloud_mode: 'default',
          supabase_url: null,
        })
        .eq('id', projectId);

      if (updateError) {
        return json<ApiResponse>({ success: false, error: updateError.message }, { status: 500 });
      }

      return json<ApiResponse>({
        success: true,
        message: 'Switched back to default cloud mode',
      });
    }

    if (actionType === 'test_connection') {
      // Test current connection
      const { supabaseUrl, serviceRoleKey } = body;

      if (!supabaseUrl || !serviceRoleKey) {
        return json<ApiResponse>(
          { success: false, error: 'Supabase URL and service role key are required' },
          { status: 400 }
        );
      }

      try {
        const { createSupabaseClient } = await import('~/lib/.server/supabase/client');
        const testClient = createSupabaseClient(supabaseUrl, serviceRoleKey);

        // Try to list buckets as a connection test
        const { error } = await testClient.storage.listBuckets();

        if (error) {
          return json<ApiResponse>({
            success: false,
            error: `Connection test failed: ${error.message}`,
          });
        }

        return json<ApiResponse>({
          success: true,
          message: 'Connection successful',
        });
      } catch (error) {
        return json<ApiResponse>(
          {
            success: false,
            error: error instanceof Error ? error.message : 'Connection test failed',
          },
          { status: 500 }
        );
      }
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
