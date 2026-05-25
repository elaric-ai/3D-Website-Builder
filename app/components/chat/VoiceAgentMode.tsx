/**
 * Voice Agent Mode - Immersive Voice Interface
 * Full-screen voice interaction mode with animated orb
 * Similar to ChatGPT Voice, Grok, Gemini voice assistants
 */

import { memo, useEffect, useRef, useState } from 'react';
import { useStore } from '@nanostores/react';
import { voiceState } from '~/lib/stores/voice';
import { themeStore } from '~/lib/stores/theme';
import styles from './VoiceAgentMode.module.scss';

interface VoiceAgentModeProps {
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  isDetectingSpeech?: boolean;
  audioLevel?: number;
  transcript: string;
  interimTranscript: string;
  streamingText?: string; // AI response being generated
  onClose: () => void;
  onInterrupt: () => void;
  onMuteToggle?: () => void;
  onCancelTranscript?: () => void;
  isMuted?: boolean;
}

export const VoiceAgentMode = memo(({
  isListening,
  isSpeaking,
  isProcessing,
  isDetectingSpeech = false,
  audioLevel = 0,
  transcript,
  interimTranscript,
  streamingText = '',
  onClose,
  onInterrupt,
  onMuteToggle,
  onCancelTranscript,
  isMuted = false
}: VoiceAgentModeProps) => {
  const state = useStore(voiceState);
  const theme = useStore(themeStore);
  const isDark = theme === 'dark';
  const textContainerRef = useRef<HTMLDivElement>(null);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTextLengthRef = useRef(0);
  const [displayedText, setDisplayedText] = useState('');
  const displayIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  // Theme-aware colors
  const colors = {
    overlay: isDark 
      ? 'linear-gradient(135deg, rgba(0, 0, 0, 0.95) 0%, rgba(20, 20, 40, 0.95) 50%, rgba(0, 0, 0, 0.95) 100%)'
      : 'linear-gradient(135deg, rgba(240, 240, 245, 0.95) 0%, rgba(220, 220, 235, 0.95) 50%, rgba(240, 240, 245, 0.95) 100%)',
    text: isDark ? 'white' : '#1a1a1a',
    textSecondary: isDark ? 'rgba(255, 255, 255, 0.8)' : 'rgba(0, 0, 0, 0.7)',
    buttonBg: isDark ? 'rgba(0, 0, 0, 0.4)' : 'rgba(255, 255, 255, 0.6)',
    buttonBgHover: isDark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.8)',
    buttonBorder: isDark ? 'rgba(255, 255, 255, 0.3)' : 'rgba(0, 0, 0, 0.2)',
    transcriptBg: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
    transcriptBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
    responseBg: isDark ? 'rgba(168, 85, 247, 0.1)' : 'rgba(168, 85, 247, 0.15)',
    responseBorder: isDark ? 'rgba(168, 85, 247, 0.3)' : 'rgba(168, 85, 247, 0.4)',
  };
  
  // Get current state for orb animation
  const getOrbState = () => {
    if (isSpeaking) return 'speaking';
    if (isProcessing) return 'processing';
    if (isListening) return 'listening';
    return 'idle';
  };
  
  const orbState = getOrbState();
  const displayText = interimTranscript || transcript;
  
  // Filter streaming text to show only readable content (no code blocks, no artifacts)
  const getReadableText = (text: string) => {
    if (!text) return '';
    
    // Check if text contains artifact tags (code generation)
    const hasArtifact = text.includes('<boltArtifact') || text.includes('<boltAction');
    const artifactClosed = text.includes('</boltArtifact>') || text.includes('</boltAction>');
    
    // If generating code, show friendly message
    if (hasArtifact && !artifactClosed) {
      return '✨ Generating code...';
    }
    
    if (hasArtifact && artifactClosed) {
      return '✅ Code generation complete!';
    }
    
    // Remove artifacts and actions from text
    let cleanText = text
      .replace(/<boltArtifact[\s\S]*?<\/boltArtifact>/g, '') // Remove complete artifacts
      .replace(/<boltArtifact[\s\S]*$/g, '') // Remove incomplete artifacts
      .replace(/<boltAction[\s\S]*?<\/boltAction>/g, '') // Remove complete actions
      .replace(/<boltAction[\s\S]*$/g, '') // Remove incomplete actions
      .replace(/```[\s\S]*?```/g, '[code block]') // Replace code blocks with placeholder
      .replace(/`[^`]+`/g, '') // Remove inline code
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // Remove links but keep text
      .replace(/[#*_~]/g, '') // Remove markdown formatting
      .trim();
    
    return cleanText;
  };
  
  const readableStreamingText = getReadableText(streamingText);
  
  // Word-by-word display effect - synchronized with voice reading speed
  useEffect(() => {
    if (!readableStreamingText) {
      setDisplayedText('');
      if (displayIntervalRef.current) {
        clearInterval(displayIntervalRef.current);
      }
      return;
    }
    
    // Split into words
    const words = readableStreamingText.split(' ');
    let currentIndex = 0;
    
    // Clear any existing interval
    if (displayIntervalRef.current) {
      clearInterval(displayIntervalRef.current);
    }
    
    // Display words one by one (natural reading speed: ~200-250 words per minute = ~250ms per word)
    displayIntervalRef.current = setInterval(() => {
      if (currentIndex < words.length) {
        setDisplayedText(words.slice(0, currentIndex + 1).join(' '));
        currentIndex++;
      } else {
        // All words displayed
        if (displayIntervalRef.current) {
          clearInterval(displayIntervalRef.current);
        }
      }
    }, 250); // 250ms per word = natural reading speed
    
    // Cleanup
    return () => {
      if (displayIntervalRef.current) {
        clearInterval(displayIntervalRef.current);
      }
    };
  }, [readableStreamingText]);
  
  // Debug logging
  useEffect(() => {
    if (streamingText) {
      console.log('[VOICE-UI] Received streaming text, length:', streamingText.length);
      console.log('[VOICE-UI] Readable text length:', readableStreamingText.length);
    }
  }, [streamingText, readableStreamingText]);
  
  // Auto-scroll effect - wait until viewport is full, pause 2-3 seconds, then auto-scroll
  useEffect(() => {
    if (textContainerRef.current && displayedText) {
      const container = textContainerRef.current;
      const isOverflowing = container.scrollHeight > container.clientHeight;
      
      // Only start auto-scroll if content overflows the viewport
      if (isOverflowing) {
        // Check if we're at the top (not scrolled yet)
        const isAtTop = container.scrollTop === 0;
        
        if (isAtTop) {
          // Content just filled the viewport - wait 2.5 seconds before starting auto-scroll
          if (scrollTimeoutRef.current) {
            clearTimeout(scrollTimeoutRef.current);
          }
          
          scrollTimeoutRef.current = setTimeout(() => {
            // Start continuous auto-scroll
            const scrollStep = () => {
              if (container && container.scrollTop < container.scrollHeight - container.clientHeight) {
                // Scroll down by 1 pixel every 50ms (smooth, slow scroll)
                container.scrollTop += 1;
                requestAnimationFrame(scrollStep);
              }
            };
            scrollStep();
          }, 2500); // 2.5 second pause before scrolling starts
        }
      }
    }
    
    // Cleanup timeout on unmount
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [displayedText]);
  
  // Reset when streaming text clears
  useEffect(() => {
    if (!displayedText && textContainerRef.current) {
      textContainerRef.current.scrollTop = 0;
      lastTextLengthRef.current = 0;
    }
  }, [displayedText]);
  
  // Handle escape key to close
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);
  
  return (
    <div className={styles.voiceAgentMode}>
      {/* Background overlay with theme colors */}
      <div className={styles.overlay} style={{ background: colors.overlay }} />
      
      {/* Main content */}
      <div className={styles.content}>
        
        {/* Removed large status indicator icons */}
        
        {/* Commented out animated orb - keeping code for reference
        <div className={styles.orbContainer}>
          <div className={`${styles.orb} ${styles[`orb--${orbState}`]}`}>
            <div className={styles.orbRing} />
            <div className={styles.orbRing} style={{ animationDelay: '0.5s' }} />
            <div className={styles.orbRing} style={{ animationDelay: '1s' }} />
            
            <div className={styles.orbCore}>
              {isListening && (
                <div className={styles.waveform}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className={styles.waveBar}
                      style={{ animationDelay: `${i * 0.1}s` }}
                    />
                  ))}
                </div>
              )}
              
              {isProcessing && (
                <div className={styles.spinner}>
                  <svg
                    className={styles.spinnerSvg}
                    viewBox="0 0 50 50"
                  >
                    <circle
                      className={styles.spinnerCircle}
                      cx="25"
                      cy="25"
                      r="20"
                      fill="none"
                      strokeWidth="4"
                    />
                  </svg>
                </div>
              )}
              
              {isSpeaking && (
                <div className={styles.soundWaves}>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className={styles.soundWave}
                      style={{ animationDelay: `${i * 0.3}s` }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          
          {isSpeaking && (
            <button
              className={styles.interruptButton}
              onClick={onInterrupt}
              aria-label="Interrupt AI"
            >
              Tap to interrupt
            </button>
          )}
        </div>
        */}
        
        {/* Status text */}
        <div className={styles.status}>
          {isListening && !isDetectingSpeech && (
            <>
              <span className={styles.statusText} style={{ color: colors.text }}>Listening...</span>
              {audioLevel > 0 && (
                <div className={styles.audioLevelContainer}>
                  <div className={styles.audioLevelBar}>
                    <div 
                      className={styles.audioLevelFill} 
                      style={{ width: `${audioLevel}%` }}
                    />
                  </div>
                  <span className={styles.audioLevelText} style={{ color: colors.textSecondary }}>{audioLevel}%</span>
                </div>
              )}
            </>
          )}
          {isListening && isDetectingSpeech && <span className={styles.statusText} style={{ color: colors.text }}>🎤 Detecting speech...</span>}
          {isProcessing && <span className={styles.statusText} style={{ color: colors.text }}>Thinking...</span>}
          {isSpeaking && <span className={styles.statusText} style={{ color: colors.text }}>Speaking...</span>}
          {!isListening && !isProcessing && !isSpeaking && (
            <span className={styles.statusText} style={{ color: colors.text }}>Ready</span>
          )}
        </div>
        
        {/* Transcript display - HIDDEN, not needed in voice mode */}
        {false && displayText && (
          <div className={styles.transcriptContainer} style={{ 
            background: colors.transcriptBg,
            borderColor: colors.transcriptBorder
          }}>
            <div className={styles.transcriptLabel} style={{ color: colors.textSecondary }}>
              {interimTranscript ? 'You\'re saying...' : 'You said:'}
            </div>
            <div className={styles.transcriptText} style={{ color: colors.text }}>
              {displayText}
            </div>
          </div>
        )}
        
        {/* AI Response streaming display - Instagram reel style auto-scroll */}
        {displayedText && (
          <div 
            ref={textContainerRef}
            style={{
              position: 'fixed',
              top: '25%', // Start below status text (was 20%)
              left: '50%',
              transform: 'translateX(-50%)',
              width: '90%',
              maxWidth: '600px',
              height: '45vh', // Reduced height to avoid overlap with buttons (was 50vh)
              overflowY: 'auto',
              overflowX: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              zIndex: 100,
              scrollBehavior: 'smooth',
              WebkitOverflowScrolling: 'touch',
              // Hide scrollbar but keep functionality
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}
          >
            <style>{`
              div::-webkit-scrollbar {
                display: none;
              }
              @keyframes blink {
                0%, 50% { opacity: 1; }
                51%, 100% { opacity: 0; }
              }
            `}</style>
            <div style={{
              fontSize: '24px',
              lineHeight: '1.6',
              color: colors.text,
              textAlign: 'center',
              padding: '20px',
              minHeight: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span>
                {displayedText}
                {isProcessing && displayedText.length < readableStreamingText.length && <span style={{ 
                  display: 'inline-block',
                  marginLeft: '4px',
                  animation: 'blink 1s infinite'
                }}>▊</span>}
              </span>
            </div>
          </div>
        )}
        
        {/* Control buttons - fixed at bottom with SVG icons */}
        <div style={{
          position: 'fixed',
          bottom: '100px',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: '16px',
          zIndex: 9999
        }}>
          {/* Mute/Unmute button with SVG icon */}
          <button
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '14px',
              borderRadius: '50%',
              border: `2px solid ${colors.buttonBorder}`,
              background: isListening ? colors.buttonBg : 'rgba(239, 68, 68, 0.5)',
              color: colors.text,
              cursor: 'pointer',
              width: '56px',
              height: '56px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
              transition: 'all 0.3s ease'
            }}
            onClick={onMuteToggle}
            aria-label={isListening ? 'Mute microphone' : 'Unmute microphone'}
            title={isListening ? 'Mute microphone' : 'Unmute microphone'}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = isListening ? colors.buttonBgHover : 'rgba(239, 68, 68, 0.7)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = isListening ? colors.buttonBg : 'rgba(239, 68, 68, 0.5)';
            }}
          >
            {isListening ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"></line>
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </svg>
            )}
          </button>
          
          {/* Close button */}
          <button
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '14px',
              borderRadius: '50%',
              border: `2px solid ${colors.buttonBorder}`,
              background: colors.buttonBg,
              color: colors.text,
              cursor: 'pointer',
              width: '56px',
              height: '56px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
              transition: 'all 0.3s ease'
            }}
            onClick={onClose}
            aria-label="Exit voice mode"
            title="Exit voice mode"
            onMouseEnter={(e) => {
              e.currentTarget.style.background = colors.buttonBgHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = colors.buttonBg;
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
          
          {/* Cancel transcript button - only show when there's text */}
          {(transcript || interimTranscript) && (
            <button
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                padding: '10px 18px',
                borderRadius: '28px',
                border: `2px solid ${colors.buttonBorder}`,
                background: colors.buttonBg,
                color: colors.text,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
                transition: 'all 0.3s ease'
              }}
              onClick={onCancelTranscript}
              aria-label="Cancel transcript"
              title="Cancel current transcript"
              onMouseEnter={(e) => {
                e.currentTarget.style.background = colors.buttonBgHover;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = colors.buttonBg;
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
              <span style={{ fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Cancel
              </span>
            </button>
          )}
        </div>
        
        {/* Instructions - below the buttons */}
        <div style={{
          position: 'fixed',
          bottom: '40px',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: '16px',
          flexWrap: 'wrap',
          justifyContent: 'center',
          opacity: 0.6,
          zIndex: 9999
        }}>
          <div style={{ 
            fontSize: '13px', 
            color: isDark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <kbd style={{
              padding: '4px 8px',
              borderRadius: '4px',
              background: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
              border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.2)'}`,
              fontFamily: 'monospace',
              fontSize: '12px'
            }}>Esc</kbd> to exit voice mode
          </div>
        </div>
        
        {/* Error display */}
        {state.error && (
          <div className={styles.error}>
            <div className={styles.errorIcon}>⚠️</div>
            <div className={styles.errorText}>{state.error.message}</div>
          </div>
        )}
      </div>
    </div>
  );
});

VoiceAgentMode.displayName = 'VoiceAgentMode';
