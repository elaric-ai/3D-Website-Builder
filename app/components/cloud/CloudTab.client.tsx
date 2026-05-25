import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { cloudStore, setActiveTab, setCurrentProject, fetchProjectDetails, fetchProjects, fetchTables, fetchUsers, fetchBuckets, fetchLogs } from '~/lib/stores/cloud';
import { CloudSidebar } from './CloudSidebar';
// Temporarily commented out - will be enabled later
// import { OverviewView } from './OverviewView.client';
// import { DatabaseView } from './DatabaseView.client';
// import { SQLEditor } from './SQLEditor.client';
// import { UsersView } from './UsersView.client';
// import { StorageView } from './StorageView.client';
// import { LogsView } from './LogsView.client';
import { DeployView } from './DeployView.client';
import { SkillsView } from './SkillsView.client';
import { AssetsView } from './AssetsView.client';
import { VideoAssetsView } from './VideoAssetsView.client';
import { VideoToFramesView } from './VideoToFramesView.client';
import { CommunityAssetsView } from './CommunityAssetsView.client';
// import { SettingsView } from './SettingsView.client';
import { IconButton } from '~/components/ui/IconButton';
import { motion } from 'framer-motion';

interface CloudTabProps {
  projectId?: string;
}

export function CloudTab({ projectId }: CloudTabProps) {
  const { activeTab, currentProject, error } = useStore(cloudStore);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    if (projectId && projectId !== currentProject) {
      setCurrentProject(projectId);
      fetchProjectDetails(projectId);
      return;
    }
  }, [projectId, currentProject]);

  useEffect(() => {
    if (currentProject) {
      fetchTables(currentProject);
      fetchUsers(currentProject);
      fetchBuckets(currentProject);
      fetchLogs(currentProject);
    }
  }, [currentProject]);

  const renderView = () => {
    switch (activeTab) {
      // Temporarily commented out - will be enabled later
      // case 'overview':
      //   return <OverviewView />;
      // case 'database':
      //   return <DatabaseView />;
      // case 'sql':
      //   return <SQLEditor />;
      // case 'users':
      //   return <UsersView />;
      // case 'storage':
      //   return <StorageView />;
      // case 'logs':
      //   return <LogsView />;
      case 'deploy':
        return <DeployView />;
      case 'skills':
        return <SkillsView />;
      case 'assets':
        return <AssetsView />;
      case 'videos':
        return <VideoAssetsView />;
      case 'video-to-frames':
        return <VideoToFramesView />;
      case 'community-assets':
        return <CommunityAssetsView />;
      // case 'settings':
      //   return <SettingsView />;
      default:
        return <DeployView />; // Default to Deploy view
    }
  };

  // Deploy, Skills, Assets, Videos, Video-to-Frames, and Community Assets tabs don't require a cloud project
  if (!currentProject && (activeTab === 'deploy' || activeTab === 'skills' || activeTab === 'assets' || activeTab === 'videos' || activeTab === 'video-to-frames' || activeTab === 'community-assets')) {
    return (
      <div className="flex h-full bg-bolt-elements-background-depth-1">
        {/* Desktop Sidebar - Full height */}
        <div className="hidden md:block h-full">
          <CloudSidebar activeTab={activeTab} onTabChange={setActiveTab} />
        </div>
        
        {/* Desktop Content - Full width */}
        <div className="hidden md:flex flex-1 w-full overflow-hidden bg-bolt-elements-background-depth-1">
          {renderView()}
        </div>
        
        {/* Mobile Layout */}
        <div className="md:hidden w-full h-full flex flex-col relative">
          <div className="flex items-center gap-2 p-4 border-b border-bolt-elements-borderColor">
            <IconButton
              icon={mobileSidebarOpen ? 'i-ph:x' : 'i-ph:list'}
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              title={mobileSidebarOpen ? 'Close menu' : 'Open menu'}
            />
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">
              {activeTab === 'skills' ? 'Skills' : activeTab === 'assets' ? 'Assets' : activeTab === 'videos' ? 'Video Assets' : activeTab === 'video-to-frames' ? 'Video to Frames' : activeTab === 'community-assets' ? 'Community Assets' : 'Deploy'}
            </h2>
          </div>
          
          {/* Overlay Backdrop */}
          {mobileSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 z-40 md:hidden"
            />
          )}
          
          {/* Overlay Sidebar */}
          {mobileSidebarOpen && (
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2 }}
              className="fixed left-0 top-0 h-full w-48 z-41 md:hidden bg-bolt-elements-background-depth-2 border-r border-bolt-elements-borderColor overflow-y-auto"
            >
              <CloudSidebar activeTab={activeTab} onTabChange={(tab) => {
                setActiveTab(tab);
                setMobileSidebarOpen(false);
              }} />
            </motion.div>
          )}
          
          {/* Content */}
          <div className="flex-1 overflow-hidden">
            {renderView()}
          </div>
        </div>
      </div>
    );
  }

  if (!currentProject) {
    return (
      <div className="flex h-full bg-bolt-elements-background-depth-1">
        {/* Desktop Sidebar - Full height */}
        <div className="hidden md:block h-full">
          <CloudSidebar activeTab={activeTab} onTabChange={setActiveTab} />
        </div>
        
        {/* Desktop Content - Full width */}
        <div className="hidden md:flex flex-1 w-full items-center justify-center bg-bolt-elements-background-depth-1">
          <div className="text-center max-w-md px-6">
            <div className="i-ph:cloud-slash text-6xl text-bolt-elements-textTertiary mb-4" />
            <h2 className="text-xl font-semibold text-bolt-elements-textPrimary mb-2">No Project Selected</h2>
            <p className="text-bolt-elements-textSecondary mb-4">
              Enable cloud features by saying "add a database to my app"
            </p>
            <button
              onClick={async () => {
                const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
                const { initializeCloudProject } = await import('~/lib/stores/cloud');
                
                const boltProjectId = currentProjectId.get();
                if (boltProjectId) {
                  console.log('[CLOUD-TAB] Manual refresh for project:', boltProjectId);
                  initializeCloudProject(boltProjectId);
                } else {
                  console.log('[CLOUD-TAB] No Bolt project ID found');
                }
              }}
              className="px-4 py-2 bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text rounded-md hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>
        
        {/* Mobile Layout */}
        <div className="md:hidden w-full h-full flex flex-col relative">
          <div className="flex items-center gap-2 p-4 border-b border-bolt-elements-borderColor">
            <IconButton
              icon={mobileSidebarOpen ? 'i-ph:x' : 'i-ph:list'}
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              title={mobileSidebarOpen ? 'Close menu' : 'Open menu'}
            />
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">Cloud</h2>
          </div>
          
          {/* Overlay Backdrop */}
          {mobileSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 z-40 md:hidden"
            />
          )}
          
          {/* Overlay Sidebar */}
          {mobileSidebarOpen && (
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2 }}
              className="fixed left-0 top-0 h-full w-48 z-41 md:hidden bg-bolt-elements-background-depth-2 border-r border-bolt-elements-borderColor overflow-y-auto"
            >
              <CloudSidebar activeTab={activeTab} onTabChange={(tab) => {
                setActiveTab(tab);
                setMobileSidebarOpen(false);
              }} />
            </motion.div>
          )}
          
          {/* Content */}
          <div className="flex-1 flex items-center justify-center overflow-auto">
            <div className="text-center max-w-md px-6">
              <div className="i-ph:cloud-slash text-6xl text-bolt-elements-textTertiary mb-4" />
              <h2 className="text-xl font-semibold text-bolt-elements-textPrimary mb-2">No Project Selected</h2>
              <p className="text-bolt-elements-textSecondary mb-4">
                Enable cloud features by saying "add a database to my app"
              </p>
              <button
                onClick={async () => {
                  const { currentProjectId } = await import('~/lib/persistence/useChatHistory');
                  const { initializeCloudProject } = await import('~/lib/stores/cloud');
                  
                  const boltProjectId = currentProjectId.get();
                  if (boltProjectId) {
                    console.log('[CLOUD-TAB] Manual refresh for project:', boltProjectId);
                    initializeCloudProject(boltProjectId);
                  } else {
                    console.log('[CLOUD-TAB] No Bolt project ID found');
                  }
                }}
                className="px-4 py-2 bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text rounded-md hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
              >
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full bg-bolt-elements-background-depth-1">
      {/* Desktop Sidebar - Full height */}
      <div className="hidden md:block h-full">
        <CloudSidebar activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
      
      {/* Desktop Content - Full width */}
      <div className="hidden md:flex flex-1 w-full overflow-hidden bg-bolt-elements-background-depth-1">
        {error && (
          <div className="m-4 p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500">
            {error}
          </div>
        )}
        {renderView()}
      </div>
      
      {/* Mobile Layout */}
      <div className="md:hidden w-full h-full flex flex-col relative">
        <div className="flex items-center gap-2 p-4 border-b border-bolt-elements-borderColor">
          <IconButton
            icon={mobileSidebarOpen ? 'i-ph:x' : 'i-ph:list'}
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            title={mobileSidebarOpen ? 'Close menu' : 'Open menu'}
          />
          <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">Cloud</h2>
        </div>
        
        {/* Overlay Backdrop */}
        {mobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
          />
        )}
        
        {/* Overlay Sidebar */}
        {mobileSidebarOpen && (
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.2 }}
            className="fixed left-0 top-0 h-full w-48 z-41 md:hidden bg-bolt-elements-background-depth-2 border-r border-bolt-elements-borderColor overflow-y-auto"
          >
            <CloudSidebar activeTab={activeTab} onTabChange={(tab) => {
              setActiveTab(tab);
              setMobileSidebarOpen(false);
            }} />
          </motion.div>
        )}
        
        {/* Content */}
        <div className="flex-1 overflow-auto">
          {error && (
            <div className="m-4 p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500">
              {error}
            </div>
          )}
          {renderView()}
        </div>
      </div>
    </div>
  );
}
