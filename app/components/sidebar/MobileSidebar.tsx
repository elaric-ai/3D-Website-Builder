/**
 * Mobile Sidebar — Lovable-style full-screen slide-in panel
 * Shows project list with search, create new, and user profile pinned at bottom
 */
import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface Project {
  id: string;
  name: string;
  description?: string;
  thumbnail?: string;
  last_opened_at?: string;
  created_at?: string;
}

interface UserData {
  id: string;
  email: string;
  user_metadata?: {
    full_name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

interface MobileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  showLogo?: boolean;
}

function timeAgo(dateStr?: string): string {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} minutes ago`;
  if (hours < 24) return `${hours} hours ago`;
  if (days < 7) return `${days} days ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const MobileSidebar = ({ isOpen, onClose }: MobileSidebarProps) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [user, setUser] = useState<UserData | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [imageError, setImageError] = useState(false);

  // Lock body scroll when open
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  // Load data when opened
  const loadData = useCallback(() => {
    fetch('/api/auth/user')
      .then(r => r.json())
      .then((d: any) => { if (d.user) setUser(d.user); })
      .catch(() => {});

    fetch('/api/chat/projects')
      .then(r => r.json())
      .then((d: any) => {
        if (d.success && d.projects) {
          setProjects(d.projects.map((p: any) => ({
            id: p.id,
            name: p.name || p.description || 'Untitled',
            description: p.description,
            thumbnail: p.thumbnail_url,
            last_opened_at: p.last_opened_at,
            created_at: p.created_at,
          })));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isOpen) loadData();
  }, [isOpen, loadData]);

  const filtered = searchQuery
    ? projects.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : projects;

  const fullName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'My Account';
  const avatarUrl = user?.user_metadata?.picture || user?.user_metadata?.avatar_url;
  const initials = fullName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 md:hidden"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          />

          {/* Panel */}
          <motion.div
            key="panel"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="fixed left-0 top-0 h-full z-[51] md:hidden flex flex-col"
            style={{
              width: 'min(85vw, 340px)',
              backgroundColor: '#0a0a0f',
              borderRight: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-4 flex-shrink-0"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center gap-3">
                <button
                  onClick={onClose}
                  className="w-9 h-9 rounded-full flex items-center justify-center transition-colors"
                  style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                  aria-label="Close"
                >
                  <div className="i-ph:x text-base text-white" />
                </button>
              </div>
              <a
                href="/"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-sm font-semibold transition-colors"
                style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: 'white' }}
              >
                + New project
              </a>
            </div>

            {/* Search */}
            <div className="px-4 py-3 flex-shrink-0">
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                style={{ backgroundColor: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
                <div className="i-ph:magnifying-glass text-base flex-shrink-0" style={{ color: 'rgba(255,255,255,0.4)' }} />
                <input
                  type="text"
                  placeholder="Search projects..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="flex-1 bg-transparent border-none outline-none text-sm"
                  style={{ color: 'white' }}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-white/40 hover:text-white/70">
                    <div className="i-ph:x text-sm" />
                  </button>
                )}
              </div>
            </div>

            {/* Project list */}
            <div className="flex-1 overflow-y-auto px-2">
              {/* Create new */}
              <a
                href="/"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-3.5 rounded-xl mb-1 transition-colors"
                style={{ color: 'rgba(255,255,255,0.7)' }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}>
                  <div className="i-ph:plus text-lg text-white" />
                </div>
                <span className="font-semibold text-sm text-white">Create new project</span>
              </a>

              {/* Divider */}
              {filtered.length > 0 && (
                <div className="px-3 py-2">
                  <p className="text-xs font-medium uppercase tracking-wider"
                    style={{ color: 'rgba(255,255,255,0.25)' }}>
                    Recent projects
                  </p>
                </div>
              )}

              {/* Projects */}
              {filtered.map(project => (
                <a
                  key={project.id}
                  href={`/chat/${project.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl mb-0.5 transition-colors"
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  {/* Thumbnail */}
                  <div className="w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                    {project.thumbnail ? (
                      <img src={project.thumbnail} alt={project.name}
                        className="w-full h-full object-cover" />
                    ) : (
                      <div className="i-ph:globe text-lg" style={{ color: 'rgba(255,255,255,0.3)' }} />
                    )}
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-white truncate">{project.name}</div>
                    <div className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      {timeAgo(project.last_opened_at || project.created_at)}
                    </div>
                  </div>
                </a>
              ))}

              {filtered.length === 0 && searchQuery && (
                <div className="px-3 py-8 text-center text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>
                  No projects found
                </div>
              )}

              {filtered.length === 0 && !searchQuery && (
                <div className="px-3 py-8 text-center text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>
                  No projects yet
                </div>
              )}
            </div>

            {/* User profile — pinned at bottom */}
            {user && (
              <div className="flex-shrink-0 px-4 py-4"
                style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="flex items-center gap-3">
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: '#6d28d9' }}>
                    {avatarUrl && !imageError ? (
                      <img
                        src={`/api/proxy-image?url=${encodeURIComponent(avatarUrl)}`}
                        alt={fullName}
                        className="w-full h-full object-cover"
                        onError={() => setImageError(true)}
                      />
                    ) : (
                      <span className="text-sm font-semibold text-white">{initials}</span>
                    )}
                  </div>
                  {/* Name + email */}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{fullName}</div>
                    <div className="text-xs truncate" style={{ color: 'rgba(255,255,255,0.4)' }}>
                      {user.email}
                    </div>
                  </div>
                  {/* Sign out */}
                  <form method="post" action="/auth/sign-out">
                    <button
                      type="submit"
                      className="w-9 h-9 rounded-full flex items-center justify-center transition-colors flex-shrink-0"
                      style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
                      title="Sign out"
                      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.15)')}
                      onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)')}
                    >
                      <div className="i-ph:sign-out text-base" style={{ color: 'rgba(255,255,255,0.5)' }} />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
