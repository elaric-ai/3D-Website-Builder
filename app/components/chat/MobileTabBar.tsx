import React from 'react';
import { classNames } from '~/utils/classNames';

interface MobileTabBarProps {
  activeTab: 'chat' | 'workbench';
  onTabChange: (tab: 'chat' | 'workbench') => void;
  showWorkbench: boolean;
}

export const MobileTabBar = ({ activeTab, onTabChange, showWorkbench }: MobileTabBarProps) => {
  if (!showWorkbench) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden flex items-center"
      style={{
        backgroundColor: 'var(--bolt-elements-bg-depth-1, #0a0a0f)',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Chat tab */}
      <button
        onClick={() => onTabChange('chat')}
        className={classNames(
          'flex-1 flex items-center justify-center gap-2 py-3.5 text-sm font-medium transition-colors bg-transparent',
          activeTab === 'chat'
            ? 'text-bolt-elements-textPrimary'
            : 'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary',
        )}
      >
        <div className="i-ph:chat-dots text-base" />
        <span>Chat</span>
        {activeTab === 'chat' && (
          <span
            className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full"
            style={{ background: 'linear-gradient(90deg, #7c3aed, #6366f1)', width: '50%', marginLeft: '0' }}
          />
        )}
      </button>

      {/* Divider */}
      <div className="w-px h-6" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }} />

      {/* Preview tab */}
      <button
        onClick={() => onTabChange('workbench')}
        className={classNames(
          'flex-1 flex items-center justify-center gap-2 py-3.5 text-sm font-medium transition-colors bg-transparent',
          activeTab === 'workbench'
            ? 'text-bolt-elements-textPrimary'
            : 'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary',
        )}
      >
        <div className="i-ph:code text-base" />
        <span>Preview</span>
      </button>

      {/* Active indicator bar */}
      <div
        className="absolute bottom-0 h-0.5 rounded-t-full transition-all duration-200"
        style={{
          background: 'linear-gradient(90deg, #7c3aed, #6366f1)',
          width: '50%',
          left: activeTab === 'chat' ? '0%' : '50%',
        }}
      />
    </div>
  );
};
