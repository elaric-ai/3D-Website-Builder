import { useStore } from '@nanostores/react';
import { cloudStore, currentProjectDetails, setActiveTab } from '~/lib/stores/cloud';

export function OverviewView() {
  const { tables, users, buckets, logs } = useStore(cloudStore);
  const project = useStore(currentProjectDetails);

  const stats = [
    { label: 'Tables', value: tables.length, icon: 'i-ph:table', color: 'text-blue-500' },
    { label: 'Users', value: users.length, icon: 'i-ph:users', color: 'text-green-500' },
    { label: 'Buckets', value: buckets.length, icon: 'i-ph:folder', color: 'text-purple-500' },
    { label: 'Logs', value: logs.length, icon: 'i-ph:list-bullets', color: 'text-orange-500' },
  ];

  return (
    <div className="p-6 w-full">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-bolt-elements-textPrimary mb-2">
          {project?.name || 'Cloud Overview'}
        </h1>
        <p className="text-bolt-elements-textSecondary">
          Mode: <span className="font-medium">{project?.cloudMode === 'external' ? 'External Supabase' : 'Default Cloud'}</span>
        </p>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-bolt-elements-background-depth-3 rounded-lg p-4 border border-bolt-elements-borderColor"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-bolt-elements-textSecondary text-sm">{stat.label}</span>
              <div className={`${stat.icon} text-xl ${stat.color}`} />
            </div>
            <div className="text-3xl font-bold text-bolt-elements-textPrimary">{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="bg-bolt-elements-background-depth-3 rounded-lg p-6 border border-bolt-elements-borderColor">
        <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-3">
          {[
            { tab: 'database', icon: 'i-ph:database', color: '#3b82f6', label: 'Create Table', desc: 'Add a new database table' },
            { tab: 'users',    icon: 'i-ph:user-plus', color: '#22c55e', label: 'Add User',     desc: 'Create a new user account' },
            { tab: 'storage',  icon: 'i-ph:folder-plus', color: '#a855f7', label: 'New Bucket', desc: 'Create a storage bucket' },
            { tab: 'sql',      icon: 'i-ph:code', color: '#f97316', label: 'Run SQL',       desc: 'Execute SQL queries' },
          ].map(({ tab, icon, color, label, desc }) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className="p-4 rounded-xl text-left transition-all"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.13)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'; }}
            >
              <div className={`${icon} text-2xl mb-2`} style={{ color }} />
              <h3 className="font-semibold text-bolt-elements-textPrimary mb-0.5 text-sm">{label}</h3>
              <p className="text-xs text-bolt-elements-textSecondary">{desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
