/**
 * Google OAuth API Route
 * Initiates Google OAuth flow
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  const origin = new URL(request.url).origin;
  const redirectTo = `${origin}/auth/callback`;
  
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    },
  });
  
  if (error) {
    return json({ error: error.message }, { status: 400, headers });
  }
  
  return json({ url: data.url }, { headers });
}
