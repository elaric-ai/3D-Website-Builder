/**
 * Dashboard Route
 * Shows welcome section and quick action cards
 */

import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData, Link } from '@remix-run/react';
import { requireAuth } from '~/lib/.server/auth.server';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import React from 'react';

export const meta: MetaFunction = () => {
  return [
    { title: 'Dashboard - Elaric AI' },
    { name: 'description', content: 'Your Elaric AI dashboard' }
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { user, headers } = await requireAuth(request, context.cloudflare.env);
  
  return json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.user_metadata?.full_name || null,
    },
  }, { headers });
}

export default function DashboardPage() {
  const { user } = useLoaderData<typeof loader>();
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  return (
    <div className="flex h-screen bg-bolt-elements-background-depth-1">
      {/* Desktop Sidebar - Always visible */}
      <div className="hidden md:block">
        <ClientOnly>{() => <Menu sticky={true} />}</ClientOnly>
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
          />
          {/* Sidebar */}
          <div className="fixed left-0 top-0 h-full w-[280px] z-50 md:hidden">
            <ClientOnly>{() => <Menu sticky={true} />}</ClientOnly>
          </div>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0" style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="px-3 sm:px-6 lg:px-8 py-2 sm:py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <button
                  onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                  className="md:hidden p-1.5 rounded-lg transition-colors"
                  style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)' }}
                  title="Toggle menu"
                >
                  <div className="i-ph:list text-lg" />
                </button>
                <Link to="/" className="text-lg font-semibold text-white hover:opacity-80 transition-opacity">Elaric</Link>
                <div className="i-ph:caret-right text-sm" style={{ color: 'rgba(255,255,255,0.3)' }} />
                <h1 className="text-base font-semibold" style={{ color: 'rgba(255,255,255,0.7)' }}>Dashboard</h1>
              </div>
              <div className="flex items-center gap-2">
                <Link to="/projects" className="px-3 py-1.5 text-sm rounded-lg transition-colors" style={{ color: 'rgba(255,255,255,0.6)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'white')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}
                >
                  Projects
                </Link>
                <Link to="/" className="px-3 py-1.5 text-sm font-semibold text-white rounded-lg transition-colors flex items-center gap-1.5"
                  style={{ backgroundColor: '#1A1A1A' }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
                >
                  <div className="i-ph:plus text-sm" />
                  New Chat
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto" style={{ background: '#080808' }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="mb-12">
              <h2 className="text-3xl font-bold text-white mb-1">
                Welcome back, {user.fullName || (user.email?.split('@')[0] || 'User')}!
              </h2>
              <p className="text-sm mb-8" style={{ color: 'rgba(255,255,255,0.45)' }}>
                Start building amazing projects with Elaric AI
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[
                  { to: '/', icon: 'i-ph:plus', title: 'New Chat', desc: 'Start a new conversation with Elaric AI and build something amazing' },
                  { to: '/projects', icon: 'i-ph:folder', title: 'My Projects', desc: 'View and manage all your projects in one place' },
                  { to: '/plans', icon: 'i-ph:crown', title: 'Upgrade Plan', desc: 'Unlock premium features and boost your productivity' },
                ].map(({ to, icon, title, desc }) => (
                  <Link key={to} to={to} className="group relative overflow-hidden rounded-2xl p-7 transition-all duration-300 hover:-translate-y-0.5"
                    style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)', border: '1px solid rgba(255,255,255,0.08)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)')}
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-white/3 to-transparent pointer-events-none" />
                    <div className="relative z-10">
                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4" style={{ background: 'rgba(255,255,255,0.08)' }}>
                        <div className={`${icon} text-xl text-white`} />
                      </div>
                      <h3 className="text-lg font-bold text-white mb-1.5">{title}</h3>
                      <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>{desc}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
