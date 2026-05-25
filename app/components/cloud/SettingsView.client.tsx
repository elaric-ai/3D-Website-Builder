import { useStore } from '@nanostores/react';
import { useState } from 'react';
import { currentProjectDetails, fetchProjectDetails } from '~/lib/stores/cloud';

export function SettingsView() {
  const project = useStore(currentProjectDetails);
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [serviceRoleKey, setServiceRoleKey] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [setupSQL, setSetupSQL] = useState<string | null>(null);

  const handleConnect = async () => {
    if (!project || !supabaseUrl || !serviceRoleKey) return;

    setIsConnecting(true);
    setMessage(null);

    try {
      const response = await fetch('/api/cloud/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          action: 'connect',
          supabaseUrl,
          serviceRoleKey,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ type: 'success', text: 'External Supabase connected successfully!' });
        if (data.data?.setupSQL) {
          setSetupSQL(data.data.setupSQL);
        }
        setSupabaseUrl('');
        setServiceRoleKey('');
        await fetchProjectDetails(project.id);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to connect' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Connection failed' });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!project || !confirm('Switch back to default cloud mode?')) return;

    setIsConnecting(true);
    setMessage(null);

    try {
      const response = await fetch('/api/cloud/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          action: 'disconnect',
        }),
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ type: 'success', text: 'Switched to default cloud mode' });
        await fetchProjectDetails(project.id);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to disconnect' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Disconnect failed' });
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="p-6 w-full">
      <div className="max-w-4xl">
        <h2 className="text-xl font-bold text-bolt-elements-textPrimary mb-6">Cloud Settings</h2>

      {/* Current Mode */}
      <div className="mb-8 p-4 bg-bolt-elements-background-depth-3 rounded-lg border border-bolt-elements-borderColor">
        <h3 className="font-semibold text-bolt-elements-textPrimary mb-2">Current Mode</h3>
        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-sm ${project?.cloudMode === 'external' ? 'bg-purple-500/20 text-purple-500' : 'bg-blue-500/20 text-blue-500'}`}>
            {project?.cloudMode === 'external' ? 'External Supabase' : 'Default Cloud'}
          </span>
          {project?.cloudMode === 'external' && project.supabaseUrl && (
            <span className="text-sm text-bolt-elements-textSecondary">
              Connected to: {project.supabaseUrl}
            </span>
          )}
        </div>
      </div>

      {/* Connect External Supabase */}
      {project?.cloudMode === 'default' ? (
        <div className="p-6 bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor">
          <h3 className="font-semibold text-bolt-elements-textPrimary mb-4">Connect External Supabase</h3>
          <p className="text-sm text-bolt-elements-textSecondary mb-4">
            Connect your own Supabase project to use your own database, storage, and authentication.
          </p>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-bolt-elements-textSecondary mb-2">
                Supabase URL
              </label>
              <input
                type="url"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                placeholder="https://your-project.supabase.co"
                className="w-full px-3 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-bolt-elements-textSecondary mb-2">
                Service Role Key
              </label>
              <input
                type="password"
                value={serviceRoleKey}
                onChange={(e) => setServiceRoleKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="w-full px-3 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary font-mono text-sm"
              />
              <p className="text-xs text-bolt-elements-textTertiary mt-1">
                Find this in your Supabase project settings under API
              </p>
            </div>

            {message && (
              <div className={`p-3 rounded-md ${message.type === 'success' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                {message.text}
              </div>
            )}

            {setupSQL && (
              <div className="p-4 bg-bolt-elements-background-depth-3 rounded-md border border-bolt-elements-borderColor">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="font-semibold text-bolt-elements-textPrimary text-sm">Setup Required</h4>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(setupSQL);
                      alert('SQL copied to clipboard!');
                    }}
                    className="text-xs px-2.5 py-1 rounded-md transition-all font-medium"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                  >
                    Copy SQL
                  </button>
                </div>
                <p className="text-xs text-bolt-elements-textSecondary mb-2">
                  Run this SQL in your Supabase SQL Editor to enable all features:
                </p>
                <pre className="text-xs bg-bolt-elements-background-depth-1 p-3 rounded overflow-auto max-h-48 text-bolt-elements-textSecondary font-mono">
                  {setupSQL}
                </pre>
              </div>
            )}

            <button
              onClick={handleConnect}
              disabled={!supabaseUrl || !serviceRoleKey || isConnecting}
              className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: 'white',
              }}
              onMouseEnter={(e) => { if (!isConnecting) e.currentTarget.style.filter = 'brightness(1.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.filter = ''; }}
            >
              {isConnecting ? 'Connecting...' : 'Connect Supabase'}
            </button>
          </div>
        </div>
      ) : (
        <div className="p-6 bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor">
          <h3 className="font-semibold text-bolt-elements-textPrimary mb-4">External Supabase Connected</h3>
          <p className="text-sm text-bolt-elements-textSecondary mb-4">
            You are currently using your own Supabase project. All data is stored in your Supabase instance.
          </p>

          {message && (
            <div className={`p-3 rounded-md mb-4 ${message.type === 'success' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
              {message.text}
            </div>
          )}

          <button
            onClick={handleDisconnect}
            disabled={isConnecting}
            className="px-4 py-2.5 text-sm font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}
            onMouseEnter={(e) => { if (!isConnecting) { e.currentTarget.style.background = 'rgba(239,68,68,0.25)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.5)'; } }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.3)'; }}
          >
            {isConnecting ? 'Disconnecting...' : 'Disconnect & Use Default Cloud'}
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
