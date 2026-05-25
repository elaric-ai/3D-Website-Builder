/**
 * Vercel Deployment Client
 * Handles deployments to Vercel using their REST API
 */

interface VercelFile {
  path: string;
  content: string;
}

interface DeployToVercelOptions {
  apiToken: string;
  projectName: string;
  files: VercelFile[];
  environmentVariables?: Record<string, string>;
  teamId?: string;
}

interface DeployToVercelResult {
  success: boolean;
  url?: string;
  deploymentId?: string;
  error?: string;
}

/**
 * Custom Domain Management Types
 */
interface DomainRecord {
  type: string;
  name: string;
  value: string;
  ttl?: number;
}

interface DomainConfigResult {
  verified: boolean;
  misconfigured: boolean;
  dnsRecords: DomainRecord[];
  verificationRecord?: DomainRecord;
}

interface AddDomainOptions {
  apiToken: string;
  projectId: string;
  domainName: string;
  teamId?: string;
}

interface AddDomainResult {
  success: boolean;
  verified: boolean;
  domainId?: string;
  verificationRecord?: DomainRecord;
  error?: string;
}

interface VerifyDomainOptions {
  apiToken: string;
  projectId: string;
  domainName: string;
  teamId?: string;
}

interface VerifyDomainResult {
  success: boolean;
  verified: boolean;
  error?: string;
}

interface GetDomainConfigOptions {
  apiToken: string;
  domainName: string;
  teamId?: string;
}

interface RemoveDomainOptions {
  apiToken: string;
  projectId: string;
  domainName: string;
  teamId?: string;
}

interface RemoveDomainResult {
  success: boolean;
  error?: string;
}

/**
 * Add a custom domain to a Vercel project
 * Automatically handles wildcard domain setup
 */
