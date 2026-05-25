import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

/**
 * Image Proxy - Fetches images from external sources and serves them with proper CORS headers
 * This allows WebContainer iframe to load images from Cloudinary, ImgBB, etc.
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  try {
    const url = new URL(request.url);
    const imageUrl = url.searchParams.get('url');

    if (!imageUrl) {
      return json({ error: 'Missing url parameter' }, { status: 400 });
    }

    // Validate URL to prevent abuse
    try {
      new URL(imageUrl);
    } catch {
      return json({ error: 'Invalid URL' }, { status: 400 });
    }

    console.log('[PROXY-IMAGE] Fetching image from:', imageUrl);

    // Fetch the image from external source
    const response = await fetch(imageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (!response.ok) {
      console.error('[PROXY-IMAGE] Failed to fetch image:', response.status);
      return json({ error: 'Failed to fetch image' }, { status: response.status });
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const buffer = await response.arrayBuffer();

    console.log('[PROXY-IMAGE] Successfully proxied image, size:', buffer.byteLength);

    // Return with CORS and COEP headers to allow iframe embedding
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.byteLength.toString(),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Credentials': 'true',
        'Cross-Origin-Embedder-Policy': 'credentialless',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
      },
    });
  } catch (error) {
    console.error('[PROXY-IMAGE] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
