/**
 * Authentication helpers for server-side route protection
 * Uses PLATFORM DATABASE for Bolt user authentication
 */

import { redirect } from '@remix-run/cloudflare';
import { createPlatformSupabaseClient } from './supabase.server';
import type { User } from '@supabase/supabase-js';

export interface AuthUser extends User {
  subscription_tier?: 'free' | 'pro' | 'enterprise' | 'enterprise_plus';
  subscription_status?: 'active' | 'cancelled' | 'past_due' | 'paused';
}

/**
 * Require authentication for a route
 * Redirects to sign-in if not authenticated
 */
export async function requireAuth(request: Request, env?: any): Promise<{ user: AuthUser; headers: Headers }> {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  // Use getUser() instead of getSession() for security
  const { data: { user }, error } = await supabase.auth.getUser();
  
  if (error || !user) {
    const url = new URL(request.url);
    const returnTo = url.pathname !== '/' ? `?returnTo=${encodeURIComponent(url.pathname)}` : '';
    throw redirect(`/auth/sign-in${returnTo}`, { headers });
  }
  
  // Get user profile data from PLATFORM database
  const { data: profile } = await supabase
    .from('users')
    .select('subscription_tier, subscription_status')
    .eq('id', user.id)
    .single();
  
  const authUser: AuthUser = {
    ...user,
    subscription_tier: profile?.subscription_tier || 'free',
    subscription_status: profile?.subscription_status || 'active',
  };
  
  return { user: authUser, headers };
}

/**
 * Get current user if authenticated, null otherwise
 * Does not redirect
 */
export async function getCurrentUser(request: Request, env?: any): Promise<{ user: AuthUser | null; headers: Headers }> {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  // Use getUser() instead of getSession() for security
  const { data: { user }, error } = await supabase.auth.getUser();
  
  if (error || !user) {
    return { user: null, headers };
  }
  
  // Get user profile data from PLATFORM database
  const { data: profile } = await supabase
    .from('users')
    .select('subscription_tier, subscription_status')
    .eq('id', user.id)
    .single();
  
  const authUser: AuthUser = {
    ...user,
    subscription_tier: profile?.subscription_tier || 'free',
    subscription_status: profile?.subscription_status || 'active',
  };
  
  return { user: authUser, headers };
}

/**
 * Require guest (not authenticated) for a route
 * Redirects to home if authenticated
 */
export async function requireGuest(request: Request, env?: any): Promise<Headers> {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  const { data: { user } } = await supabase.auth.getUser();
  
  if (user) {
    throw redirect('/', { headers });
  }
  
  return headers;
}

/**
 * Get user usage limits from PLATFORM database
 */
export async function getUserLimits(userId: string, request: Request, env?: any) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  const { data, error } = await supabase.rpc('get_user_limits', {
    p_user_id: userId,
  });
  
  if (error) {
    console.error('Error fetching user limits:', error);
    return null;
  }
  
  return data;
}

/**
 * Check if user can create a project
 */
export async function canCreateProject(userId: string, request: Request, env?: any): Promise<boolean> {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  const { data, error } = await supabase.rpc('can_create_project', {
    p_user_id: userId,
  });
  
  if (error) {
    console.error('Error checking project limit:', error);
    return false;
  }
  
  return data === true;
}

/**
 * Increment usage counter in PLATFORM database
 */
export async function incrementUsage(
  userId: string,
  usageType: 'project_created' | 'screen_created' | 'figma_export',
  request: Request,
  env?: any
): Promise<void> {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, env);
  
  await supabase.rpc('increment_usage', {
    p_user_id: userId,
    p_usage_type: usageType,
  });
}
