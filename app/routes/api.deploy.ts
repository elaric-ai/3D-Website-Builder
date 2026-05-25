/**
 * Deployment API Route
 * Handles deployment requests from frontend
 */

import { type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { deployToNetlify } from '~/lib/.server/netlify/client';
import { deployToVercel } from '~/lib/.server/vercel/client';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Require authentication
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    // Parse request body
    const { projectId, projectName, files, cloudProjectId, deploymentType = 'static', platform = 'netlify' } = await request.json<{
      projectId: string;
      projectName: string;
      files: Array<{ path: string; content: string }>;
      cloudProjectId?: string;
      deploymentType?: 'static' | 'backend' | 'serverless';
      platform?: 'netlify' | 'vercel' | 'render';
    }>();
    
    console.log('[DEPLOY-API] Deployment request:', {
      userId: user.id,
      projectId,
      projectName,
      filesCount: files.length,
      cloudProjectId,
      deploymentType,
      platform,
    });
    
    // Validate inputs
    if (!projectName || !files || files.length === 0) {
      return Response.json(
        { error: 'Missing required fields: projectName and files' },
        { status: 400 }
      );
    }
    
    // Prepare environment variables
    const environmentVariables: Record<string, string> = {};
    
    // Add cloud project ID if app has database
    if (cloudProjectId) {
      environmentVariables.VITE_PROJECT_ID = cloudProjectId;
      console.log('[DEPLOY-API] Adding database project ID to env vars');
    }
    
    // Initialize Supabase admin client (bypasses RLS)
    const supabase = createPlatformAdminClient(context.cloudflare.env);
    
    let deploymentResult: any;
    
    let deploymentData: any = {
      user_id: user.id,
      project_id: null, // NULL for Bolt projects (no projects table entry)
      project_name: projectName, // This contains the actual Bolt project ID
      status: 'success',
      environment_variables: environmentVariables,
      deployed_at: new Date().toISOString(),
      deployment_type: deploymentType,
    };
    
    // Handle backend deployment (GitHub + Render)
    if (deploymentType === 'backend') {
      const workerUrl = context.cloudflare.env.DEPLOYMENT_WORKER_URL;
      
      if (!workerUrl) {
        return Response.json(
          { error: 'DEPLOYMENT_WORKER_URL not configured. Backend deployments require a deployment worker.' },
          { status: 500 }
        );
      }
      
      console.log('[DEPLOY-API] Deploying backend to Render via worker...', { workerUrl });
      
      // Generate app name
      const shortProjectId = projectId.substring(0, 8);
      const appName = `app-${shortProjectId}`;
      
      try {
        console.log('[DEPLOY-API] Calling worker endpoint:', `${workerUrl}/deploy`);
        const response = await fetch(`${workerUrl}/deploy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appName,
            files,
            env: environmentVariables,
          }),
        });
        
        console.log('[DEPLOY-API] Worker response status:', response.status);
        
        if (!response.ok) {
          const error: any = await response.json();
          throw new Error(error.message || `Deployment worker failed with status ${response.status}`);
        }
        
        deploymentResult = await response.json();
        
        console.log('[DEPLOY-API] Backend deployment successful:', {
          url: deploymentResult.url,
          serviceId: deploymentResult.serviceId,
          repoUrl: deploymentResult.repoUrl,
        });
        
        // Add backend-specific data
        deploymentData = {
          ...deploymentData,
          deployment_id: deploymentResult.serviceId,
          url: deploymentResult.url,
          render_service_id: deploymentResult.serviceId,
          render_service_url: deploymentResult.url,
          github_repo_url: deploymentResult.repoUrl,
          github_repo_name: deploymentResult.appName,
          platform: 'render',
        };
        
      } catch (error: any) {
        console.error('[DEPLOY-API] Backend deployment failed:', error);
        return Response.json(
          { error: error instanceof Error ? error.message : 'Backend deployment failed' },
          { status: 500 }
        );
      }
    } 
    // Handle static deployment (Netlify)
    else if (platform === 'netlify') {
      const apiToken = context.cloudflare.env.NETLIFY_API_TOKEN;
      
      if (!apiToken) {
        console.error('[DEPLOY-API] Netlify credentials not configured');
        return Response.json(
          { error: 'Deployment service not configured. Please contact support.' },
          { status: 500 }
        );
      }
      
      // Generate unique site name for Netlify
      const shortUserId = user.id.substring(0, 4);
      const shortProjectId = projectId.substring(0, 4);
      const randomSuffix = Math.random().toString(36).substring(2, 6);
      const netlifySiteName = `user-${shortUserId}-${shortProjectId}-${randomSuffix}`
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .substring(0, 63);
      
      console.log('[DEPLOY-API] Deploying to Netlify...', { netlifySiteName });
      
      const result = await deployToNetlify({
        apiToken,
        siteName: netlifySiteName,
        files,
        environmentVariables,
      });
      
      if (!result.success) {
        console.error('[DEPLOY-API] Deployment failed:', result.error);
        return Response.json(
          { error: result.error || 'Deployment failed' },
          { status: 500 }
        );
      }
      
      console.log('[DEPLOY-API] Static deployment successful:', result.url);
      
      deploymentResult = result;
      
      // Add static-specific data
      deploymentData = {
        ...deploymentData,
        deployment_id: result.deploymentId,
        url: result.url,
        netlify_site_id: result.siteId,
        netlify_deployment_id: result.deploymentId,
        platform: 'netlify',
      };
    }
    // Handle Vercel deployment
    else if (platform === 'vercel') {
      const apiToken = context.cloudflare.env.VERCEL_API_TOKEN;
      
      if (!apiToken) {
        console.error('[DEPLOY-API] Vercel credentials not configured');
        return Response.json(
          { error: 'Vercel deployment not configured. Please contact support.' },
          { status: 500 }
        );
      }
      
      // Check if there's an existing Vercel deployment for this project
      // Note: We use project_name because it contains the Bolt project ID (TEXT)
      // The project_id field is a UUID reference to the projects table
      const queryResult: any = await supabase
        .from('deployments')
        .select('vercel_project_name, id, created_at')
        .eq('user_id' as any, user.id)
        .eq('project_name' as any, projectName)
        .eq('platform' as any, 'vercel')
        .not('vercel_project_name', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1);
      
      const { data: existingDeployments, error: queryError } = queryResult;
      
      console.log('[DEPLOY-API] Existing deployments query:', {
        found: existingDeployments?.length || 0,
        error: queryError,
        data: existingDeployments,
        projectName,
        userId: user.id,
      });
      
      let vercelProjectName: string;
      
      if (existingDeployments && existingDeployments.length > 0 && existingDeployments[0]?.vercel_project_name) {
        // Reuse existing project name
        vercelProjectName = existingDeployments[0].vercel_project_name;
        console.log('[DEPLOY-API] ✅ Reusing existing Vercel project:', vercelProjectName);
      } else {
        // Generate new unique project name for first deployment
        const shortUserId = user.id.substring(0, 4);
        const shortProjectId = projectId.substring(0, 4);
        const randomSuffix = Math.random().toString(36).substring(2, 6);
        vercelProjectName = `user-${shortUserId}-${shortProjectId}-${randomSuffix}`
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-')
          .substring(0, 63);
        console.log('[DEPLOY-API] ✨ Creating new Vercel project:', vercelProjectName);
      }
      
      console.log('[DEPLOY-API] Deploying to Vercel...', { vercelProjectName });
      
      // Read environment variables from the deployed files BEFORE deployment
      let webContainerEnvVars: Record<string, string> = {};
      try {
        console.log('[DEPLOY-API] Looking for environment files in deployed files...');
        
        // Find .env.local or .env file in the deployed files
        const envFile = files.find(file => 
          file.path === '.env.local' || file.path === '/.env.local' ||
          file.path === '.env' || file.path === '/.env'
        );
        
        if (envFile && envFile.content) {
          console.log('[DEPLOY-API] Found environment file:', envFile.path, 'parsing environment variables...');
          
          // Parse environment variables from file content
          const parseEnvContent = (content: string): Record<string, string> => {
            const vars: Record<string, string> = {};
            const lines = content.split('\n');
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || trimmed.startsWith('#')) continue;
              const [key, ...valueParts] = trimmed.split('=');
              if (key) {
                vars[key.trim()] = valueParts.join('=').trim();
              }
            }
            return vars;
          };
          const parsedEnvVars = parseEnvContent(envFile.content);
          
          // Remove empty values but deploy everything else
          for (const [key, value] of Object.entries(parsedEnvVars)) {
            if (value?.trim()) {
              webContainerEnvVars[key] = value;
            }
          }
          
          console.log('[DEPLOY-API] Environment variables to set on project:', Object.keys(webContainerEnvVars));
          
          // Create Vercel project if it doesn't exist
          console.log('[DEPLOY-API] Ensuring Vercel project exists...');
          const { createVercelProjectIfNotExists, updateProjectProductionBranch } = await import('~/lib/.server/vercel/client');
          const projectResult = await createVercelProjectIfNotExists({
            apiToken,
            projectName: vercelProjectName,
            teamId: context.cloudflare.env.VERCEL_TEAM_ID,
          });
          
          if (!projectResult.success) {
            console.error('[DEPLOY-API] Failed to create/check Vercel project:', projectResult.error);
            // Continue anyway, deployment might still work
          } else if (projectResult.projectId) {
            // Ensure production branch is set to 'main' for GitHub deployments
            console.log('[DEPLOY-API] Setting production branch to main...');
            const branchResult = await updateProjectProductionBranch({
              apiToken,
              projectName: vercelProjectName,
              productionBranch: 'main',
              teamId: context.cloudflare.env.VERCEL_TEAM_ID,
            });
            
            if (branchResult.success) {
              console.log('[DEPLOY-API] ✅ Production branch configured');
            } else {
              console.warn('[DEPLOY-API] ⚠️ Could not set production branch:', branchResult.error);
            }
          }
          
          // Set environment variables on Vercel project BEFORE deployment
          if (Object.keys(webContainerEnvVars).length > 0) {
            console.log('[DEPLOY-API] Setting environment variables on Vercel project before deployment...');
            
            const { setVercelEnvironmentVariables } = await import('~/lib/.server/vercel/client');
            const envResult = await setVercelEnvironmentVariables({
              apiToken,
              projectId: vercelProjectName,
              environmentVariables: webContainerEnvVars,
              teamId: context.cloudflare.env.VERCEL_TEAM_ID,
            });
            
            if (envResult.success) {
              console.log('[DEPLOY-API] ✅ Environment variables set on Vercel project before deployment');
            } else {
              console.error('[DEPLOY-API] ⚠️ Failed to set environment variables before deployment:', envResult.error);
              // Continue with deployment even if env setting fails
            }
          }
        } else {
          console.log('[DEPLOY-API] No .env.local or .env file found in deployed files');
        }
      } catch (envError) {
        console.error('[DEPLOY-API] ⚠️ Error reading environment variables:', envError);
        // Continue with deployment even if env parsing fails
      }
      
      // Deploy without environment variables in payload (they're already set on project)
      const result = await deployToVercel({
        apiToken,
        projectName: vercelProjectName,
        files,
        environmentVariables: environmentVariables, // Only pass basic env vars
        teamId: context.cloudflare.env.VERCEL_TEAM_ID,
      });
      
      if (!result.success) {
        console.error('[DEPLOY-API] Vercel deployment failed:', result.error);
        return Response.json(
          { error: result.error || 'Vercel deployment failed' },
          { status: 500 }
        );
      }
      
      console.log('[DEPLOY-API] Vercel deployment successful:', result.url);
      
      // Promote deployment to production by assigning the production alias
      if (result.deploymentId) {
        console.log('[DEPLOY-API] Promoting deployment to production...');
        const { promoteDeploymentToProduction } = await import('~/lib/.server/vercel/client');
        const promoteResult = await promoteDeploymentToProduction({
          apiToken,
          deploymentId: result.deploymentId,
          projectName: vercelProjectName,
          teamId: context.cloudflare.env.VERCEL_TEAM_ID,
        });
        
        if (promoteResult.success) {
          console.log('[DEPLOY-API] ✅ Deployment promoted to production');
        } else {
          console.warn('[DEPLOY-API] ⚠️ Failed to promote deployment to production:', promoteResult.error);
          // Continue anyway, deployment is still successful
        }
      }
      
      // Add custom domain if VERCEL_CUSTOM_DOMAIN_BASE is configured
      let finalUrl = result.url;
      const customDomainBase = context.cloudflare.env.VERCEL_CUSTOM_DOMAIN_BASE;
      
      if (customDomainBase) {
        const customDomain = `${vercelProjectName}.${customDomainBase}`;
        console.log('[DEPLOY-API] Adding custom domain:', customDomain);
        
        const { addDomainToVercelProject } = await import('~/lib/.server/vercel/client');
        const domainResult = await addDomainToVercelProject({
          apiToken,
          projectId: vercelProjectName,
          domainName: customDomain,
          teamId: context.cloudflare.env.VERCEL_TEAM_ID,
        });
        
        if (domainResult.success) {
          finalUrl = `https://${customDomain}`;
          console.log('[DEPLOY-API] ✅ Custom domain added:', finalUrl);
          
          // Save custom domain to database
          await supabase
            .from('custom_domains')
            .upsert({
              user_id: user.id,
              deployment_id: null, // Will be set after deployment record is created
              domain_name: customDomain,
              vercel_project_id: vercelProjectName,
              verified: domainResult.verified || false,
              dns_configured: domainResult.verified || false,
            }, {
              onConflict: 'domain_name',
            });
        } else {
          console.warn('[DEPLOY-API] ⚠️ Failed to add custom domain:', domainResult.error);
          // Continue with vercel.app URL
        }
      }
      
      deploymentResult = { ...result, url: finalUrl };
      
      // Add Vercel-specific data
      deploymentData = {
        ...deploymentData,
        deployment_id: result.deploymentId,
        url: deploymentResult.url, // Use finalUrl which may be custom domain
        vercel_deployment_id: result.deploymentId,
        vercel_project_name: vercelProjectName,
        custom_domain: customDomainBase ? `${vercelProjectName}.${customDomainBase}` : null,
        platform: 'vercel',
      };
      
      console.log('[DEPLOY-API] Vercel deployment data to save:', {
        vercel_project_name: vercelProjectName,
        platform: 'vercel',
        project_name: projectName,
      });
    }
    
    // Save deployment to database
    console.log('[DEPLOY-API] Saving deployment to database:', {
      user_id: deploymentData.user_id,
      project_name: deploymentData.project_name,
      platform: deploymentData.platform,
      vercel_project_name: deploymentData.vercel_project_name,
      url: deploymentData.url,
    });
    
    const { data: insertedData, error: dbError } = await supabase
      .from('deployments')
      .insert(deploymentData)
      .select('id, vercel_project_name, project_name, platform');
    
    if (dbError) {
      console.error('[DEPLOY-API] Failed to save deployment to database:', dbError);
      console.error('[DEPLOY-API] Deployment data that failed:', deploymentData);
      // Don't fail the request, deployment was successful
    } else {
      console.log('[DEPLOY-API] ✅ Deployment saved to database successfully:', insertedData);
      
      // Verify we can fetch it back
      const { data: verifyData, error: verifyError } = await supabase
        .from('deployments')
        .select('*')
        .eq('project_name', projectName)
        .eq('user_id', user.id)
        .order('deployed_at', { ascending: false })
        .limit(1);
      
      if (verifyError) {
        console.error('[DEPLOY-API] ⚠️ Could not verify deployment was saved:', verifyError);
      } else {
        console.log('[DEPLOY-API] ✅ Verified deployment can be fetched:', {
          count: verifyData?.length || 0,
          url: verifyData?.[0]?.url,
        });
      }
    }
    
    return Response.json({
      success: true,
      deploymentType,
      platform,
      url: deploymentData.url,
      ...(deploymentType === 'backend' ? {
        serviceId: deploymentResult.serviceId,
        repoUrl: deploymentResult.repoUrl,
        githubRepo: deploymentResult.repoUrl,
      } : platform === 'vercel' ? {
        deploymentId: deploymentResult.deploymentId,
        projectName: deploymentData.vercel_project_name,
      } : {
        deploymentId: deploymentResult.deploymentId,
        siteId: deploymentResult.siteId,
      }),
    });
  } catch (error) {
    console.error('[DEPLOY-API] Unexpected error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
