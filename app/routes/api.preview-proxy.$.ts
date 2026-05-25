import type { LoaderFunctionArgs } from '@remix-run/cloudflare';

/**
 * Preview Proxy API
 * Proxies WebContainer preview URLs through the server to bypass CORS/COEP restrictions
 * This allows heavy apps to run without WebContainer limitations
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const targetUrl = url.searchParams.get('url');
  const splat = params['*'] || '';

  console.log('[Preview Proxy] Request URL:', request.url);
  console.log('[Preview Proxy] Target URL:', targetUrl);
  console.log('[Preview Proxy] Splat:', splat);

  if (!targetUrl) {
    return new Response('Missing target URL parameter', { 
      status: 400,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  try {
    // Construct the full URL to fetch
    const fullUrl = splat ? `${targetUrl}/${splat}` : targetUrl;
    
    console.log('[Preview Proxy] Fetching:', fullUrl);

    // Fetch from WebContainer URL
    const response = await fetch(fullUrl, {
      headers: {
        // Forward some headers from the original request
        'User-Agent': request.headers.get('User-Agent') || 'Mozilla/5.0',
        'Accept': request.headers.get('Accept') || '*/*',
        'Accept-Language': request.headers.get('Accept-Language') || 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      console.error('[Preview Proxy] Fetch failed:', response.status, response.statusText);
      return new Response(`Failed to fetch: ${response.statusText}`, { 
        status: response.status 
      });
    }

    // Get the content
    const content = await response.arrayBuffer();
    const contentType = response.headers.get('Content-Type') || 'text/html';

    // Create response with relaxed headers (no CORS/COEP restrictions)
    const headers = new Headers({
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': '*',
      'Cross-Origin-Embedder-Policy': 'unsafe-none',
      'Cross-Origin-Opener-Policy': 'unsafe-none',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });

    // If it's HTML, inject base tag to handle relative URLs
    if (contentType.includes('text/html')) {
      let html = new TextDecoder().decode(content);
      
      // Inject base tag to handle relative URLs
      const baseTag = `<base href="${targetUrl}/">`;
      if (html.includes('<head>')) {
        html = html.replace('<head>', `<head>${baseTag}`);
      } else if (html.includes('<html>')) {
        html = html.replace('<html>', `<html><head>${baseTag}</head>`);
      }

      // Inject script to handle navigation and resource loading
      const proxyScript = `
        <script>
          (function() {
            const PROXY_BASE = '/api/preview-proxy?url=${encodeURIComponent(targetUrl)}/';
            const TARGET_BASE = '${targetUrl}';
            
            console.log('[Preview Proxy Client] Initialized with base:', TARGET_BASE);
            
            // Intercept fetch requests
            const originalFetch = window.fetch;
            window.fetch = function(url, options) {
              let fetchUrl = url;
              if (typeof url === 'string') {
                if (url.startsWith('/')) {
                  fetchUrl = PROXY_BASE + url.substring(1);
                  console.log('[Preview Proxy Client] Proxying fetch:', url, '->', fetchUrl);
                } else if (url.startsWith(TARGET_BASE)) {
                  const path = url.replace(TARGET_BASE + '/', '');
                  fetchUrl = PROXY_BASE + path;
                  console.log('[Preview Proxy Client] Proxying fetch:', url, '->', fetchUrl);
                }
              }
              return originalFetch(fetchUrl, options);
            };

            console.log('[Preview Proxy Client] Fetch interceptor installed');
          })();
        </script>
      `;
      
      if (html.includes('</body>')) {
        html = html.replace('</body>', `${proxyScript}</body>`);
      } else {
        html += proxyScript;
      }

      return new Response(html, { headers });
    }

    // For non-HTML content, return as-is
    return new Response(content, { headers });

  } catch (error) {
    console.error('[Preview Proxy] Error:', error);
    return new Response(
      `Proxy error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      { status: 500 }
    );
  }
}

// Handle OPTIONS requests for CORS
export async function action({ request }: LoaderFunctionArgs) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  return new Response('Method not allowed', { status: 405 });
}
