/**
 * OAuth Callback Route
 * Handles OAuth provider callbacks (Google, GitHub, etc.)
 */

import { redirect, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  const errorDescription = url.searchParams.get('error_description');
  
  const headers = new Headers();
  
  // Handle OAuth errors
  if (error) {
    console.error('OAuth error:', error, errorDescription);
    return redirect(`/auth/sign-in?error=${encodeURIComponent(errorDescription || error)}`, { headers });
  }
  
  // Exchange code for session
  if (code) {
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    
    if (exchangeError) {
      console.error('Code exchange error:', exchangeError);
      return redirect(`/auth/sign-in?error=${encodeURIComponent(exchangeError.message)}`, { headers });
    }
    
    if (data.session) {
      // Extract picture URL from user metadata (Google OAuth provides this)
      // Google can provide picture in different fields depending on Supabase config
      let pictureUrl = data.user.user_metadata?.picture || 
                        data.user.user_metadata?.avatar_url ||
                        data.user.user_metadata?.image ||
                        (data.user.user_metadata as any)?.picture_url;
      
      console.log('=== OAuth Callback Debug ===');
      console.log('Full user object:', JSON.stringify(data.user, null, 2));
      console.log('User metadata:', data.user.user_metadata);
      console.log('User identities:', data.user.identities);
      
      // Also check identities for picture URL
      if (!pictureUrl && data.user.identities && data.user.identities.length > 0) {
        const googleIdentity = data.user.identities.find(id => id.provider === 'google');
        if (googleIdentity) {
          console.log('Google identity:', googleIdentity);
          pictureUrl = (googleIdentity.identity_data as any)?.picture;
        }
      }
      
      console.log('Extracted picture URL:', pictureUrl);
      
      // First, update auth metadata to ensure avatar_url is stored for the trigger
      if (pictureUrl) {
        const { error: authError } = await supabase.auth.updateUser({
          data: {
            picture: pictureUrl,
            avatar_url: pictureUrl,
          }
        });
        if (authError) {
          console.error('Error updating auth metadata:', authError);
        } else {
          console.log('Successfully updated auth metadata with avatar_url');
        }
      }
      
      // Update user profile with picture URL and last login
      const updateData: any = { last_login_at: new Date().toISOString() };
      if (pictureUrl) {
        updateData.avatar_url = pictureUrl;
        console.log('Updating user with avatar_url:', pictureUrl);
      }
      
      const { error: updateError } = await supabase
        .from('users')
        .update(updateData)
        .eq('id', data.user.id);
      
      if (updateError) {
        console.error('Error updating user profile:', updateError);
      } else {
        console.log('Successfully updated user profile');
      }
      
      // Redirect to home page
      return redirect('/', { headers });
    }
  }
  
  // No code or error, redirect to sign-in
  return redirect('/auth/sign-in', { headers });
}
