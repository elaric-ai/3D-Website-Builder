/**
 * Deploy Button Component
 * Allows users to deploy their generated apps
 */

import { useState, useEffect } from 'react';
import { IconButton } from '~/components/ui/IconButton';
import { exportFiles, replaceFilePlaceholders, fileContentToString } from '~/lib/utils/file-export';
import { addToast } from '~/lib/stores/toast';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { cloudStore } from '~/lib/stores/cloud';

export function DeployButton() {
  const [deploying, setDeploying] = useState(false);
  const [deployedUrl, setDeployedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentBoltProjectId, setCurrentBoltProjectId] = useState<string | undefined>(undefined);
  
  // Track current project ID and fetch latest deployment
  useEffect(() => {
    const updateProjectAndFetchDeployment = async () => {
      const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
      const boltProjectId = currentProjectId.get();
      setCurrentBoltProjectId(boltProjectId);
      
      if (boltProjectId) {
        // Fetch latest deployment for this project
        try {
          const response = await fetch(`/api/deployments?projectId=${boltProjectId}`);
          if (response.ok) {
            const data = await response.json();
            if (data.deployments && data.deployments.length > 0 && data.deployments[0].status === 'success') {
              setDeployedUrl(data.deployments[0].url);
            }
          }
        } catch (err) {
          console.error('[DEPLOY-BUTTON] Failed to fetch deployment:', err);
        }
      }
    };
    
    updateProjectAndFetchDeployment();
    
    // Poll for project ID changes every 3 seconds
    const interval = setInterval(updateProjectAndFetchDeployment, 3000);
    return () => clearInterval(interval);
  }, []);
  
  const handleDeploy = async () => {
    setDeploying(true);
    setError(null);
    setDeployedUrl(null);
    
    try {
      console.log('[DEPLOY-BUTTON] Starting deployment...');
      
      // Get current Bolt project ID from chat history
      const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
      const boltProjectId = currentProjectId.get();
      
      if (!boltProjectId) {
        throw new Error('No project selected');
      }
      
      console.log('[DEPLOY-BUTTON] Exporting files from Sandpack...');
      
      // Export files from Sandpack
      const exportedFiles = await exportFiles();
      const fileCount = Object.keys(exportedFiles).length;
      console.log(`[DEPLOY-BUTTON] Exported ${fileCount} files`);
      
      if (fileCount === 0) {
        throw new Error('No files to deploy. Please generate an app first.');
      }
      
      // Get cloud project ID if app has database
      const cloudProjectId = cloudStore.get().currentProject;
      
      // Replace placeholders (like __PROJECT_ID__)
      const replacements: Record<string, string> = {};
      if (cloudProjectId) {
        replacements['PROJECT_ID'] = cloudProjectId;
        console.log('[DEPLOY-BUTTON] Replacing __PROJECT_ID__ with:', cloudProjectId);
      }
      
      // Convert files to array format for API
      const files = Object.entries(exportedFiles)
        .filter(([_, entry]) => entry && entry.type === 'file' && entry.content)
        .map(([path, entry]) => ({
          path: path.startsWith('/') ? path.slice(1) : path,
          content: replaceFilePlaceholders(entry.content || '', replacements),
        }));
      
      console.log('[DEPLOY-BUTTON] Deploying to Vercel...');
      
      // Deploy to Vercel
      const response = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: boltProjectId,
          projectName: boltProjectId,
          files,
          cloudProjectId,
          deploymentType: 'serverless',
          platform: 'vercel',
        }),
      });
      
      const result = await response.json();
      
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Deployment failed');
      }
      
      console.log('[DEPLOY-BUTTON] Deployment successful!', result.url);
      setDeployedUrl(result.url);
      
      // Wait a moment for database to update, then fetch latest deployment
      setTimeout(async () => {
        try {
          const response = await fetch(`/api/deployments?projectId=${boltProjectId}`);
          if (response.ok) {
            const data = await response.json();
            if (data.deployments && data.deployments.length > 0 && data.deployments[0].status === 'success') {
              setDeployedUrl(data.deployments[0].url);
              console.log('[DEPLOY-BUTTON] Refreshed deployment URL from database:', data.deployments[0].url);
            }
          }
        } catch (err) {
          console.error('[DEPLOY-BUTTON] Failed to refresh deployment:', err);
        }
      }, 2000);
      
      // Show success message
      addToast(`🎉 Deployed to Vercel! Your app is live at ${result.url}`, 'success', 5000);
    } catch (err) {
      console.error('[DEPLOY-BUTTON] Deployment error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
      addToast(`❌ Deployment failed: ${errorMessage}`, 'error', 4000);
    } finally {
      setDeploying(false);
    }
  };
  
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleDeploy}
        disabled={deploying}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: deploying
            ? 'rgba(255,255,255,0.04)'
            : 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          color: 'white',
        }}
        onMouseEnter={(e) => { if (!deploying) e.currentTarget.style.filter = 'brightness(1.15)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.filter = ''; }}
        title="Deploy to Vercel"
      >
        <div className={deploying ? 'i-ph:circle-notch animate-spin text-sm' : 'i-ph:rocket-launch text-sm'} />
        {deploying ? 'Deploying...' : 'Deploy'}
      </button>

      {deployedUrl && (
        <a
          href={deployedUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm font-medium px-2.5 py-1.5 rounded-lg transition-all"
          style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
          title="Open deployed app"
        >
          <span className="i-ph:arrow-square-out text-sm" />
          Live
        </a>
      )}

      {error && (
        <span className="text-xs text-red-400 flex items-center gap-1" title={error}>
          <span className="i-ph:warning-circle text-sm" /> Failed
        </span>
      )}
    </div>
  );
}
