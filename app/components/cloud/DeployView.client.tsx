/**
 * Deploy View Component
 * Manages app deployments with a nice GUI
 */

import { useState, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { cloudStore } from '~/lib/stores/cloud';
import { exportFiles, replaceFilePlaceholders, fileContentToString } from '~/lib/utils/file-export';
import { addToast } from '~/lib/stores/toast';
import { CustomDomainManager } from './CustomDomainManager';

interface Deployment {
  id: string;
  project_name: string;
  url: string;
  status: string;
  deployed_at: string;
  custom_domain?: string;
  platform?: string;
  vercel_project_name?: string;
}

export function DeployView() {
  const { currentProject } = useStore(cloudStore);
  const [deploying, setDeploying] = useState(false);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deploymentType] = useState<'serverless'>('serverless');
  const [platform] = useState<'vercel'>('vercel');
  const [currentBoltProjectId, setCurrentBoltProjectId] = useState<string | undefined>(undefined);

  // Track current project ID
  useEffect(() => {
    const updateProjectId = async () => {
      const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
      const boltProjectId = currentProjectId.get();
      setCurrentBoltProjectId(boltProjectId);
    };
    
    updateProjectId();
    
    // Poll for project ID changes every 2 seconds
    const interval = setInterval(updateProjectId, 2000);
    return () => clearInterval(interval);
  }, []);

  // Fetch deployments when project ID changes
  useEffect(() => {
    if (currentBoltProjectId) {
      console.log('[DEPLOY-VIEW] Project ID changed, fetching deployments:', currentBoltProjectId);
      fetchDeployments();
    }
  }, [currentBoltProjectId]);

  const fetchDeployments = async () => {
    try {
      setLoading(true);
      
      if (!currentBoltProjectId) {
        console.log('[DEPLOY-VIEW] No Bolt project ID available yet');
        setLoading(false);
        return;
      }
      
      console.log('[DEPLOY-VIEW] Fetching deployments for project:', currentBoltProjectId);
      
      const response = await fetch(`/api/deployments?projectId=${currentBoltProjectId}`);
      
      if (!response.ok) {
        console.error('[DEPLOY-VIEW] Failed to fetch deployments:', response.status, response.statusText);
        setLoading(false);
        return;
      }
      
      const data: any = await response.json();
      console.log('[DEPLOY-VIEW] Fetched deployments:', data.deployments?.length || 0, 'deployments');
      
      if (data.deployments && data.deployments.length > 0) {
        console.log('[DEPLOY-VIEW] Latest deployment:', {
          url: data.deployments[0].url,
          status: data.deployments[0].status,
          platform: data.deployments[0].platform,
        });
      }
      
      setDeployments(data.deployments || []);
    } catch (err) {
      console.error('[DEPLOY-VIEW] Failed to fetch deployments:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePromoteToProduction = async (deployment: Deployment) => {
    if (!deployment.vercel_project_name) {
      addToast({ type: 'error', message: 'Cannot promote: missing project name' });
      return;
    }

    // Use the stored vercel_deployment_id from database
    const deploymentId = (deployment as any).vercel_deployment_id;
    
    if (!deploymentId) {
      addToast({ type: 'error', message: 'Cannot promote: missing deployment ID' });
      return;
    }

    try {
      console.log('[DEPLOY-VIEW] Promoting deployment:', deploymentId);
      addToast({ type: 'info', message: 'Promoting deployment to production...' });

      const response = await fetch('/api/deployments/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deploymentId,
          projectName: deployment.vercel_project_name,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to promote deployment');
      }

      addToast({ type: 'success', message: 'Deployment promoted to production!' });
      
      // Refresh deployments list
      await fetchDeployments();
    } catch (err) {
      console.error('[DEPLOY-VIEW] Failed to promote:', err);
      addToast({ 
        type: 'error', 
        message: err instanceof Error ? err.message : 'Failed to promote deployment' 
      });
    }
  };

  const handleDeploy = async () => {
    setDeploying(true);
    setError(null);

    try {
      console.log('[DEPLOY-VIEW] Starting deployment...');

      // Get current Bolt project ID from chat history
      const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
      const boltProjectId = currentProjectId.get();
      
      if (!boltProjectId) {
        throw new Error('No project selected');
      }

      console.log('[DEPLOY-VIEW] Exporting files...');

      // Export files
      // - Serverless (Vercel): export source files (Vercel will build)
      // - Backend (Render): export source files (Render will build)
      const shouldBuild = false;
      console.log('[DEPLOY-VIEW] Exporting files from Sandpack...');
      
      // Export files from Sandpack
      const exportedFilesMap = await exportFiles();
      const exportedFiles = Object.entries(exportedFilesMap)
        .filter(([_, entry]) => entry && entry.type === 'file' && entry.content)
        .map(([path, entry]) => ({
          path: path.startsWith('/') ? path.slice(1) : path,
          content: entry.content || '',
        }));
      
      console.log(`[DEPLOY-VIEW] Exported ${exportedFiles.length} files`);

      if (exportedFiles.length === 0) {
        throw new Error('No files to deploy. Please generate an app first.');
      }

      // Check for .env.local file and show info
      const hasEnvFile = exportedFiles.some(file => file.path === '.env.local' || file.path === '/.env.local');
      if (hasEnvFile && platform === 'vercel') {
        console.log('[DEPLOY-VIEW] ✅ Found .env.local file - environment variables will be automatically set on Vercel');
      }

      // Replace placeholders
      const replacements: Record<string, string> = {};
      if (currentProject) {
        replacements['PROJECT_ID'] = currentProject;
      }

      // Apply replacements to files
      const files = exportedFiles.map(file => ({
        path: file.path,
        content: replaceFilePlaceholders(file.content, replacements),
      }));

      console.log('[DEPLOY-VIEW] Deploying...');

      // Deploy
      const response = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: boltProjectId,
          projectName: boltProjectId,
          files,
          cloudProjectId: currentProject,
          deploymentType,
          platform,
        }),
      });

      const result: any = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Deployment failed');
      }

      console.log('[DEPLOY-VIEW] Deployment successful!', result.url);

      // Wait a moment for database to update
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Refresh deployments list
      await fetchDeployments();

      // Show success message
      const envMessage = hasEnvFile ? ' Environment variables from .env.local have been automatically configured.' : '';
      addToast(`🎉 Deployed to Vercel! Your app is live at ${result.url}.${envMessage}`, 'success', 6000);
    } catch (err) {
      console.error('[DEPLOY-VIEW] Deployment error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
    } finally {
      setDeploying(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addToast('✅ URL copied to clipboard!', 'success', 2000);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  // Always show full deployment UI with history
  // Deployment history works with or without cloud project (uses Bolt project ID)
  return (
    <div className="h-full w-full overflow-y-auto bg-bolt-elements-background-depth-1">
      {/* Header */}
      <div className="border-b border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold text-bolt-elements-textPrimary mb-2">
                Deploy Your App
              </h1>
              <p className="text-bolt-elements-textSecondary">
                Deploy your app to Vercel with one click
              </p>
            </div>
            <button
              onClick={fetchDeployments}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-all"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.7)',
              }}
              onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              title="Refresh deployments"
            >
              <div className={loading ? 'i-ph:circle-notch animate-spin' : 'i-ph:arrow-clockwise'} />
            </button>
          </div>
          <button
            onClick={handleDeploy}
            disabled={deploying}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: deploying
                ? 'rgba(255,255,255,0.04)'
                : 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: 'white',
            }}
            onMouseEnter={(e) => { if (!deploying) e.currentTarget.style.filter = 'brightness(1.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.filter = ''; }}
          >
            <div className={deploying ? 'i-ph:circle-notch animate-spin' : 'i-ph:rocket-launch'} />
            {deploying ? 'Deploying...' : 'Deploy Now'}
          </button>
        </div>

        {/* Deployment Platform Info */}
        <div className="p-4 rounded-lg border-2 border-blue-500 bg-blue-500/10 mb-4">
          <div className="text-center">
            <div className="i-ph:lightning text-3xl text-bolt-elements-textPrimary mb-2" />
            <div className="font-semibold text-bolt-elements-textPrimary mb-1">Serverless Deployment</div>
            <div className="text-xs text-bolt-elements-textSecondary">Next.js, React, API Routes</div>
            <div className="text-xs text-blue-500 mt-1 font-medium">Powered by Vercel Edge Network</div>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-500 flex items-start gap-3">
            <div className="i-ph:warning-circle text-xl flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold mb-1">Deployment Failed</div>
              <div className="text-sm">{error}</div>
            </div>
          </div>
        )}

        {/* Live Link - Show latest successful deployment */}
        {!loading && deployments.length > 0 && deployments[0].status === 'success' && (
          <div className="mt-4 p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="i-ph:check-circle text-2xl text-green-500 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-bolt-elements-textPrimary mb-1">
                    🎉 Your App is Live!
                  </div>
                  <a
                    href={deployments[0].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-500 hover:text-blue-600 hover:underline flex items-center gap-1 truncate"
                  >
                    <span className="truncate">{deployments[0].url}</span>
                    <div className="i-ph:arrow-square-out flex-shrink-0" />
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={() => copyToClipboard(deployments[0].url)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-all"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                  title="Copy URL"
                >
                  <div className="i-ph:copy text-sm" />
                  Copy
                </button>
                <a
                  href={deployments[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold rounded-lg transition-all"
                  style={{
                    background: 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: 'white',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.filter = 'brightness(1.15)')}
                  onMouseLeave={(e) => (e.currentTarget.style.filter = '')}
                  title="Open in new tab"
                >
                  <div className="i-ph:arrow-square-out text-sm" />
                  Open
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Deployment Info Card */}
      <div className="p-6">
        <div className="bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg p-6 mb-6">
          <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-4 flex items-center gap-2">
            <div className="i-ph:info-duotone text-blue-500" />
            How It Works
          </h2>
          <div className="space-y-3 text-bolt-elements-textSecondary">
            <div className="flex items-start gap-3">
              <div className="i-ph:number-circle-one text-xl text-blue-500 flex-shrink-0" />
              <div>
                <div className="font-medium text-bolt-elements-textPrimary">Export Source Files</div>
                <div className="text-sm">We export your source code (Vercel will build)</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="i-ph:number-circle-two text-xl text-blue-500 flex-shrink-0" />
              <div>
                <div className="font-medium text-bolt-elements-textPrimary">Auto-Configure Environment</div>
                <div className="text-sm">Environment variables from .env.local are automatically set on Vercel</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="i-ph:number-circle-three text-xl text-blue-500 flex-shrink-0" />
              <div>
                <div className="font-medium text-bolt-elements-textPrimary">Deploy to Vercel</div>
                <div className="text-sm">Instant deployment with Edge Network and automatic HTTPS</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="i-ph:number-circle-four text-xl text-blue-500 flex-shrink-0" />
              <div>
                <div className="font-medium text-bolt-elements-textPrimary">Get Live URL</div>
                <div className="text-sm">Your serverless app is live in seconds with all env vars configured</div>
              </div>
            </div>
          </div>
        </div>

        {/* Custom Domain Manager - Always render */}
        <div className="mb-6">
          {!loading && deployments.length > 0 ? (
            <CustomDomainManager
              deploymentId={deployments[0].id}
              vercelProjectId={deployments[0].vercel_project_name || deployments[0].project_name}
              platform={deployments[0].platform || 'vercel'}
              projectName={deployments[0].project_name}
            />
          ) : (
            <div className="bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg overflow-hidden">
              <div className="p-4 border-b border-bolt-elements-borderColor">
                <h3 className="text-lg font-semibold text-bolt-elements-textPrimary flex items-center gap-2">
                  <div className="i-ph:globe-duotone text-blue-500" />
                  Custom Domains
                </h3>
              </div>
              <div className="p-8 text-center text-bolt-elements-textSecondary">
                {loading ? (
                  <>
                    <div className="i-ph:circle-notch animate-spin text-3xl mb-2" />
                    <div>Loading...</div>
                  </>
                ) : (
                  <>
                    <div className="i-ph:globe text-4xl mb-2" />
                    <div className="font-medium mb-1">No Deployments Yet</div>
                    <div className="text-sm">Deploy your app first to add custom domains</div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Deployments List */}
        <div className="bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg overflow-hidden">
          <div className="p-4 border-b border-bolt-elements-borderColor">
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary flex items-center gap-2">
              <div className="i-ph:clock-counter-clockwise-duotone" />
              Deployment History
            </h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-bolt-elements-textSecondary">
              <div className="i-ph:circle-notch animate-spin text-3xl mb-2" />
              <div>Loading deployments...</div>
            </div>
          ) : deployments.length === 0 ? (
            <div className="p-8 text-center text-bolt-elements-textSecondary">
              <div className="i-ph:rocket-launch text-4xl mb-2" />
              <div className="font-medium mb-1">No Deployments Yet</div>
              <div className="text-sm">Click "Deploy Now" to deploy your first app</div>
            </div>
          ) : (
            <div className="divide-y divide-bolt-elements-borderColor">
              {deployments.map((deployment) => (
                <div key={deployment.id} className="p-4 hover:bg-bolt-elements-background-depth-3 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-bolt-elements-textPrimary truncate">
                          {deployment.project_name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 text-xs rounded-full ${
                            deployment.status === 'success'
                              ? 'bg-green-500/20 text-green-500'
                              : deployment.status === 'deploying'
                              ? 'bg-blue-500/20 text-blue-500'
                              : 'bg-red-500/20 text-red-500'
                          }`}
                        >
                          {deployment.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-bolt-elements-textSecondary mb-2">
                        <div className="i-ph:clock" />
                        <span>{formatDate(deployment.deployed_at)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={deployment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-500 hover:text-blue-600 hover:underline flex items-center gap-1 truncate"
                        >
                          <div className="i-ph:arrow-square-out" />
                          <span className="truncate">{deployment.url}</span>
                        </a>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {deployment.platform === 'vercel' && deployment.vercel_project_name && (
                        <button
                          onClick={() => handlePromoteToProduction(deployment)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold rounded-lg transition-all"
                          style={{
                            background: 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: 'white',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.filter = 'brightness(1.15)')}
                          onMouseLeave={(e) => (e.currentTarget.style.filter = '')}
                          title="Promote to Production"
                        >
                          <div className="i-ph:arrow-up text-sm" />
                          Promote
                        </button>
                      )}
                      <button
                        onClick={() => copyToClipboard(deployment.url)}
                        className="flex items-center justify-center w-8 h-8 rounded-lg transition-all"
                        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
                        title="Copy URL"
                      >
                        <div className="i-ph:copy text-base" />
                      </button>
                      <a
                        href={deployment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-8 h-8 rounded-lg transition-all"
                        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
                        title="Open in new tab"
                      >
                        <div className="i-ph:arrow-square-out text-base" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
