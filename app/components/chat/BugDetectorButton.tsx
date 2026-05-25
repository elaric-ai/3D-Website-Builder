/**
 * Bug Detector Button - Shows error count and opens error panel
 */

import { useStore } from '@nanostores/react';
import { errorCount, toggleErrorPanel } from '~/lib/stores/errors';

export function BugDetectorButton() {
  const count = useStore(errorCount);
  
  return (
    <button
      type="button"
      onClick={toggleErrorPanel}
      className="relative p-2 rounded-lg bg-transparent hover:bg-bolt-elements-background-depth-2 transition-colors text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary"
      title={count > 0 ? `${count} error${count === 1 ? '' : 's'} detected` : 'No errors detected'}
      aria-label="Bug detector"
    >
      {/* Bug Icon SVG */}
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={count > 0 ? 'text-red-500' : 'text-bolt-elements-textSecondary'}
      >
        {/* Bug body */}
        <path d="M8 2v4" />
        <path d="M16 2v4" />
        <path d="M12 20v-8" />
        <path d="M6 10h12" />
        <path d="M6 14h12" />
        <rect x="6" y="6" width="12" height="12" rx="2" />
        {/* Bug legs */}
        <path d="M2 10h4" />
        <path d="M18 10h4" />
        <path d="M2 14h4" />
        <path d="M18 14h4" />
      </svg>
      
      {/* Error count badge */}
      {count > 0 && (
        <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-500 rounded-full">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  );
}
