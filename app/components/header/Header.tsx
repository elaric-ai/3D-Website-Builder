import { useStore } from '@nanostores/react';
import { ClientOnly } from 'remix-utils/client-only';
import { chatStore } from '~/lib/stores/chat';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';
import { HeaderActionButtons } from './HeaderActionButtons.client';
import { ChatDescription } from '~/lib/persistence/ChatDescription.client';
import { UserMenu } from './UserMenu.client';
import { MobileSidebar } from '~/components/sidebar/MobileSidebar';
import React from 'react';

export function Header() {
  const chat = useStore(chatStore);
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  const theme = useStore(themeStore);
  const [isScrolled, setIsScrolled] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const isDarkTheme = theme === 'dark';

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const handleScroll = () => {
      const scrolled = window.scrollY > 50;
      setIsScrolled(scrolled);
    };

    // Check initial scroll position
    handleScroll();

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      <MobileSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} showLogo={true} />
      <header
        className={classNames(
          'flex items-center px-2 sm:px-5 py-2 sm:py-5 border-b h-[var(--header-height)] transition-all duration-300',
          {
            'bg-transparent border-transparent absolute top-0 left-0 right-0 z-40': !chat.started && !isScrolled,
            'bg-bolt-elements-background-depth-1/90 backdrop-blur-xl border-bolt-elements-borderColor fixed top-0 left-0 right-0 z-40 shadow-lg': !chat.started && isScrolled,
            'bg-bolt-elements-background-depth-1 border-bolt-elements-borderColor z-40': chat.started,
          },
        )}
        style={{ display: showWorkbench ? 'none' : 'flex' }}
      >
      <div className="flex items-center z-logo text-bolt-elements-textPrimary gap-2">
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setSidebarOpen(!sidebarOpen);
          }}
          className="md:hidden hover:bg-bolt-elements-background-depth-2 rounded-lg transition-colors bg-transparent flex-shrink-0 p-2"
          title="Toggle sidebar"
          type="button"
        >
          <div className="i-ph:list" style={{ fontSize: 'clamp(12px, 3vw, 20px)' }} />
        </button>
        <ClientOnly>
          {() => (
            <>
              <a href="/" className="text-2xl font-semibold text-accent flex items-center hidden md:flex" key={`logo-desktop-${isDarkTheme}`}>
                <img 
                  key={`img-desktop-${isDarkTheme}`}
                  src={isDarkTheme ? "/elariclogo.png" : "/elaric-light.png"} 
                  alt="Elaric Logo" 
                  className="h-14 object-cover object-center transition-opacity duration-300"
                  style={{ 
                    transform: 'scale(1.5)',
                    transformOrigin: 'center'
                  }}
                />
              </a>
              <a href="/" className="text-2xl font-semibold text-accent flex items-center md:hidden flex-shrink-0" key={`logo-mobile-${isDarkTheme}`}>
                <img 
                  key={`img-mobile-${isDarkTheme}`}
                  src={isDarkTheme ? "/elariclogo.png" : "/elaric-light.png"} 
                  alt="Elaric Logo" 
                  className="object-cover object-center transition-opacity duration-300"
                  style={{ 
                    height: 'clamp(20px, 6vw, 56px)',
                    transformOrigin: 'center'
                  }}
                />
              </a>
            </>
          )}
        </ClientOnly>
      </div>
      
      {/* Center Navigation Menu */}
      <div className="flex-1 flex items-center justify-center" style={{ gap: 'clamp(4px, 2vw, 24px)' }}>
        <a 
          href="/templates" 
          className="text-white hover:text-gray-300 transition-colors font-medium"
          style={{ fontSize: 'clamp(10px, 2.5vw, 14px)', marginLeft: 'max(0.5rem, 1vw)', marginRight: 'max(0.5rem, 1vw)' }}
        >
          Templates
        </a>
        <a 
          href="/pricing" 
          className="text-white hover:text-gray-300 transition-colors font-medium"
          style={{ fontSize: 'clamp(10px, 2.5vw, 14px)', marginLeft: 'max(0.5rem, 1vw)', marginRight: 'max(0.5rem, 1vw)' }}
        >
          Pricing
        </a>
        <a 
          href="#faq-section" 
          onClick={(e) => {
            e.preventDefault();
            const faqSection = document.getElementById('faq-section');
            if (faqSection) {
              faqSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className="text-white hover:text-gray-300 transition-colors font-medium cursor-pointer"
          style={{ fontSize: 'clamp(10px, 2.5vw, 14px)', marginLeft: 'max(0.5rem, 1vw)', marginRight: 'max(0.5rem, 1vw)' }}
        >
          FAQs
        </a>
      </div>
      
      <span className="hidden lg:block px-2 sm:px-4 truncate text-center text-bolt-elements-textPrimary text-xs sm:text-sm">
        <ClientOnly>{() => <ChatDescription />}</ClientOnly>
      </span>
      <div className="flex items-center gap-1 sm:gap-2 ml-auto">
        {chat.started && (
          <ClientOnly>
            {() => (
              <div className="mr-1">
                <HeaderActionButtons />
              </div>
            )}
          </ClientOnly>
        )}
        <ClientOnly>
          {() => <UserMenu />}
        </ClientOnly>
      </div>
    </header>
    </>
  );
}
