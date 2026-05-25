/**
 * Netlify Deploy API Client
 * Reliable alternative to Cloudflare Pages
 */

export interface NetlifyDeploymentOptions {
  apiToken: string;
  siteName: string;
  files: Array<{ path: string; content: string }>;
  environmentVariables?: Record<string, string>;
}

export interface NetlifyDeploymentResult {
  success: boolean;
  siteId?: string;
  deploymentId?: string;
  url?: string;
  error?: string;
}

/**
 * Deploy to Netlify
 */
export async function deployToNetlify(
  options: NetlifyDeploymentOptions
): Promise<NetlifyDeploymentResult> {
  const { apiToken, siteName, files, environmentVariables } = options;
  
  console.log('[NETLIFY] Starting deployment:', siteName);
  
  try {
    // Step 1: Create or get site
    console.log('[NETLIFY] Creating/getting site...');
    const site = await createOrGetSite(apiToken, siteName);
    console.log('[NETLIFY] Site ready:', site.name, site.url);
    
    // Step 2: Prepare files with SHA-1 hashes
    const fileHashes: Record<string, string> = {};
    const fileContents: Record<string, string> = {};
    
    for (const file of files) {
      const hash = await calculateSHA1(file.content);
      fileHashes[file.path] = hash;
      fileContents[hash] = file.content;
    }
    
    console.log('[NETLIFY] Prepared', files.length, 'files');
    
    // Step 3: Create deployment
    console.log('[NETLIFY] Creating deployment...');
    const deployment = await createDeployment(apiToken, site.id, fileHashes);
    console.log('[NETLIFY] Deployment created:', deployment.id);
    
    // Step 4: Upload required files
    const requiredHashes = deployment.required || [];
    console.log('[NETLIFY] Uploading', requiredHashes.length, 'files...');
    
    for (const hash of requiredHashes) {
      const content = fileContents[hash];
      if (content) {
        await uploadFile(apiToken, deployment.id, hash, content);
      }
    }
    
    console.log('[NETLIFY] All files uploaded');
    
    // Step 5: Set environment variables
    if (environmentVariables && Object.keys(environmentVariables).length > 0) {
      console.log('[NETLIFY] Setting environment variables...');
      await setEnvironmentVariables(apiToken, site.id, environmentVariables);
    }
    
    // Step 6: Wait for deployment to be ready
    console.log('[NETLIFY] Waiting for deployment to be ready...');
    await waitForDeployment(apiToken, deployment.id);
    
    const deploymentUrl = deployment.ssl_url || deployment.url || site.url;
    console.log('[NETLIFY] Deployment ready:', deploymentUrl);
    
    return {
      success: true,
      siteId: site.id,
      deploymentId: deployment.id,
      url: deploymentUrl,
    };
  } catch (error) {
    console.error('[NETLIFY] Deployment error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Calculate SHA-1 hash
 */
async function calculateSHA1(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Create or get existing site
 */
async function createOrGetSite(apiToken: string, siteName: string): Promise<any> {
  // Check if site exists
  const listResponse = await fetch('https://api.netlify.com/api/v1/sites', {
    headers: {
      'Authorization': `Bearer ${apiToken}`,
    },
  });
  
  if (!listResponse.ok) {
    throw new Error(`Failed to list sites: ${listResponse.statusText}`);
  }
  
  const sites = await listResponse.json();
  const existingSite = sites.find((s: any) => s.name === siteName);
  
  if (existingSite) {
    return existingSite;
  }
  
  // Create new site
  const createResponse = await fetch('https://api.netlify.com/api/v1/sites', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: siteName,
    }),
  });
  
  if (!createResponse.ok) {
    const errorText = await createResponse.text();
    let errorData;
    try {
      errorData = JSON.parse(errorText);
    } catch {
      throw new Error(`Failed to create site: ${createResponse.status} ${createResponse.statusText} - ${errorText}`);
    }
    console.error('[NETLIFY] Create site error:', errorData);
    throw new Error(`Failed to create site: ${errorData.message || errorData.error || createResponse.statusText}`);
  }
  
  return await createResponse.json();
}

/**
 * Create deployment
 */
async function createDeployment(
  apiToken: string,
  siteId: string,
  files: Record<string, string>
): Promise<any> {
  const response = await fetch(`https://api.netlify.com/api/v1/sites/${siteId}/deploys`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      files,
    }),
  });
  
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`Failed to create deployment: ${errorData.message || response.statusText}`);
  }
  
  return await response.json();
}

/**
 * Upload file
 */
async function uploadFile(
  apiToken: string,
  deploymentId: string,
  hash: string,
  content: string
): Promise<void> {
  const response = await fetch(
    `https://api.netlify.com/api/v1/deploys/${deploymentId}/files/${hash}`,
    {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/octet-stream',
      },
      body: content,
    }
  );
  
  if (!response.ok) {
    throw new Error(`Failed to upload file ${hash}: ${response.statusText}`);
  }
}

/**
 * Wait for deployment to be ready
 */
async function waitForDeployment(apiToken: string, deploymentId: string): Promise<void> {
  const maxAttempts = 60; // 60 seconds
  
  for (let i = 0; i < maxAttempts; i++) {
    const response = await fetch(
      `https://api.netlify.com/api/v1/deploys/${deploymentId}`,
      {
        headers: {
          'Authorization': `Bearer ${apiToken}`,
        },
      }
    );
    
    if (!response.ok) {
      throw new Error(`Failed to check deployment status: ${response.statusText}`);
    }
    
    const deployment = await response.json();
    
    if (deployment.state === 'ready') {
      return;
    }
    
    if (deployment.state === 'error') {
      throw new Error(`Deployment failed: ${deployment.error_message || 'Unknown error'}`);
    }
    
    // Wait 1 second before checking again
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  throw new Error('Deployment timed out');
}

/**
 * Set environment variables
 */
async function setEnvironmentVariables(
  apiToken: string,
  siteId: string,
  variables: Record<string, string>
): Promise<void> {
  // Netlify uses build environment variables
  const envVars = Object.entries(variables).map(([key, value]) => ({
    key,
    values: [{ value, context: 'all' }],
  }));
  
  for (const envVar of envVars) {
    const response = await fetch(
      `https://api.netlify.com/api/v1/accounts/{account_slug}/env/${envVar.key}?site_id=${siteId}`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(envVar),
      }
    );
    
    // Ignore errors for env vars (they might already exist)
    if (!response.ok) {
      console.warn(`[NETLIFY] Failed to set env var ${envVar.key}`);
    }
  }
}
