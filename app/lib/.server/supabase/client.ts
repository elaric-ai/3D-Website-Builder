import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CloudCredentials } from '~/types/cloud';

/**
 * Create a Supabase client with given credentials
 */
export function createSupabaseClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    db: {
      schema: 'public',
    },
  });
}

/**
 * Get the platform Supabase client (default mode)
 */
export function getPlatformSupabase(env: Env): SupabaseClient {
  // Use PLATFORM_SUPABASE_URL first, fallback to SUPABASE_URL for backward compatibility
  const platformUrl = env.PLATFORM_SUPABASE_URL || env.SUPABASE_URL;
  const platformKey = env.PLATFORM_SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  
  if (!platformUrl || !platformKey) {
    throw new Error('Platform Supabase credentials not configured');
  }

  return createSupabaseClient(platformUrl, platformKey);
}

/**
 * Get Supabase client for a specific project
 * Handles both default (platform) and external modes
 */
export async function getProjectSupabase(
  projectId: string,
  env: Env
): Promise<{ client: SupabaseClient; mode: 'default' | 'external' }> {
  const platform = getPlatformSupabase(env);

  // Check if project uses external Supabase
  const { data: credentials, error } = await platform
    .from('cloud_credentials')
    .select('supabase_url, encrypted_service_role_key')
    .eq('project_id', projectId)
    .single();

  if (error && error.code !== 'PGRST116') {
    // PGRST116 = not found, which is ok (means default mode)
    throw new Error(`Failed to fetch project credentials: ${error.message}`);
  }

  if (credentials) {
    // External mode - decrypt and use external Supabase
    const { decryptKey } = await import('../crypto');
    const decryptedKey = await decryptKey(credentials.encrypted_service_role_key, env.ENCRYPTION_SECRET);

    return {
      client: createSupabaseClient(credentials.supabase_url, decryptedKey),
      mode: 'external',
    };
  }

  // Default mode - use platform Supabase with schema isolation
  return {
    client: platform,
    mode: 'default',
  };
}

/**
 * Get the schema name for a project
 */
export function getProjectSchema(projectId: string): string {
  return `project_${projectId.replace(/-/g, '_')}`;
}

/**
 * Set search path to project schema
 */
export async function setProjectSchema(client: SupabaseClient, projectId: string): Promise<void> {
  const schema = getProjectSchema(projectId);
  await client.rpc('execute_sql', {
    sql: `SET search_path TO ${schema}, public;`,
  });
}

/**
 * Create project schema and base tables
 */
export async function createProjectSchema(projectId: string, env: Env): Promise<void> {
  const platform = getPlatformSupabase(env);

  const { error } = await platform.rpc('create_project_schema', {
    project_uuid: projectId,
  });

  if (error) {
    throw new Error(`Failed to create project schema: ${error.message}`);
  }
}

/**
 * Delete project schema and all data
 */
export async function deleteProjectSchema(projectId: string, env: Env): Promise<void> {
  const platform = getPlatformSupabase(env);

  const { error } = await platform.rpc('delete_project_schema', {
    project_uuid: projectId,
  });

  if (error) {
    throw new Error(`Failed to delete project schema: ${error.message}`);
  }
}
