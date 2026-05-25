import { motion, type Variants } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '@nanostores/react';
import { toast } from 'react-toastify';
import { Dialog, DialogButton, DialogDescription, DialogRoot, DialogTitle } from '~/components/ui/Dialog';
import { IconButton } from '~/components/ui/IconButton';
import { chatId, type ChatHistoryItem } from '~/lib/persistence';
import { themeStore } from '~/lib/stores/theme';
import { cubicEasingFn } from '~/utils/easings';
import { logger } from '~/utils/logger';
import { HistoryItem } from './HistoryItem';
import { binDates } from './date-binning';

const menuVariants = {
  closed: {
    opacity: 0,
    visibility: 'hidden',
    left: '-150px',
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
  open: {
    opacity: 1,
    visibility: 'initial',
    left: 0,
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
} satisfies Variants;

type DialogContent = { type: 'delete'; item: ChatHistoryItem } | null;

interface MenuProps {
  sticky?: boolean;
  showLogo?: boolean;
}

export function Menu({ sticky = false, showLogo = true }: MenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const theme = useStore(themeStore);
  const isDarkTheme = theme === 'dark';
  const [list, setList] = useState<ChatHistoryItem[]>([]);
  const [open, setOpen] = useState(false);
  const [dialogContent, setDialogContent] = useState<DialogContent>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [recentsExpanded, setRecentsExpanded] = useState(false);

  // Initialize collapsed state from localStorage after mount
  useEffect(() => {
    setMounted(true);
    if (sticky && typeof window !== 'undefined') {
      const saved = localStorage.getItem('sidebar-collapsed');
      if (saved === 'true') {
        setCollapsed(true);
      }
    }
  }, [sticky]);

  // Save collapsed state to localStorage when it changes
  useEffect(() => {
    if (mounted && sticky && typeof window !== 'undefined') {
      localStorage.setItem('sidebar-collapsed', String(collapsed));
    }
  }, [collapsed, sticky, mounted]);

  const loadEntries = useCallback(() => {
    // Fetch projects from API
    fetch('/api/chat/projects')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.projects) {
          // Convert projects to ChatHistoryItem format
          const items: ChatHistoryItem[] = data.projects.map((project: any) => ({
            id: project.id,
            urlId: project.id,
            description: project.name || project.description || 'Untitled Chat',
            messages: [],
            timestamp: project.last_opened_at || project.created_at,
          }));
          setList(items);
        }
      })
      .catch((error) => {
        console.error('Failed to load chat history:', error);
        // Don't show error toast if user is not logged in
        if (error.message !== 'Unauthorized') {
          toast.error('Failed to load chat history');
        }
      });
  }, []);

  const deleteItem = useCallback((event: React.UIEvent, item: ChatHistoryItem) => {
    event.preventDefault();

    // Delete project via API
    fetch('/api/chat/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: item.id }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          loadEntries();

          if (chatId.get() === item.id) {
            // hard page navigation to clear the stores
            window.location.pathname = '/';
          }
        } else {
          throw new Error(data.error || 'Failed to delete');
        }
      })
      .catch((error) => {
        toast.error('Failed to delete conversation');
        logger.error(error);
      });
  }, [loadEntries]);

  const closeDialog = () => {
    setDialogContent(null);
  };

  const filteredList = searchQuery
    ? list.filter(item => item.description.toLowerCase().includes(searchQuery.toLowerCase()))
    : list;

  const recentProjects = filteredList.slice(0, 5);

  useEffect(() => {
    if (open) {
      loadEntries();
    }
  }, [open]);

  // Load entries on mount for sticky mode
  useEffect(() => {
    if (sticky) {
      loadEntries();
    }
  }, [sticky, loadEntries]);

  // Only add hover behavior if not sticky
  useEffect(() => {
    if (sticky) return;

    const enterThreshold = 3; // Reduced from 40px to 3px to avoid accidental opening
    const exitThreshold = 40;

    function onMouseMove(event: MouseEvent) {
      if (event.pageX < enterThreshold) {
        setOpen(true);
      }

      if (menuRef.current && event.clientX > menuRef.current.getBoundingClientRect().right + exitThreshold) {
        setOpen(false);
      }
    }

    window.addEventListener('mousemove', onMouseMove);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [sticky]);

  return sticky ? (
    <div
      ref={menuRef}
      className={`flex flex-col side-menu h-full border-r text-sm flex-shrink-0 transition-all duration-200 ${
        collapsed ? 'w-[60px]' : 'w-[280px]'
      }`}
      style={{ background: '#0a0a0a', borderColor: 'rgba(255,255,255,0.07)' }}
    >
      <div className="flex items-center justify-between h-[var(--header-height)] px-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
        {!collapsed && showLogo && (
          <a href="/" className="flex items-center">
            <img
              src="/elariclogo.png"
              alt="Elaric Logo"
              className="h-14 w-auto object-contain transition-opacity duration-300"
              style={{ transform: 'scale(1.5)', transformOrigin: 'left center' }}
            />
          </a>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-2 rounded-lg transition-colors"
          style={{ background: 'transparent', color: 'rgba(255,255,255,0.4)' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <div className={`text-lg ${collapsed ? 'i-ph:caret-right' : 'i-ph:caret-left'}`} />
        </button>
      </div>

      <div className="flex-1 flex flex-col h-full w-full overflow-hidden">
        {/* New Chat Button */}
        <div className="p-3 space-y-1.5">
          <a
            href="/dashboard"
            className={`flex gap-2.5 items-center rounded-lg px-3 py-2.5 transition-colors font-medium text-sm ${collapsed ? 'justify-center' : ''}`}
            style={{ backgroundColor: '#1A1A1A', color: 'white' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
            title="Dashboard"
          >
            <span className="i-ph:squares-four text-base flex-shrink-0" />
            {!collapsed && 'Dashboard'}
          </a>
          <a
            href="/"
            className={`flex gap-2.5 items-center rounded-lg px-3 py-2.5 transition-colors font-medium text-sm ${collapsed ? 'justify-center' : ''}`}
            style={{ backgroundColor: '#1A1A1A', color: 'white' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
            title="Home"
          >
            <span className="i-ph:house text-base flex-shrink-0" />
            {!collapsed && 'Home'}
          </a>
        </div>

        {/* Search */}
        {!collapsed && (
          <div className="px-3 pb-3">
            <div className="flex gap-2 items-center px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <span className="i-ph:magnifying-glass text-base flex-shrink-0" style={{ color: 'rgba(255,255,255,0.35)' }} />
              <input
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent border-none outline-none text-sm"
                style={{ color: 'white' }}
              />
            </div>
          </div>
        )}

        {/* Nav Items */}
        <div className="flex-1 overflow-y-auto px-3 space-y-0.5">
          {!collapsed && (
            <p className="text-xs font-medium uppercase tracking-wider px-2 py-2" style={{ color: 'rgba(255,255,255,0.25)' }}>
              Projects
            </p>
          )}

          {/* Recents */}
          {!collapsed && (
            <div className="mb-1">
              <button
                onClick={() => setRecentsExpanded(!recentsExpanded)}
                className="flex gap-2.5 items-center w-full px-2 py-2 rounded-lg transition-colors text-sm"
                style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
              >
                <span className="i-ph:clock text-base flex-shrink-0" />
                <span className="font-medium flex-1 text-left">Recents</span>
                <span className={`i-ph:caret-down text-xs transition-transform ${recentsExpanded ? 'rotate-180' : ''}`} />
              </button>
              {recentsExpanded && (
                <div className="pl-8 mt-1 space-y-0.5">
                  {recentProjects.length === 0 ? (
                    <div className="text-xs py-2 px-2" style={{ color: 'rgba(255,255,255,0.25)' }}>No recent projects</div>
                  ) : (
                    recentProjects.map((item) => (
                      <a
                        key={item.id}
                        href={`/chat/${item.urlId || item.id}`}
                        className="block text-sm py-1.5 px-2 rounded truncate transition-colors"
                        style={{ color: 'rgba(255,255,255,0.45)' }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.85)')}
                        onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.45)')}
                      >
                        {item.description}
                      </a>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {[
            { href: '/projects', icon: 'i-ph:grid-four', label: 'All Projects' },
            { href: '/profile', icon: 'i-ph:user-circle', label: 'Profile' },
            { href: '/plans', icon: 'i-ph:credit-card', label: 'Plans & Credits' },
          ].map(({ href, icon, label }) => (
            <a
              key={href}
              href={href}
              className={`flex gap-2.5 items-center px-2 py-2 rounded-lg transition-colors text-sm ${collapsed ? 'justify-center' : ''}`}
              style={{ color: 'rgba(255,255,255,0.5)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
              title={label}
            >
              <span className={`${icon} text-base flex-shrink-0`} />
              {!collapsed && <span className="font-medium">{label}</span>}
            </a>
          ))}
        </div>
      </div>

      <DialogRoot open={dialogContent !== null}>
        <Dialog onBackdrop={closeDialog} onClose={closeDialog}>
          {dialogContent?.type === 'delete' && (
            <>
              <DialogTitle>Delete Chat?</DialogTitle>
              <DialogDescription asChild>
                <div>
                  <p>You are about to delete <strong>{dialogContent.item.description}</strong>.</p>
                  <p className="mt-1">Are you sure you want to delete this chat?</p>
                </div>
              </DialogDescription>
              <div className="px-5 pb-4 bg-bolt-elements-background-depth-2 flex gap-2 justify-end">
                <DialogButton type="secondary" onClick={closeDialog}>Cancel</DialogButton>
                <DialogButton type="danger" onClick={(event) => { deleteItem(event, dialogContent.item); closeDialog(); }}>Delete</DialogButton>
              </div>
            </>
          )}
        </Dialog>
      </DialogRoot>
    </div>
  ) : (
    <motion.div
      ref={menuRef}
      initial="closed"
      animate={open ? 'open' : 'closed'}
      variants={menuVariants}
      className="flex flex-col side-menu fixed top-0 w-[280px] h-full z-sidebar shadow-2xl text-sm"
      style={{ background: '#0a0a0a', borderRight: '1px solid rgba(255,255,255,0.07)' }}
    >
      <div className="flex items-center justify-center h-[var(--header-height)]" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
        {showLogo && (
          <a href="/" className="flex items-center">
            <img src="/elariclogo.png" alt="Elaric Logo" className="h-12 w-auto object-contain" />
          </a>
        )}
      </div>

      <div className="flex-1 flex flex-col h-full w-full overflow-hidden">
        <div className="p-3 space-y-1.5">
          <a
            href="/dashboard"
            className="flex gap-2.5 items-center rounded-lg px-3 py-2.5 transition-colors font-medium text-sm"
            style={{ backgroundColor: '#1A1A1A', color: 'white' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
          >
            <span className="i-ph:squares-four text-base" />
            Dashboard
          </a>
          <a
            href="/"
            className="flex gap-2.5 items-center rounded-lg px-3 py-2.5 transition-colors font-medium text-sm"
            style={{ backgroundColor: '#1A1A1A', color: 'white' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
          >
            <span className="i-ph:house text-base" />
            Home
          </a>
        </div>

        <div className="px-3 pb-3">
          <div className="flex gap-2 items-center px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <span className="i-ph:magnifying-glass text-base" style={{ color: 'rgba(255,255,255,0.35)' }} />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent border-none outline-none text-sm"
              style={{ color: 'white' }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 space-y-0.5">
          <p className="text-xs font-medium uppercase tracking-wider px-2 py-2" style={{ color: 'rgba(255,255,255,0.25)' }}>Projects</p>

          <div className="mb-1">
            <button
              onClick={() => setRecentsExpanded(!recentsExpanded)}
              className="flex gap-2.5 items-center w-full px-2 py-2 rounded-lg transition-colors text-sm"
              style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
            >
              <span className="i-ph:clock text-base" />
              <span className="font-medium flex-1 text-left">Recents</span>
              <span className={`i-ph:caret-down text-xs transition-transform ${recentsExpanded ? 'rotate-180' : ''}`} />
            </button>
            {recentsExpanded && (
              <div className="pl-8 mt-1 space-y-0.5">
                {recentProjects.length === 0 ? (
                  <div className="text-xs py-2 px-2" style={{ color: 'rgba(255,255,255,0.25)' }}>No recent projects</div>
                ) : (
                  recentProjects.map((item) => (
                    <a
                      key={item.id}
                      href={`/chat/${item.urlId || item.id}`}
                      className="block text-sm py-1.5 px-2 rounded truncate transition-colors"
                      style={{ color: 'rgba(255,255,255,0.45)' }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.85)')}
                      onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.45)')}
                    >
                      {item.description}
                    </a>
                  ))
                )}
              </div>
            )}
          </div>

          <a
            href="/projects"
            className="flex gap-2.5 items-center px-2 py-2 rounded-lg transition-colors text-sm"
            style={{ color: 'rgba(255,255,255,0.5)' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
          >
            <span className="i-ph:grid-four text-base" />
            <span className="font-medium">All Projects</span>
          </a>
        </div>
      </div>

      <DialogRoot open={dialogContent !== null}>
        <Dialog onBackdrop={closeDialog} onClose={closeDialog}>
          {dialogContent?.type === 'delete' && (
            <>
              <DialogTitle>Delete Chat?</DialogTitle>
              <DialogDescription asChild>
                <div>
                  <p>You are about to delete <strong>{dialogContent.item.description}</strong>.</p>
                  <p className="mt-1">Are you sure you want to delete this chat?</p>
                </div>
              </DialogDescription>
              <div className="px-5 pb-4 bg-bolt-elements-background-depth-2 flex gap-2 justify-end">
                <DialogButton type="secondary" onClick={closeDialog}>Cancel</DialogButton>
                <DialogButton type="danger" onClick={(event) => { deleteItem(event, dialogContent.item); closeDialog(); }}>Delete</DialogButton>
              </div>
            </>
          )}
        </Dialog>
      </DialogRoot>
    </motion.div>
  );
}
