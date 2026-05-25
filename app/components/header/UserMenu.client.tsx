/**
 * User Menu Component
 * Desktop: dropdown panel
 * Mobile: bottom sheet
 */

import { useState, useEffect, useRef } from 'react';
import { setUser } from '~/lib/stores/user';

interface UserData {
  id: string;
  email: string;
  user_metadata: {
    full_name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

interface CreditData {
  used: number;
  total: number;
  plan?: string;
}

export function UserMenu() {
  const [user, setUserState] = useState<UserData | null>(null);
  const [credits, setCredits] = useState<CreditData>({ used: 0, total: 10, plan: 'free' });
  const [isOpen, setIsOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    fetch('/api/auth/user')
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          setUserState(data.user);
          setUser(data.user);
        } else {
          setUserState(null);
        }
      })
      .catch(() => setUserState(null));

    fetch('/api/credits/balance')
      .then(res => res.json())
      .then(data => {
        if (data.balance) {
          setCredits({
            used: data.balance.usedCredits,
            total: data.balance.totalCredits,
            plan: data.balance.plan,
          });
        }
      })
      .catch(() => {});
  }, []);

  // Close desktop dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen && !isMobile) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, isMobile]);

  // Lock body scroll when mobile sheet is open
  useEffect(() => {
    document.body.style.overflow = (isMobile && isOpen) ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isMobile, isOpen]);

  // Not logged in — desktop only buttons (mobile handled by header hamburger)
  if (!user) {
    return (
      <div className="flex items-center gap-1">
        <a
          href="/auth/sign-in"
          className="hidden md:block font-medium text-bolt-elements-textPrimary hover:text-bolt-elements-textSecondary transition-colors text-sm px-3 py-2"
        >
          Sign In
        </a>
        <a
          href="/auth/sign-up"
          className="hidden md:block font-medium text-white rounded-lg transition-colors text-sm px-3 py-2"
          style={{ backgroundColor: '#1A1A1A' }}
          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#2A2A2A'}
          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#1A1A1A'}
        >
          Get started
        </a>
      </div>
    );
  }

  const fullName = user.user_metadata?.full_name || user.email.split('@')[0];
  const avatarUrl = user.user_metadata?.picture || user.user_metadata?.avatar_url;
  const initials = fullName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  const remaining = (credits.total - credits.used).toFixed(6);
  const usedPct = Math.min((credits.used / credits.total) * 100, 100);

  const AvatarCircle = () => (
    <div className="w-8 h-8 rounded-full bg-violet-600 flex items-center justify-center text-white text-sm font-semibold overflow-hidden flex-shrink-0">
      {avatarUrl && !imageError ? (
        <img
          src={`/api/proxy-image?url=${encodeURIComponent(avatarUrl)}`}
          alt={fullName}
          className="w-full h-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <span className="select-none">{initials}</span>
      )}
    </div>
  );

  const MenuContent = ({ onClose }: { onClose: () => void }) => (
    <>
      {/* User info header */}
      <div className="px-4 py-4 border-b border-bolt-elements-borderColor">
        <div className="flex items-center gap-3">
          <AvatarCircle />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-bolt-elements-textPrimary truncate">{fullName}</div>
            <div className="text-xs text-bolt-elements-textSecondary truncate">{user.email}</div>
          </div>
        </div>
      </div>

      {/* Credits */}
      <a
        href="/plans"
        className="block px-4 py-3 border-b border-bolt-elements-borderColor hover:bg-bolt-elements-background-depth-3 transition-colors"
        onClick={onClose}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-bolt-elements-textSecondary">Credits</span>
          <span className="text-xs font-bold text-bolt-elements-textPrimary">{remaining} remaining</span>
        </div>
        <div className="relative w-full h-1.5 bg-bolt-elements-background-depth-3 rounded-full overflow-hidden">
          <div
            className="absolute top-0 left-0 h-full bg-gradient-to-r from-violet-500 to-purple-600 transition-all duration-300"
            style={{ width: `${usedPct}%` }}
          />
        </div>
        <div className="mt-1.5 text-xs text-bolt-elements-textTertiary">
          {credits.plan === 'cruise'
            ? 'Daily credits reset at midnight UTC daily'
            : 'Monthly credits reset on 1st of each month'}
        </div>
      </a>

      {/* Nav links */}
      {[
        { href: '/dashboard', icon: 'i-ph:squares-four', label: 'Dashboard' },
        { href: '/projects', icon: 'i-ph:folder', label: 'My Projects' },
        { href: '/profile', icon: 'i-ph:gear', label: 'Settings' },
      ].map(item => (
        <a
          key={item.href}
          href={item.href}
          className="flex items-center gap-3 px-4 py-3 text-sm text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3 transition-colors"
          onClick={onClose}
        >
          <div className={`${item.icon} text-base`} />
          {item.label}
        </a>
      ))}

      <div className="border-t border-bolt-elements-borderColor my-1" />

      <form method="post" action="/auth/sign-out">
        <button
          type="submit"
          className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-400 bg-transparent hover:bg-bolt-elements-background-depth-3 transition-colors text-left"
        >
          <div className="i-ph:sign-out text-base" />
          Sign Out
        </button>
      </form>
    </>
  );

  return (
    <div className="relative" ref={menuRef}>
      {/* Trigger button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-transparent hover:bg-bolt-elements-background-depth-2 transition-colors"
      >
        <AvatarCircle />
        <div className="hidden md:block text-left">
          <div className="text-sm font-medium text-bolt-elements-textPrimary">{fullName}</div>
        </div>
        <div className={`i-ph:caret-down text-bolt-elements-textSecondary transition-transform text-sm ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Desktop dropdown */}
      {isOpen && !isMobile && (
        <div className="absolute right-0 mt-2 w-72 bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-xl shadow-2xl py-1 z-50 overflow-hidden">
          <MenuContent onClose={() => setIsOpen(false)} />
        </div>
      )}

      {/* Mobile bottom sheet */}
      {isOpen && isMobile && (
        <>
          <div
            className="fixed inset-0 z-50 bg-black/60"
            style={{ backdropFilter: 'blur(4px)' }}
            onClick={() => setIsOpen(false)}
          />
          <div
            className="fixed bottom-0 left-0 right-0 z-[51] rounded-t-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--bolt-elements-bg-depth-2, #111118)' }}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-bolt-elements-borderColor" />
            </div>
            <MenuContent onClose={() => setIsOpen(false)} />
            <div className="h-6" />
          </div>
        </>
      )}
    </div>
  );
}