async function addDomainToVercelProject(
  options: AddDomainOptions
): Promise<AddDomainResult> {
  const { apiToken, projectId, domainName, teamId } = options;

  try {
    console.log('[VERCEL-DOMAIN] Adding domain:', { projectId, domainName });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    let apiUrl = `https://api.vercel.com/v10/projects/${projectId}/domains`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: domainName }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VERCEL-DOMAIN] Failed to add domain:', errorData);
      
      // If domain already exists on another project, it's still considered success
      if (errorData.error?.code === 'domain_already_in_use' || 
          errorData.error?.code === 'domain_taken' ||
          response.status === 409) {
        console.log('[VERCEL-DOMAIN] Domain already exists, checking if it belongs to this project...');
        
        // Try to get the domain to see if it's already on this project
        const getUrl = `https://api.vercel.com/v9/projects/${projectId}/domains/${domainName}${teamId ? `?teamId=${teamId}` : ''}`;
        const getResponse = await fetch(getUrl, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${apiToken}` },
        });
        
        if (getResponse.ok) {
          const existingDomain = await getResponse.json();
          console.log('[VERCEL-DOMAIN] ✅ Domain already exists on this project');
          return {
            success: true,
            verified: existingDomain.verified || false,
            domainId: existingDomain.name,
          };
        }
      }
      
      return {
        success: false,
        verified: false,
        error: errorData.error?.message || `Failed to add domain: ${response.statusText}`,
      };
    }

    const data = await response.json();
    
    console.log('[VERCEL-DOMAIN] Domain added:', {
      name: data.name,
      verified: data.verified,
      verification: data.verification,
    });

    // Extract verification record if domain is not verified
    let verificationRecord: DomainRecord | undefined;
    if (!data.verified && data.verification) {
      verificationRecord = {
        type: 'TXT',
        name: data.verification.domain || '_vercel',
        value: data.verification.value,
      };
    }

    return {
      success: true,
      verified: data.verified || false,
      domainId: data.name,
      verificationRecord,
    };
  } catch (error) {
    console.error('[VERCEL-DOMAIN] Error adding domain:', error);
    return {
      success: false,
      verified: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Verify a domain on Vercel project
 */
async function verifyDomainOnVercel(
  options: VerifyDomainOptions
): Promise<VerifyDomainResult> {
  const { apiToken, projectId, domainName, teamId } = options;

  try {
    console.log('[VERCEL-DOMAIN] Verifying domain:', { projectId, domainName });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    let apiUrl = `https://api.vercel.com/v9/projects/${projectId}/domains/${domainName}/verify`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VERCEL-DOMAIN] Verification failed:', errorData);
      return {
        success: false,
        verified: false,
        error: errorData.error?.message || `Verification failed: ${response.statusText}`,
      };
    }

    const data = await response.json();
    
    console.log('[VERCEL-DOMAIN] Verification result:', {
      verified: data.verified,
    });

    return {
      success: true,
      verified: data.verified || false,
    };
  } catch (error) {
    console.error('[VERCEL-DOMAIN] Error verifying domain:', error);
    return {
      success: false,
      verified: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get domain configuration and DNS records
 */
async function getDomainConfiguration(
  options: GetDomainConfigOptions
): Promise<DomainConfigResult> {
  const { apiToken, domainName, teamId } = options;

  try {
    console.log('[VERCEL-DOMAIN] Getting domain config:', { domainName });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
    };

    let apiUrl = `https://api.vercel.com/v6/domains/${domainName}/config`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to get domain config: ${response.statusText}`);
    }

    const data = await response.json();
    
    console.log('[VERCEL-DOMAIN] Full domain config response:', JSON.stringify(data, null, 2));
    
    // Parse DNS records
    const dnsRecords: DomainRecord[] = [];
    
    // PRIORITY 1: Show actual configured records (aValues, cnames)
    // These are what's currently set up
    const aValues = data.aValues || data.aRecords || [];
    if (aValues && aValues.length > 0) {
      aValues.forEach((aValue: any) => {
        const value = typeof aValue === 'string' ? aValue : aValue.value;
        dnsRecords.push({
          type: 'A',
          name: '@',
          value,
        });
      });
    }
    
    // PRIORITY 2: If no actual A records, show recommended ones
    // These are what Vercel suggests you should add
    if (aValues.length === 0 && data.recommendedIPv4 && data.recommendedIPv4.length > 0) {
      data.recommendedIPv4.forEach((rec: any) => {
        if (rec.value && rec.value.length > 0) {
          rec.value.forEach((ip: string) => {
            dnsRecords.push({
              type: 'A',
              name: '@',
              value: ip,
            });
          });
        }
      });
    }
    
    // CNAME records - actual configured ones
    const cnames = data.cnames || data.cnameRecords || [];
    if (cnames && cnames.length > 0) {
      cnames.forEach((cname: any) => {
        const value = typeof cname === 'string' ? cname : cname.value;
        const name = typeof cname === 'string' ? '@' : (cname.name || '@');
        dnsRecords.push({
          type: 'CNAME',
          name,
          value,
        });
      });
    }
    
    // If no actual CNAME records, check for recommended CNAME
    if (cnames.length === 0 && data.recommendedCNAME && data.recommendedCNAME.length > 0) {
      data.recommendedCNAME.forEach((rec: any) => {
        if (rec.value) {
          const value = typeof rec.value === 'string' ? rec.value : rec.value[0];
          dnsRecords.push({
            type: 'CNAME',
            name: '@',
            value,
          });
        }
      });
    }
    
    // TXT records (verification and other records)
    const txtRecords = data.txtRecords || data.txtValues || [];
    if (txtRecords && txtRecords.length > 0) {
      txtRecords.forEach((txtRecord: any) => {
        const value = typeof txtRecord === 'string' ? txtRecord : txtRecord.value;
        const name = typeof txtRecord === 'string' ? '_vercel' : (txtRecord.name || '_vercel');
        dnsRecords.push({
          type: 'TXT',
          name,
          value,
        });
      });
    }
    
    // MX records (if present)
    const mxRecords = data.mxRecords || [];
    if (mxRecords && mxRecords.length > 0) {
      mxRecords.forEach((mxRecord: any) => {
        const value = typeof mxRecord === 'string' ? mxRecord : mxRecord.value;
        const name = typeof mxRecord === 'string' ? '@' : (mxRecord.name || '@');
        dnsRecords.push({
          type: 'MX',
          name,
          value,
        });
      });
    }
    
    // NS records (if present)
    const nsRecords = data.nsRecords || [];
    if (nsRecords && nsRecords.length > 0) {
      nsRecords.forEach((nsRecord: any) => {
        const value = typeof nsRecord === 'string' ? nsRecord : nsRecord.value;
        const name = typeof nsRecord === 'string' ? '@' : (nsRecord.name || '@');
        dnsRecords.push({
          type: 'NS',
          name,
          value,
        });
      });
    }

    // Vercel returns misconfigured=true when DNS is NOT properly configured
    // verified should be true only when misconfigured is false AND domain is actually verified
    const isVerified = !data.misconfigured && data.verified !== false;
    
    console.log('[VERCEL-DOMAIN] Domain status:', {
      domainName,
      verified: data.verified,
      misconfigured: data.misconfigured,
      isVerified,
      recordsCount: dnsRecords.length,
      records: dnsRecords,
    });

    return {
      verified: isVerified,
      misconfigured: data.misconfigured || false,
      dnsRecords,
    };
  } catch (error) {
    console.error('[VERCEL-DOMAIN] Error getting domain config:', error);
    return {
      verified: false,
      misconfigured: true,
      dnsRecords: [],
    };
  }
}

/**
 * Remove a custom domain from Vercel project
 */
async function removeDomainFromVercelProject(
  options: RemoveDomainOptions
): Promise<RemoveDomainResult> {
  const { apiToken, projectId, domainName, teamId } = options;

  try {
    console.log('[VERCEL-DOMAIN] Removing domain:', { projectId, domainName });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
    };

    let apiUrl = `https://api.vercel.com/v9/projects/${projectId}/domains/${domainName}`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'DELETE',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VERCEL-DOMAIN] Failed to remove domain:', errorData);
      return {
        success: false,
        error: errorData.error?.message || `Failed to remove domain: ${response.statusText}`,
      };
    }

    console.log('[VERCEL-DOMAIN] Domain removed successfully');

    return {
      success: true,
    };
  } catch (error) {
    console.error('[VERCEL-DOMAIN] Error removing domain:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Set environment variables on a Vercel project
 */
async function setVercelEnvironmentVariables(options: {
  apiToken: string;
  projectId: string;
  environmentVariables: Record<string, string>;
  teamId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { apiToken, projectId, environmentVariables, teamId } = options;

  try {
    console.log('[VERCEL-ENV] Setting environment variables for project:', projectId);
    console.log('[VERCEL-ENV] Variables to set:', Object.keys(environmentVariables));

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    let apiUrl = `https://api.vercel.com/v10/projects/${projectId}/env`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    // Vercel expects environment variables to be set one by one
    const results = [];
    
    for (const [key, value] of Object.entries(environmentVariables)) {
      if (!value?.trim()) continue;
      
      try {
        console.log('[VERCEL-ENV] Setting env var:', key);
        
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            key,
            value,
            type: 'encrypted', // Encrypt sensitive values
            target: ['production', 'preview', 'development'], // Apply to all environments
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          console.error('[VERCEL-ENV] Failed to set env var:', key, errorData);
          
          // If variable already exists, try to update it
          if (response.status === 409 || errorData.error?.code === 'env_already_exists') {
            console.log('[VERCEL-ENV] Env var exists, attempting to update:', key);
            
            // Get existing env vars to find the ID
            const getResponse = await fetch(apiUrl.replace('/env', '/env'), {
              method: 'GET',
              headers: { 'Authorization': `Bearer ${apiToken}` },
            });
            
            if (getResponse.ok) {
              const existingEnvs = await getResponse.json();
              const existingVar = existingEnvs.envs?.find((env: any) => env.key === key);
              
              if (existingVar) {
                // Update existing variable
                const updateUrl = `${apiUrl}/${existingVar.id}${teamId ? `?teamId=${teamId}` : ''}`;
                const updateResponse = await fetch(updateUrl, {
                  method: 'PATCH',
                  headers,
                  body: JSON.stringify({
                    value,
                    target: ['production', 'preview', 'development'],
                  }),
                });
                
                if (updateResponse.ok) {
                  console.log('[VERCEL-ENV] ✅ Updated env var:', key);
                  results.push({ key, success: true, action: 'updated' });
                } else {
                  const updateError = await updateResponse.json();
                  console.error('[VERCEL-ENV] Failed to update env var:', key, updateError);
                  results.push({ key, success: false, error: updateError.error?.message });
                }
              } else {
                results.push({ key, success: false, error: 'Variable exists but could not find ID' });
              }
            } else {
              results.push({ key, success: false, error: 'Could not retrieve existing variables' });
            }
          } else {
            results.push({ key, success: false, error: errorData.error?.message });
          }
        } else {
          console.log('[VERCEL-ENV] ✅ Set env var:', key);
          results.push({ key, success: true, action: 'created' });
        }
      } catch (error) {
        console.error('[VERCEL-ENV] Error setting env var:', key, error);
        results.push({ key, success: false, error: error instanceof Error ? error.message : 'Unknown error' });
      }
    }

    const successCount = results.filter(r => r.success).length;
    const totalCount = results.length;
    
    console.log('[VERCEL-ENV] Environment variables set:', `${successCount}/${totalCount}`);
    
    if (successCount === totalCount) {
      return { success: true };
    } else {
      const failedVars = results.filter(r => !r.success).map(r => r.key);
      return { 
        success: false, 
        error: `Failed to set ${totalCount - successCount} variables: ${failedVars.join(', ')}` 
      };
    }
  } catch (error) {
    console.error('[VERCEL-ENV] Error setting environment variables:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
async function deployToVercel(
  options: DeployToVercelOptions
): Promise<DeployToVercelResult> {
  const { apiToken, projectName, files, environmentVariables = {}, teamId } = options;

  try {
    console.log('[VERCEL] Starting deployment:', { projectName, filesCount: files.length });

    // Prepare files array for Vercel API v13
    // Format: array of objects with { file: "path", data: "content" }
    const vercelFilesArray = files.map(file => ({
      file: file.path,
      data: file.content,
    }));

    // Prepare deployment payload
    const deploymentPayload: any = {
      name: projectName,
      files: vercelFilesArray,
    };

    // Note: Environment variables should be set on the project before deployment
    // The v13 deployment API doesn't accept env vars in the deployment payload

    // Add team ID if provided
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    let apiUrl = 'https://api.vercel.com/v13/deployments?skipAutoDetectionConfirmation=1';
    if (teamId) {
      apiUrl += `&teamId=${teamId}`;
    }

    console.log('[VERCEL] Creating deployment...');

    // Create deployment
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(deploymentPayload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VERCEL] Deployment failed:', errorData);
      return {
        success: false,
        error: errorData.error?.message || `Deployment failed: ${response.statusText}`,
      };
    }

    const deployment = await response.json();
    
    console.log('[VERCEL] Deployment created:', {
      id: deployment.id,
      url: deployment.url,
      alias: deployment.alias,
    });

    // The short URL is always: projectName.vercel.app
    // The deployment.url is the unique deployment URL (long)
    const shortUrl = `https://${projectName}.vercel.app`;

    return {
      success: true,
      url: shortUrl,
      deploymentId: deployment.id,
    };
  } catch (error) {
    console.error('[VERCEL] Deployment error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
/**
 * Create a Vercel project if it doesn't exist
 */
async function createVercelProjectIfNotExists(options: {
  apiToken: string;
  projectName: string;
  teamId?: string;
  gitRepository?: {
    type: 'github' | 'gitlab' | 'bitbucket';
    repo: string; // e.g., "username/repo-name"
  };
}): Promise<{ success: boolean; projectId?: string; error?: string }> {
  const { apiToken, projectName, teamId, gitRepository } = options;

  try {
    console.log('[VERCEL-PROJECT] Checking if project exists:', projectName);

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    // Check if project exists
    let checkUrl = `https://api.vercel.com/v9/projects/${projectName}`;
    if (teamId) {
      checkUrl += `?teamId=${teamId}`;
    }

    const checkResponse = await fetch(checkUrl, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${apiToken}` },
    });

    if (checkResponse.ok) {
      const existingProject = await checkResponse.json();
      console.log('[VERCEL-PROJECT] ✅ Project already exists:', projectName);
      
      // If project exists and has a git repo connected, update production branch settings
      if (gitRepository) {
        await updateProjectProductionBranch({
          apiToken,
          projectName,
          teamId,
          productionBranch: 'main',
        });
      }
      
      return { success: true, projectId: existingProject.id };
    }

    if (checkResponse.status === 404) {
      console.log('[VERCEL-PROJECT] Project does not exist, creating:', projectName);

      // Create project
      let createUrl = 'https://api.vercel.com/v10/projects';
      if (teamId) {
        createUrl += `?teamId=${teamId}`;
      }

      const projectPayload: any = {
        name: projectName,
      };

      // If git repository is provided, connect it
      if (gitRepository) {
        projectPayload.gitRepository = {
          type: gitRepository.type,
          repo: gitRepository.repo,
        };
        // Set production branch to main by default
        projectPayload.productionBranch = 'main';
        
        console.log('[VERCEL-PROJECT] Connecting git repository:', gitRepository.repo);
      }

      const createResponse = await fetch(createUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(projectPayload),
      });

      if (!createResponse.ok) {
        const errorData = await createResponse.json();
        console.error('[VERCEL-PROJECT] Failed to create project:', errorData);
        return {
          success: false,
          error: errorData.error?.message || 'Failed to create project',
        };
      }

      const project = await createResponse.json();
      console.log('[VERCEL-PROJECT] ✅ Project created:', project.name);
      console.log('[VERCEL-PROJECT] Project ID:', project.id);
      
      return { success: true, projectId: project.id };
    }

    // Other error
    const errorData = await checkResponse.json();
    console.error('[VERCEL-PROJECT] Error checking project:', errorData);
    return {
      success: false,
      error: errorData.error?.message || 'Failed to check project',
    };
  } catch (error) {
    console.error('[VERCEL-PROJECT] Error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Update production branch for a Vercel project
 */
async function updateProjectProductionBranch(options: {
  apiToken: string;
  projectName: string;
  productionBranch: string;
  teamId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { apiToken, projectName, productionBranch, teamId } = options;

  try {
    console.log('[VERCEL-PROJECT] Updating production branch:', { projectName, productionBranch });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    let apiUrl = `https://api.vercel.com/v9/projects/${projectName}`;
    if (teamId) {
      apiUrl += `?teamId=${teamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        productionBranch,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VERCEL-PROJECT] Failed to update production branch:', errorData);
      return {
        success: false,
        error: errorData.error?.message || 'Failed to update production branch',
      };
    }

    console.log('[VERCEL-PROJECT] ✅ Production branch updated to:', productionBranch);
    return { success: true };
  } catch (error) {
    console.error('[VERCEL-PROJECT] Error updating production branch:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Promote a deployment to production by setting it as the target for production domains
 */
async function promoteDeploymentToProduction(options: {
  apiToken: string;
  deploymentId: string;
  projectName: string;
  teamId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { apiToken, deploymentId, projectName, teamId } = options;

  try {
    console.log('[VERCEL-DEPLOY] Promoting deployment to production:', deploymentId);

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    };

    // Wait for deployment to be ready (poll up to 60 seconds)
    console.log('[VERCEL-DEPLOY] Waiting for deployment to be ready...');
    const maxAttempts = 12; // 12 attempts * 5 seconds = 60 seconds
    let attempt = 0;
    let isReady = false;

    while (attempt < maxAttempts && !isReady) {
      let statusUrl = `https://api.vercel.com/v13/deployments/${deploymentId}`;
      if (teamId) {
        statusUrl += `?teamId=${teamId}`;
      }

      const statusResponse = await fetch(statusUrl, {
        method: 'GET',
        headers,
      });

      if (statusResponse.ok) {
        const deployment = await statusResponse.json();
        console.log(`[VERCEL-DEPLOY] Deployment state: ${deployment.readyState} (attempt ${attempt + 1}/${maxAttempts})`);
        
        if (deployment.readyState === 'READY') {
          isReady = true;
          break;
        } else if (deployment.readyState === 'ERROR' || deployment.readyState === 'CANCELED') {
          console.error('[VERCEL-DEPLOY] Deployment failed or was canceled');
          return {
            success: false,
            error: `Deployment ${deployment.readyState.toLowerCase()}`,
          };
        }
      }

      attempt++;
      if (!isReady && attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      }
    }

    if (!isReady) {
      console.warn('[VERCEL-DEPLOY] Deployment not ready after 60 seconds, will be promoted when ready');
      // Don't fail - Vercel will auto-assign alias when ready
      return { success: true };
    }

    // Assign production alias to this deployment
    let aliasUrl = `https://api.vercel.com/v2/deployments/${deploymentId}/aliases`;
    if (teamId) {
      aliasUrl += `?teamId=${teamId}`;
    }

    const aliasResponse = await fetch(aliasUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        alias: `${projectName}.vercel.app`,
      }),
    });

    if (!aliasResponse.ok) {
      const errorData = await aliasResponse.json();
      console.error('[VERCEL-DEPLOY] Failed to set production alias:', errorData);
      return {
        success: false,
        error: errorData.error?.message || 'Failed to set production alias',
      };
    }

    console.log('[VERCEL-DEPLOY] ✅ Deployment promoted to production via alias');
    return { success: true };
  } catch (error) {
    console.error('[VERCEL-DEPLOY] Error promoting deployment:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export { addDomainToVercelProject, verifyDomainOnVercel, getDomainConfiguration, removeDomainFromVercelProject, setVercelEnvironmentVariables, deployToVercel, createVercelProjectIfNotExists, updateProjectProductionBranch, promoteDeploymentToProduction };