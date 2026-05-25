import { classNames } from '~/utils/classNames';
import type { CloudState } from '~/types/cloud';

interface CloudSidebarProps {
  activeTab: CloudState['activeTab'];
  onTabChange: (tab: CloudState['activeTab']) => void;
}

const tabs = [
  // Temporarily commented out - will be enabled later
  // { id: 'overview' as const, label: 'Overview', icon: 'i-ph:house-duotone' },
  // { id: 'database' as const, label: 'Database', icon: 'i-ph:database-duotone' },
  // { id: 'sql' as const, label: 'SQL Editor', icon: 'i-ph:code-duotone' },
  // { id: 'users' as const, label: 'Users', icon: 'i-ph:users-duotone' },
  // { id: 'storage' as const, label: 'Storage', icon: 'i-ph:folder-duotone' },
  // { id: 'logs' as const, label: 'Logs', icon: 'i-ph:list-bullets-duotone' },
  { id: 'deploy' as const, label: 'Deploy', icon: 'i-ph:rocket-launch-duotone' },
  { id: 'skills' as const, label: 'Skills', icon: 'i-ph:lightning-duotone' },
  { id: 'assets' as const, label: 'Assets', icon: 'i-ph:images-duotone' },
  { id: 'videos' as const, label: 'Video Assets', icon: 'i-ph:video-duotone' },
  { id: 'video-to-frames' as const, label: 'Video to Frames', icon: 'i-ph:film-strip-duotone' },
  { id: 'community-assets' as const, label: 'Community Assets', icon: 'i-ph:puzzle-piece-duotone' },
  // { id: 'settings' as const, label: 'Settings', icon: 'i-ph:gear-duotone' },
];

export function CloudSidebar({ activeTab, onTabChange }: CloudSidebarProps) {
  return (
    <div className="w-48 h-full border-r border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 flex flex-col">
      <div className="p-4 border-b border-bolt-elements-borderColor">
        <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">Cloud</h2>
      </div>
      <nav className="flex-1 p-2 overflow-y-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={classNames(
              'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
              activeTab === tab.id
                ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text'
                : 'bg-transparent text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-button-primary-background/10'
            )}
          >
            <div className={classNames(tab.icon, 'text-lg')} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
