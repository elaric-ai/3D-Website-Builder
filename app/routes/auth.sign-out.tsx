/**
 * Sign Out Route
 * Handles user logout
 */

import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request }: LoaderFunctionArgs) {
  return redirect('/auth/sign-in');
}

export async function action({ request, context }: ActionFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  await supabase.auth.signOut();
  
  return redirect('/auth/sign-in', { headers });
}
