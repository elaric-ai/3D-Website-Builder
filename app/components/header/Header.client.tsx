import { useStore } from '@nanostores/react';
import { ClientOnly } from 'remix-utils/client-only';
import { useMatches } from '@remix-run/react';
import { chatStore } from '~/lib/stores/chat';
import { scrollStore } from '~/lib/stores/scroll';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';
import { HeaderActionButtons } from './HeaderActionButtons.client';
import { ChatDescription } from '~/lib/persistence/ChatDescription.client';
import { UserMenu } from './UserMenu.client';
import { MobileSidebar } from '~/components/sidebar/MobileSidebar';
import { useState, useEffect } from 'react';

export function Header() {
  const chat = useStore(chatStore);
  const isScrolled = useStore(scrollStore);
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  const mobileActiveTab = useStore(workbenchStore.mobileActiveTab);
  const theme = useStore(themeStore);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDarkTheme = theme === 'dark';
  
  useEffect(() => {
    fetch('/api/auth/user')
      .then(res => res.json())
      .then((data: any) => setIsLoggedIn(!!data.user))
      .catch(() => setIsLoggedIn(false));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Close mobile menu on route change / chat start
  useEffect(() => { setMobileMenuOpen(false); }, [chat.started]);

  const shouldHideHeader = isMobile && showWorkbench && mobileActiveTab === 'workbench';

  const navLinks = [
    { href: '/pricing', label: 'Pricing' },
    { href: '/templates', label: 'Templates' },
    {
      href: '/faq', label: 'FAQs',
      onClick: (e: React.MouseEvent) => {
        if (window.location.pathname === '/') {
          e.preventDefault();
          document.getElementById('faq-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setMobileMenuOpen(false);
        }
      }
    },
  ];

  return (
    <>
      <MobileSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} showLogo={true} />

      <header
        className={classNames(
          'flex items-center border-b h-[var(--header-height)] transition-all duration-300',
          {
            'bg-transparent border-transparent absolute top-0 left-0 right-0 z-40': !chat.started && !isScrolled,
            'backdrop-blur-lg border-bolt-elements-borderColor/30 fixed top-0 left-0 right-0 z-40 shadow-md': !chat.started && isScrolled,
            'bg-bolt-elements-background-depth-1 border-bolt-elements-borderColor z-40': chat.started,
          },
        )}
        style={{
          display: shouldHideHeader ? 'none' : 'flex',
          padding: isMobile ? '0.5rem 1rem' : 'clamp(0.5rem, 2vw, 1.25rem)',
          ...(!chat.started && isScrolled ? {
            backgroundColor: 'rgba(var(--bolt-elements-bg-depth-1-rgb, 15, 23, 42), 0.3)'
          } : {})
        }}
      >
        {/* Left: sidebar toggle (logged in) + logo */}
        <div className="flex items-center gap-2 z-logo text-bolt-elements-textPrimary flex-shrink-0">
          {isLoggedIn && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSidebarOpen(!sidebarOpen); }}
              className="md:hidden w-9 h-9 rounded-full flex items-center justify-center transition-colors bg-transparent hover:bg-bolt-elements-background-depth-2"
              style={{ border: '1px solid rgba(255,255,255,0.12)' }}
              title="Menu"
              type="button"
            >
              <div className="i-ph:list text-lg text-bolt-elements-textPrimary" />
            </button>
          )}
          <a href="/" className="flex items-center flex-shrink-0">
            <img
              src={isDarkTheme ? "/elariclogo.png?v=dark" : "/elaric-light.png?v=light"}
              alt="Elaric Logo"
              className="h-10 md:h-16 w-auto object-contain transition-opacity duration-300"
              style={{ transform: 'scale(1.3)', transformOrigin: 'center' }}
            />
          </a>
        </div>

        {/* Center nav — desktop only */}
        {(!chat.started || !isMobile) && (
          <div className="hidden md:flex flex-1 items-center justify-center gap-6">
            {navLinks.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={link.onClick}
                className="font-nunito text-bolt-elements-textPrimary hover:text-bolt-elements-textSecondary transition-colors font-medium text-sm"
              >
                {link.label}
              </a>
            ))}
          </div>
        )}

        {/* Spacer for mobile chat mode */}
        {chat.started && isMobile && <div className="flex-1" />}

        {/* Chat description — desktop only */}
        {(!chat.started || !isMobile) && (
          <span className="truncate text-center text-bolt-elements-textPrimary hidden lg:block px-4 text-sm">
            <ClientOnly>{() => <ChatDescription />}</ClientOnly>
          </span>
        )}

        {/* Right: action buttons + user menu + mobile hamburger */}
        <div className="flex items-center gap-2 ml-auto">
          {chat.started && (
            <ClientOnly>
              {() => (
                <div className="mr-1 hidden md:block">
                  <HeaderActionButtons />
                </div>
              )}
            </ClientOnly>
          )}
          {/* Desktop: full user menu */}
          <div className="hidden md:flex">
            <ClientOnly>{() => <UserMenu />}</ClientOnly>
          </div>
          {/* Mobile: always show user menu (handles both logged-in avatar and logged-out state) */}
          <div className="md:hidden">
            <ClientOnly>{() => <UserMenu />}</ClientOnly>
          </div>
          {/* Mobile hamburger — only for non-logged-in users on landing page */}
          {!chat.started && !isLoggedIn && (
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg hover:bg-bolt-elements-background-depth-2 transition-colors bg-transparent text-bolt-elements-textPrimary flex-shrink-0"
              type="button"
              aria-label="Toggle menu"
            >
              <div className="i-ph:list text-xl" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile full-screen menu overlay — only for non-logged-in users */}
      {mobileMenuOpen && !chat.started && !isLoggedIn && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col"
          style={{ backgroundColor: 'var(--bolt-elements-bg-depth-1, #0a0a0f)' }}
        >
          {/* Menu header — logo + Get started + close */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-bolt-elements-borderColor/30 flex-shrink-0">
            <a href="/" className="flex items-center" onClick={() => setMobileMenuOpen(false)}>
              <img
                src={isDarkTheme ? "/elariclogo.png?v=dark" : "/elaric-light.png?v=light"}
                alt="Elaric Logo"
                className="h-10 w-auto object-contain"
                style={{ transform: 'scale(1.3)', transformOrigin: 'left center' }}
              />
            </a>
            <div className="flex items-center gap-3">
              <a
                href="/auth/sign-up"
                onClick={() => setMobileMenuOpen(false)}
                className="px-4 py-2 rounded-full bg-white text-black font-semibold text-sm"
              >
                Get started
              </a>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-full hover:bg-bolt-elements-background-depth-2 transition-colors bg-transparent text-bolt-elements-textPrimary"
                aria-label="Close menu"
              >
                <div className="i-ph:x text-xl" />
              </button>
            </div>
          </div>

          {/* Nav items — full width rows */}
          <nav className="flex-1 overflow-y-auto">
            {navLinks.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => { link.onClick?.(e); setMobileMenuOpen(false); }}
                className="flex items-center justify-between px-6 py-5 text-lg font-medium text-bolt-elements-textPrimary border-b border-bolt-elements-borderColor/20 hover:bg-bolt-elements-background-depth-2 transition-colors"
              >
                <span>{link.label}</span>
                <div className="i-ph:arrow-right text-bolt-elements-textSecondary text-base" />
              </a>
            ))}
          </nav>

          {/* Bottom CTA buttons — pinned */}
          <div className="flex-shrink-0 px-5 py-6 border-t border-bolt-elements-borderColor/20 flex gap-3">
            <a
              href="/auth/sign-in"
              onClick={() => setMobileMenuOpen(false)}
              className="flex-1 text-center py-3.5 rounded-full border border-bolt-elements-borderColor text-bolt-elements-textPrimary font-semibold text-sm hover:bg-bolt-elements-background-depth-2 transition-colors"
            >
              Log in
            </a>
            <a
              href="/auth/sign-up"
              onClick={() => setMobileMenuOpen(false)}
              className="flex-1 text-center py-3.5 rounded-full bg-white text-black font-semibold text-sm hover:bg-gray-100 transition-colors"
            >
              Get started
            </a>
          </div>
        </div>
      )}
    </>
  );
}