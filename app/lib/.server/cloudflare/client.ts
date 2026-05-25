/**
 * Cloudflare Pages API Client
 * Handles deployment to Cloudflare Pages using the correct Direct Upload flow
 */

export interface CloudflareDeploymentOptions {
  accountId: string;
  apiToken: string;
  projectName: string;
  files: Array<{ path: string; content: string }>;
  environmentVariables?: Record<string, string>;
  customDomain?: string;
}

export interface CloudflareDeploymentResult {
  success: boolean;
  projectId?: string;
  deploymentId?: string;
  url?: string;
  error?: string;
}

interface FileWithHash {
  path: string;
  content: string;
  hash: string;
  base64: string;
}

/**
 * Deploy to Cloudflare Pages using the correct Direct Upload flow
 */
export async function deployToCloudflare(
  options: CloudflareDeploymentOptions
): Promise<CloudflareDeploymentResult> {
  const { accountId, apiToken, projectName, files, environmentVariables, customDomain } = options;
  
  console.log('[CLOUDFLARE] Starting deployment:', projectName);
  
  try {
    // Step 1: Create or get project
    console.log('[CLOUDFLARE] Creating/getting project...');
    const project = await createOrGetProject(accountId, apiToken, projectName);
    console.log('[CLOUDFLARE] Project ready:', project.name);
    
    // Step 2: Set environment variables
    if (environmentVariables && Object.keys(environmentVariables).length > 0) {
      console.log('[CLOUDFLARE] Setting environment variables...');
      await setEnvironmentVariables(accountId, apiToken, project.name, environmentVariables);
      console.log('[CLOUDFLARE] Environment variables set');
    }
    
    // Step 3: Upload files and create deployment using simple FormData method
    console.log('[CLOUDFLARE] Uploading files and creating deployment...');
    const deployment = await uploadFilesDirectly(
      accountId,
      apiToken,
      projectName,
      files
    );
    
    const deploymentUrl = deployment.url || `https://${deployment.id}.${projectName}.pages.dev`;
    console.log('[CLOUDFLARE] Deployment created:', deploymentUrl);
    
    // Step 4: Add custom domain (if provided)
    let finalUrl = deploymentUrl;
    if (customDomain) {
      console.log('[CLOUDFLARE] Adding custom domain:', customDomain);
      const domainResult = await addCustomDomain(accountId, apiToken, project.name, customDomain);
      if (domainResult.success) {
        finalUrl = `https://${customDomain}`;
        console.log('[CLOUDFLARE] Custom domain added:', finalUrl);
      } else {
        console.warn('[CLOUDFLARE] Failed to add custom domain:', domainResult.error);
      }
    }
    
    return {
      success: true,
      projectId: project.id,
      deploymentId: deployment.id,
      url: finalUrl,
    };
  } catch (error) {
    console.error('[CLOUDFLARE] Deployment error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Prepare files with hashes and base64 encoding (Node.js version for local dev)
 */
async function prepareFiles(files: Array<{ path: string; content: string }>): Promise<FileWithHash[]> {
  const prepared: FileWithHash[] = [];
  
  // Check if we're in Node.js environment
  const isNode = typeof process !== 'undefined' && process.versions?.node;
  
  for (const file of files) {
    // Clean path (remove leading slash if present)
    const cleanPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
    
    let hash: string;
    let base64: string;
    
    if (isNode) {
      // Node.js environment - use the OLD working method
      const crypto = await import('crypto');
      const Buffer = (await import('buffer')).Buffer;
      
      // MD5 hash of content + path (like the old working code)
      hash = crypto.createHash('md5').update(file.content + file.path).digest('hex');
      base64 = Buffer.from(file.content).toString('base64');
      
      console.log(`[CLOUDFLARE] File: ${cleanPath}, Hash (MD5): ${hash}, Size: ${file.content.length} bytes`);
    } else {
      // Cloudflare Workers - use Web Crypto
      const encoder = new TextEncoder();
      const data = encoder.encode(file.content);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      // Base64 encode
      const uint8Array = encoder.encode(file.content);
      if (uint8Array.length > 100000) {
        const chunks: string[] = [];
        const chunkSize = 50000;
        for (let i = 0; i < uint8Array.length; i += chunkSize) {
          const chunk = uint8Array.slice(i, i + chunkSize);
          chunks.push(btoa(String.fromCharCode(...chunk)));
        }
        base64 = chunks.join('');
      } else {
        base64 = btoa(String.fromCharCode(...uint8Array));
      }
      
      console.log(`[CLOUDFLARE] File: ${cleanPath}, Hash (SHA-256): ${hash}, Size: ${file.content.length} bytes`);
    }
    
    prepared.push({
      path: cleanPath,
      content: file.content,
      hash,
      base64,
    });
  }
  
  console.log(`[CLOUDFLARE] Prepared ${prepared.length} files for upload`);
  return prepared;
}

/**
 * Get upload token for assets
 */
async function getUploadToken(
  accountId: string,
  apiToken: string,
  projectName: string
): Promise<string> {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${projectName}/upload-token`,
    {
      headers: {
        'Authorization': `Bearer ${apiToken}`,
      },
    }
  );
  
  if (!response.ok) {
    throw new Error(`Failed to get upload token: ${response.statusText}`);
  }
  
  const data = await response.json();
  return data.result.jwt;
}

/**
 * Upload assets to Cloudflare storage
 */
async function uploadAssets(uploadToken: string, files: FileWithHash[]): Promise<void> {
  // Upload in batches of 50MB
  const MAX_BATCH_SIZE = 50 * 1024 * 1024;
  let currentBatch: any[] = [];
  let currentSize = 0;
  
  for (const file of files) {
    const fileSize = file.base64.length;
    
    if (currentSize + fileSize > MAX_BATCH_SIZE && currentBatch.length > 0) {
      await uploadBatch(uploadToken, currentBatch);
      currentBatch = [];
      currentSize = 0;
    }
    
    currentBatch.push({
      key: file.hash,
      value: file.base64,
      metadata: {
        contentType: getContentType(file.path),
      },
      base64: true, // Content is base64 encoded
    });
    
    currentSize += fileSize;
  }
  
  if (currentBatch.length > 0) {
    await uploadBatch(uploadToken, currentBatch);
  }
}

/**
 * Upload a batch of assets
 */
async function uploadBatch(uploadToken: string, batch: any[]): Promise<void> {
  const response = await fetch(
    'https://api.cloudflare.com/client/v4/pages/assets/upload',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${uploadToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(batch),
    }
  );
  
  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    let errorMessage = `Failed to upload assets: ${response.status} ${response.statusText}`;
    
    if (contentType?.includes('application/json')) {
      const errorData = await response.json();
      errorMessage = `Failed to upload assets: ${(errorData as any).errors?.[0]?.message || response.statusText}`;
    } else {
      // HTML error page - log it for debugging
      const errorText = await response.text();
      console.error('[CLOUDFLARE] Upload error (HTML response):', errorText.substring(0, 500));
      errorMessage = `Failed to upload assets: ${response.status} ${response.statusText} (HTML error page)`;
    }
    
    throw new Error(errorMessage);
  }
}

/**
 * Register uploaded file hashes
 */
async function upsertHashes(uploadToken: string, hashes: string[]): Promise<void> {
  const response = await fetch(
    'https://api.cloudflare.com/client/v4/pages/assets/upsert-hashes',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${uploadToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ hashes }),
    }
  );
  
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`Failed to register hashes: ${errorData.errors?.[0]?.message || response.statusText}`);
  }
}

/**
 * Create deployment with manifest
 */
async function createDeployment(
  accountId: string,
  apiToken: string,
  projectName: string,
  files: FileWithHash[]
): Promise<any> {
  // Build manifest mapping paths to hashes
  // Cloudflare expects paths WITH leading slash
  const manifest: Record<string, string> = {};
  for (const file of files) {
    const manifestPath = `/${file.path}`;
    manifest[manifestPath] = file.hash;
  }
  
  console.log('[CLOUDFLARE] Manifest:', JSON.stringify(manifest, null, 2));
  console.log('[CLOUDFLARE] Total files:', Object.keys(manifest).length);
  
  // Create form data
  const formData = new FormData();
  formData.append('manifest', JSON.stringify(manifest));
  
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${projectName}/deployments`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
      },
      body: formData,
    }
  );
  
  if (!response.ok) {
    const errorData = await response.json();
    console.error('[CLOUDFLARE] Deployment creation error:', JSON.stringify(errorData, null, 2));
    throw new Error(`Failed to create deployment: ${(errorData as any).errors?.[0]?.message || response.statusText}`);
  }
  
  const data = await response.json();
  console.log('[CLOUDFLARE] Deployment created successfully');
  console.log('[CLOUDFLARE] Deployment ID:', (data as any).result.id);
  console.log('[CLOUDFLARE] Deployment URL:', (data as any).result.url);
  return (data as any).result;
}

