/**
 * Voice Toggle Button Component
 * Button to activate/deactivate voice mode
 */

import { memo } from 'react';
import { VoiceButtonState } from '~/types/voice';

interface VoiceToggleButtonProps {
  isActive: boolean;
  state: VoiceButtonState;
  onClick: () => void;
  disabled?: boolean;
}

export const VoiceToggleButton = memo(({
  isActive,
  state,
  onClick,
  disabled = false
}: VoiceToggleButtonProps) => {
  const getIcon = () => {
    switch (state) {
      case VoiceButtonState.LISTENING:
        return (
          <svg
            className="w-5 h-5"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
            <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5h-1.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
          </svg>
        );
      
      case VoiceButtonState.PROCESSING:
        return (
          <svg
            className="w-5 h-5 animate-spin"
            fill="none"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        );
      
      case VoiceButtonState.SPEAKING:
        return (
          <svg
            className="w-5 h-5"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z" />
          </svg>
        );
      
      default: // INACTIVE
        return (
          <svg
            className="w-5 h-5"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
            <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5h-1.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
          </svg>
        );
    }
  };
  
  const getStateClass = () => {
    switch (state) {
      case VoiceButtonState.LISTENING:
        return 'voice-toggle--listening';
      case VoiceButtonState.PROCESSING:
        return 'voice-toggle--processing';
      case VoiceButtonState.SPEAKING:
        return 'voice-toggle--speaking';
      default:
        return 'voice-toggle--inactive';
    }
  };
  
  const getAriaLabel = () => {
    if (disabled) return 'Voice mode not available';
    if (isActive) return 'Disable voice mode';
    return 'Enable voice mode';
  };
  
  const getTitle = () => {
    if (disabled) return 'Voice mode not available';
    if (state === VoiceButtonState.LISTENING) return 'Listening...';
    if (state === VoiceButtonState.PROCESSING) return 'Processing...';
    if (state === VoiceButtonState.SPEAKING) return 'Speaking...';
    if (isActive) return 'Click to disable voice mode';
    return 'Click to enable voice mode (Ctrl+M)';
  };
  
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`voice-toggle ${getStateClass()}`}
      aria-label={getAriaLabel()}
      title={getTitle()}
    >
      {getIcon()}
    </button>
  );
});

VoiceToggleButton.displayName = 'VoiceToggleButton';
