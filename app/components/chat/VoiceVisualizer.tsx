/**
 * Voice Visualizer Component
 * Shows visual feedback for voice mode activity
 */

import { memo } from 'react';
import styles from './VoiceVisualizer.module.scss';

interface VoiceVisualizerProps {
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  transcript?: string;
  interimTranscript?: string;
}

export const VoiceVisualizer = memo(({
  isListening,
  isSpeaking,
  isProcessing,
  transcript = '',
  interimTranscript = ''
}: VoiceVisualizerProps) => {
  const displayText = interimTranscript || transcript;
  
  if (!isListening && !isSpeaking && !isProcessing && !displayText) {
    return null;
  }
  
  return (
    <div className={styles.visualizer}>
      {/* Waveform animation when listening */}
      {isListening && (
        <div className={styles.waveform}>
          {Array.from({ length: 20 }).map((_, i) => (
            <div
              key={i}
              className={styles.bar}
              style={{ animationDelay: `${i * 0.05}s` }}
            />
          ))}
        </div>
      )}
      
      {/* Speaking animation */}
      {isSpeaking && (
        <div className={styles.speaking}>
          <div className={styles.speakingIcon}>
            <svg
              className="w-6 h-6"
              fill="currentColor"
              viewBox="0 0 20 20"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z" />
            </svg>
          </div>
          <span className={styles.speakingText}>AI is speaking...</span>
        </div>
      )}
      
      {/* Processing animation */}
      {isProcessing && (
        <div className={styles.processing}>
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
          <span className={styles.processingText}>Processing...</span>
        </div>
      )}
      
      {/* Transcript display */}
      {displayText && (
        <div className={styles.transcript}>
          <span className={styles.transcriptLabel}>
            {interimTranscript ? 'Listening...' : 'You said:'}
          </span>
          <span className={styles.transcriptText}>
            {displayText}
          </span>
        </div>
      )}
    </div>
  );
});

VoiceVisualizer.displayName = 'VoiceVisualizer';
