import { RemixBrowser } from '@remix-run/react';
import { startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';

console.log('[AUTH-INIT] Entry client loading...');
console.log('[AUTH-INIT] Current URL:', window.location.href);
console.log('[AUTH-INIT] Hash:', window.location.hash);

// Check for auth hash IMMEDIATELY
const hash = window.location.hash;
if (hash && hash.includes('access_token')) {
  console.log('[AUTH] ✅ Auth hash detected!');
  
  try {
    // Parse hash parameters
    const params = new URLSearchParams(hash.substring(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const expiresAt = params.get('expires_at');
    const expiresIn = params.get('expires_in') || '3600';
    const type = params.get('type');

    console.log('[AUTH] Type:', type);
    console.log('[AUTH] Access token length:', accessToken?.length);
    console.log('[AUTH] Refresh token:', refreshToken);

    if (accessToken && refreshToken) {
      // Calculate expires_at if not provided
      const expiresAtTimestamp = expiresAt 
        ? parseInt(expiresAt) 
        : Math.floor(Date.now() / 1000) + parseInt(expiresIn);

      // Create session object in Supabase's expected format
      const session = {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_at: expiresAtTimestamp,
        expires_in: parseInt(expiresIn),
        token_type: 'bearer',
        user: null,
      };

      // Store in localStorage with Supabase's key format
      // Extract project ref from SUPABASE_URL (e.g., https://abc123.supabase.co -> abc123)
      const supabaseUrl = window.ENV?.PLATFORM_SUPABASE_URL || window.ENV?.SUPABASE_URL || '';
      const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] || 'yecsascffcaqbwcdqdwo';
      const storageKey = `sb-${projectRef}-auth-token`;
      localStorage.setItem(storageKey, JSON.stringify(session));
      console.log('[AUTH] ✅ Session stored in localStorage with key:', storageKey);

      // Set cookies for server-side auth
      const maxAge = parseInt(expiresIn);
      document.cookie = `sb-access-token=${accessToken}; path=/; max-age=${maxAge}; SameSite=Lax`;
      document.cookie = `sb-refresh-token=${refreshToken}; path=/; max-age=31536000; SameSite=Lax`;
      console.log('[AUTH] ✅ Cookies set');

      // Clean the URL (remove hash)
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
      console.log('[AUTH] ✅ URL cleaned');

      // Reload to apply session
      console.log('[AUTH] 🔄 Reloading page...');
      setTimeout(() => {
        window.location.reload();
      }, 100);
      
      // Don't hydrate, we're reloading
      throw new Error('AUTH_RELOAD');
    } else {
      console.error('[AUTH] ❌ Missing tokens');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTH_RELOAD') {
      // Expected, we're reloading
      throw error;
    }
    console.error('[AUTH] ❌ Error processing auth:', error);
  }
}

// Normal hydration
console.log('[AUTH] Proceeding with normal hydration');
startTransition(() => {
  hydrateRoot(document.getElementById('root')!, <RemixBrowser />);
});
