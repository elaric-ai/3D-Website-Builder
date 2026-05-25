/**
 * Autonomous Web Agent Mode Toggle
 * Enables/disables live web research during chat
 */

import { memo } from 'react';

interface AutonomousModeToggleProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
}

export const AutonomousModeToggle = memo(({
  enabled,
  onChange,
  disabled = false,
}: AutonomousModeToggleProps) => {
  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor">
      <div className="flex items-center gap-2 flex-1">
        <div className="text-lg">🌐</div>
        <div className="flex flex-col">
          <span className="text-sm font-medium text-bolt-elements-textPrimary">
            Autonomous Mode
          </span>
          <span className="text-xs text-bolt-elements-textSecondary">
            Enable live web research for up-to-date information
          </span>
        </div>
      </div>
      
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="sr-only peer"
        />
        <div className="w-11 h-6 bg-bolt-elements-background-depth-3 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-bolt-elements-focus rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 peer-disabled:opacity-50 peer-disabled:cursor-not-allowed"></div>
      </label>
    </div>
  );
});

AutonomousModeToggle.displayName = 'AutonomousModeToggle';
