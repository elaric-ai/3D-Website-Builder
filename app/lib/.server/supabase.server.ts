/**
 * Supabase Server Client
 * Handles authentication and database operations
 * 
 * TWO SEPARATE DATABASES:
 * 1. Platform DB - Bolt users, projects metadata, chat history
 * 2. User Apps DB - User-generated app tables, auth, storage
 */

import { createServerClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr';
import type { Database } from '~/types/database';

/**
 * Platform Database Client (for Bolt authentication & platform data)
 * Used for: User auth, projects metadata, chat history, subscriptions
 */
export function createPlatformSupabaseClient(request: Request, headers: Headers, env?: any) {
  const cookies = parseCookieHeader(request.headers.get('Cookie') ?? '');

  // Support both Cloudflare Workers (env object) and Node.js (process.env)
  // Try PLATFORM_SUPABASE_* first, fallback to SUPABASE_* for compatibility
  const supabaseUrl = env?.PLATFORM_SUPABASE_URL || env?.SUPABASE_URL || 
                      process.env.PLATFORM_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = env?.PLATFORM_SUPABASE_ANON_KEY || env?.SUPABASE_ANON_KEY || 
                      process.env.PLATFORM_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('[SUPABASE] Missing environment variables');
    console.error('[SUPABASE] env.PLATFORM_SUPABASE_URL:', !!env?.PLATFORM_SUPABASE_URL);
    console.error('[SUPABASE] env.SUPABASE_URL:', !!env?.SUPABASE_URL);
    console.error('[SUPABASE] env.PLATFORM_SUPABASE_ANON_KEY:', !!env?.PLATFORM_SUPABASE_ANON_KEY);
    console.error('[SUPABASE] env.SUPABASE_ANON_KEY:', !!env?.SUPABASE_ANON_KEY);
    throw new Error('Missing Supabase environment variables (need PLATFORM_SUPABASE_URL/SUPABASE_URL and PLATFORM_SUPABASE_ANON_KEY/SUPABASE_ANON_KEY)');
  }

  return createServerClient<Database>(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return cookies;
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            headers.append('Set-Cookie', serializeCookieHeader(name, value, options))
          );
        },
      },
    }
  );
}

/**
 * Platform Database Admin Client (with service role)
 * Used for: Server-side operations that bypass RLS
 */
export function createPlatformAdminClient(env?: any) {
  // Support both Cloudflare Workers (env object) and Node.js (process.env)
  // Try PLATFORM_SUPABASE_* first, fallback to SUPABASE_* for compatibility
  const supabaseUrl = env?.PLATFORM_SUPABASE_URL || env?.SUPABASE_URL || 
                      process.env.PLATFORM_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = env?.PLATFORM_SUPABASE_SERVICE_ROLE_KEY || env?.SUPABASE_SERVICE_ROLE_KEY || 
                      process.env.PLATFORM_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('[SUPABASE] Missing environment variables');
    console.error('[SUPABASE] env.PLATFORM_SUPABASE_URL:', !!env?.PLATFORM_SUPABASE_URL);
    console.error('[SUPABASE] env.SUPABASE_URL:', !!env?.SUPABASE_URL);
    console.error('[SUPABASE] env.PLATFORM_SUPABASE_SERVICE_ROLE_KEY:', !!env?.PLATFORM_SUPABASE_SERVICE_ROLE_KEY);
    console.error('[SUPABASE] env.SUPABASE_SERVICE_ROLE_KEY:', !!env?.SUPABASE_SERVICE_ROLE_KEY);
    throw new Error('Missing Supabase environment variables (need PLATFORM_SUPABASE_URL/SUPABASE_URL and PLATFORM_SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SERVICE_ROLE_KEY)');
  }

  return createServerClient<Database>(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll: () => [],
        setAll: () => {},
      },
    }
  );
}

/**
 * User Apps Database Client (for generated app data)
 * Used for: Cloud tab operations, user-generated tables
 * 
 * @deprecated Use createUserAppsClient() instead for clarity
 */
export function createSupabaseServerClient(request: Request, headers: Headers, env?: any) {
  // For backward compatibility, this now points to Platform DB
  return createPlatformSupabaseClient(request, headers, env);
}

/**
 * @deprecated Use createPlatformAdminClient() instead for clarity
 */
export function createSupabaseAdminClient(env?: any) {
  // For backward compatibility, this now points to Platform DB
  return createPlatformAdminClient(env);
}