/**
 * Get content type for file
 */
function getContentType(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    'html': 'text/html',
    'css': 'text/css',
    'js': 'application/javascript',
    'json': 'application/json',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'svg': 'image/svg+xml',
    'ico': 'image/x-icon',
    'woff': 'font/woff',
    'woff2': 'font/woff2',
    'ttf': 'font/ttf',
    'eot': 'application/vnd.ms-fontobject',
  };
  return types[ext || ''] || 'application/octet-stream';
}

/**
 * Create or get existing project
 */
async function createOrGetProject(
  accountId: string,
  apiToken: string,
  projectName: string
) {
  // Check if project exists
  const listResponse = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`,
    {
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
    }
  );
  
  if (!listResponse.ok) {
    throw new Error(`Failed to list projects: ${listResponse.statusText}`);
  }
  
  const listData = await listResponse.json();
  const existingProject = listData.result?.find(
    (p: any) => p.name === projectName
  );
  
  if (existingProject) {
    return existingProject;
  }
  
  // Create new project
  const createResponse = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: projectName,
        production_branch: 'main',
      }),
    }
  );
  
  if (!createResponse.ok) {
    const errorData = await createResponse.json();
    throw new Error(`Failed to create project: ${errorData.errors?.[0]?.message || createResponse.statusText}`);
  }
  
  const createData = await createResponse.json();
  return createData.result;
}

/**
 * Set environment variables
 */
async function setEnvironmentVariables(
  accountId: string,
  apiToken: string,
  projectName: string,
  variables: Record<string, string>
) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${projectName}`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        deployment_configs: {
          production: {
            env_vars: Object.entries(variables).reduce((acc, [key, value]) => {
              acc[key] = { value };
              return acc;
            }, {} as Record<string, { value: string }>),
          },
        },
      }),
    }
  );
  
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`Failed to set environment variables: ${errorData.errors?.[0]?.message || response.statusText}`);
  }
}

