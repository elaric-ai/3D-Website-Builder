/**
 * API route to get current user data
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  
  const { user, headers } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ user: null }, { headers });
  }
  
  // Return user directly - avatar is already in user_metadata.picture
  return json({ user }, { headers });
}
