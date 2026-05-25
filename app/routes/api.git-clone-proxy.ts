/**
 * Git Clone Proxy API - Server-side download
 * Downloads GitHub repository ZIP files server-side to bypass CORS
 */

import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

interface CloneProxyRequest {
  owner: string;
  repo: string;
  branch: string;
}

export async function loader({ request }: LoaderFunctionArgs) {
  console.log('[GIT-CLONE-PROXY-LOADER] GET request received');
  return json({ message: 'Git clone proxy endpoint. Use POST method.' });
}

export async function action({ request }: ActionFunctionArgs) {
  console.log('[GIT-CLONE-PROXY] ========== REQUEST START ==========');
  console.log('[GIT-CLONE-PROXY] Method:', request.method);
  console.log('[GIT-CLONE-PROXY] URL:', request.url);
  
  if (request.method !== 'POST') {
    console.log('[GIT-CLONE-PROXY] ❌ Method not allowed');
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    console.log('[GIT-CLONE-PROXY] 📖 Parsing request body...');
    let body: CloneProxyRequest;
    
    try {
      body = (await request.json()) as CloneProxyRequest;
      console.log('[GIT-CLONE-PROXY] ✅ Body parsed:', JSON.stringify(body));
    } catch (parseError) {
      console.error('[GIT-CLONE-PROXY] ❌ Failed to parse body:', parseError);
      throw parseError;
    }
    
    const { owner, repo, branch } = body;

    if (!owner || !repo || !branch) {
      console.error('[GIT-CLONE-PROXY] ❌ Missing parameters:', { owner, repo, branch });
      return json(
        { error: 'Missing required parameters: owner, repo, branch' },
        { status: 400 }
      );
    }

    // Validate inputs to prevent abuse
    if (!/^[a-zA-Z0-9_-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo) || !/^[a-zA-Z0-9_.-]+$/.test(branch)) {
      console.error('[GIT-CLONE-PROXY] ❌ Invalid parameters:', { owner, repo, branch });
      return json(
        { error: 'Invalid owner, repo, or branch name' },
        { status: 400 }
      );
    }

    const zipUrl = `https://github.com/${owner}/${repo}/archive/refs/heads/${branch}.zip`;
    console.log('[GIT-CLONE-PROXY] 🔗 ZIP URL:', zipUrl);

    console.log('[GIT-CLONE-PROXY] 📡 Starting fetch to GitHub with retries...');
    let response: Response | null = null;
    let lastError: Error | null = null;
    
    // Retry logic for network issues
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`[GIT-CLONE-PROXY] Attempt ${attempt}/3...`);
        response = await fetch(zipUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Bolt.new)',
          },
          signal: AbortSignal.timeout(30000), // 30 second timeout
        });
        console.log('[GIT-CLONE-PROXY] ✅ Fetch completed');
        break;
      } catch (fetchError) {
        lastError = fetchError as Error;
        console.error(`[GIT-CLONE-PROXY] ❌ Attempt ${attempt} failed:`, fetchError);
        
        if (attempt < 3) {
          const delay = Math.pow(2, attempt - 1) * 1000; // Exponential backoff: 1s, 2s, 4s
          console.log(`[GIT-CLONE-PROXY] Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    if (!response) {
      console.error('[GIT-CLONE-PROXY] ❌ All fetch attempts failed');
      throw lastError || new Error('Failed to fetch from GitHub after 3 attempts');
    }

    console.log('[GIT-CLONE-PROXY] Status:', response.status);
    console.log('[GIT-CLONE-PROXY] OK?', response.ok);
    console.log('[GIT-CLONE-PROXY] Headers:', {
      contentType: response.headers.get('content-type'),
      contentLength: response.headers.get('content-length'),
    });

    if (!response.ok) {
      console.error('[GIT-CLONE-PROXY] ❌ GitHub returned error:', response.status, response.statusText);
      const errorText = await response.text();
      console.error('[GIT-CLONE-PROXY] Error body:', errorText.substring(0, 200));
      return json(
        { error: `Failed to download from GitHub: ${response.statusText}` },
        { status: response.status }
      );
    }

    console.log('[GIT-CLONE-PROXY] 📦 Converting to blob...');
    const blob = await response.blob();
    console.log('[GIT-CLONE-PROXY] ✅ Blob size:', blob.size);
    
    console.log('[GIT-CLONE-PROXY] 🔄 Converting to ArrayBuffer...');
    const buffer = await blob.arrayBuffer();
    console.log('[GIT-CLONE-PROXY] ✅ Buffer size:', buffer.byteLength);

    console.log('[GIT-CLONE-PROXY] 📤 Returning ZIP response...');
    const zipResponse = new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': buffer.byteLength.toString(),
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600',
      },
    });
    
    console.log('[GIT-CLONE-PROXY] ✅ Response created, returning...');
    return zipResponse;
  } catch (error) {
    console.error('[GIT-CLONE-PROXY] ========== ERROR ==========');
    console.error('[GIT-CLONE-PROXY] Error type:', error?.constructor?.name);
    console.error('[GIT-CLONE-PROXY] Error:', error);
    
    const message = error instanceof Error ? error.message : String(error);
    console.error('[GIT-CLONE-PROXY] Message:', message);
    
    if (error instanceof Error) {
      console.error('[GIT-CLONE-PROXY] Stack:', error.stack);
    }
    
    console.log('[GIT-CLONE-PROXY] ========== ERROR END ==========');
    
    return json(
      {
        error: 'Failed to proxy download',
        message,
      },
      { status: 500 }
    );
  }
}