/**
 * Upload files directly using simple FormData with manifest
 */
async function uploadFilesDirectly(
  accountId: string,
  apiToken: string,
  projectName: string,
  files: Array<{ path: string; content: string }>
): Promise<any> {
  const formData = new FormData();
  const manifest: Record<string, string> = {};
  
  // Add each file to FormData and build manifest
  for (const file of files) {
    const cleanPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
    
    // Calculate SHA-256 hash
    const encoder = new TextEncoder();
    const data = encoder.encode(file.content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    
    // Manifest with leading slash
    const manifestPath = `/${cleanPath}`;
    manifest[manifestPath] = hash;
    
    console.log(`[CLOUDFLARE] File: ${cleanPath}, Hash: ${hash}, Size: ${file.content.length} bytes`);
    
    // Add file to FormData with HASH as field name (Cloudflare expects this)
    const blob = new Blob([file.content], {
      type: getContentType(cleanPath),
    });
    formData.append(hash, blob, cleanPath);
  }
  
  // Add manifest
  formData.append('manifest', JSON.stringify(manifest));
  
  console.log(`[CLOUDFLARE] Manifest:`, JSON.stringify(manifest, null, 2));
  console.log(`[CLOUDFLARE] Uploading ${files.length} files...`);
  
  // Upload
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${projectName}/deployments`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
      },
      body: formData,
    }
  );
  
  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    let errorMessage = `Failed to deploy: ${response.status} ${response.statusText}`;
    
    if (contentType?.includes('application/json')) {
      const errorData = await response.json();
      errorMessage = `Failed to deploy: ${(errorData as any).errors?.[0]?.message || response.statusText}`;
      console.error('[CLOUDFLARE] Deployment error:', JSON.stringify(errorData, null, 2));
    } else {
      const errorText = await response.text();
      console.error('[CLOUDFLARE] Deployment error (HTML):', errorText.substring(0, 500));
    }
    
    throw new Error(errorMessage);
  }
  
  const data = await response.json();
  console.log('[CLOUDFLARE] Deployment successful');
  console.log('[CLOUDFLARE] Deployment ID:', (data as any).result.id);
  console.log('[CLOUDFLARE] Deployment URL:', (data as any).result.url);
  
  // Wait for deployment to be ready (Cloudflare needs time to process)
  console.log('[CLOUDFLARE] Waiting for deployment to be ready...');
  await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
  
  return (data as any).result;
}

/**
 * Upload files and deploy using proper Direct Upload API (currently not working)
 */
async function uploadAndDeploy(
  accountId: string,
  apiToken: string,
  projectName: string,
  files: Array<{ path: string; content: string }>
) {
  // Step 1: Get upload token
  console.log('[CLOUDFLARE] Getting upload token...');
  const uploadToken = await getUploadToken(accountId, apiToken, projectName);
  
  // Step 2: Prepare files with hashes
  const preparedFiles = await prepareFiles(files);
  
  // Step 3: Upload assets to Cloudflare storage
  console.log('[CLOUDFLARE] Uploading assets...');
  await uploadAssets(uploadToken, preparedFiles);
  
  // Step 4: Register hashes
  console.log('[CLOUDFLARE] Registering hashes...');
  const hashes = preparedFiles.map(f => f.hash);
  await upsertHashes(uploadToken, hashes);
  
  // Step 5: Create deployment with manifest
  console.log('[CLOUDFLARE] Creating deployment...');
  const deployment = await createDeployment(accountId, apiToken, projectName, preparedFiles);
  
  return deployment;
}

/**
 * Add custom domain to project
 */
async function addCustomDomain(
  accountId: string,
  apiToken: string,
  projectName: string,
  customDomain: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${projectName}/domains`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: customDomain,
        }),
      }
    );
    
    if (!response.ok) {
      const errorData = await response.json();
      return {
        success: false,
        error: errorData.errors?.[0]?.message || 'Failed to add custom domain',
      };
    }
    
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
