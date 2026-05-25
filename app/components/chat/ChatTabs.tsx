import { useState } from 'react';
import { classNames } from '~/utils/classNames';

interface ChatTabsProps {
  onTabChange?: (tabId: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
}

export function ChatTabs({ onTabChange, disabled = false, isLoading = false }: ChatTabsProps) {
  const [activeTab, setActiveTab] = useState('ecommerce');
  const [isProcessing, setIsProcessing] = useState(false);

  const tabs = [
    { id: 'ecommerce', label: 'Ecommerce', icon: 'i-ph:shopping-cart' },
    { id: 'custom', label: 'Custom Sites', icon: 'i-ph:code' },
  ];

  const handleTabClick = async (tabId: string) => {
    // Prevent interaction if disabled, loading, or already processing
    if (disabled || isLoading || isProcessing) {
      console.log('[ChatTabs] Click ignored - disabled:', disabled, 'isLoading:', isLoading, 'isProcessing:', isProcessing);
      return;
    }
    
    console.log('[ChatTabs] Tab clicked:', tabId);
    setActiveTab(tabId);
    setIsProcessing(true);
    
    try {
      await onTabChange?.(tabId);
    } finally {
      setIsProcessing(false);
    }
  };
  
  const isInteractionDisabled = disabled || isLoading || isProcessing;

  return (
    <div className="flex gap-0 mb-0 w-full sm:w-auto">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => handleTabClick(tab.id)}
          disabled={isInteractionDisabled}
          className={classNames(
            'px-6 text-sm font-medium transition-all duration-200 rounded-t-3xl relative flex items-center shadow-sm backdrop-filter backdrop-blur-[8px]',
            {
              // Active tab - matches prompt box background with border
              'border-t-4 border-l-4 border-r-4 border-bolt-elements-borderColor bg-bolt-elements-prompt-background text-bolt-elements-textPrimary py-3': activeTab === tab.id,
              // Inactive tabs - slightly darker with transparent border to match height
              'bg-bolt-elements-background-depth-2 text-bolt-elements-textSecondary hover:bg-bolt-elements-background-depth-3 hover:text-bolt-elements-textPrimary border-t-4 border-l-4 border-r-4 border-transparent py-3': activeTab !== tab.id,
              'opacity-50 cursor-not-allowed': isInteractionDisabled,
              'cursor-pointer': !isInteractionDisabled,
            }
          )}
        >
          {(isLoading || isProcessing) && activeTab === tab.id ? (
            <>
              <div className="i-svg-spinners:90-ring-with-bg text-bolt-elements-loader-progress text-lg mr-2" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <div className={`${tab.icon} mr-2`} />
              {tab.label}
            </>
          )}
        </button>
      ))}
    </div>
  );
}
