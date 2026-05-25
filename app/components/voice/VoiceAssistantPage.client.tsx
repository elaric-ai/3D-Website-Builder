/**
 * Voice Assistant Page - Full Page Component
 * Dedicated full-page voice AI assistant experience
 */

import { useChat } from 'ai/react';
import { memo, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from '@remix-run/react';
import { useVoiceMode } from '~/lib/hooks/useVoiceMode';
import { useStore } from '@nanostores/react';
import { voiceState } from '~/lib/stores/voice';
import { currentProjectId } from '~/lib/persistence';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import styles from './VoiceAssistantPage.module.scss';

export const VoiceAssistantPage = memo(() => {
  const navigate = useNavigate();
  const [conversationHistory, setConversationHistory] = useState<Array<{ role: string; content: string; timestamp: Date }>>([]);
  const [showHistory, setShowHistory] = useState(false);
  const state = useStore(voiceState);
  
  // Chat integration
  const { isLoading, append } = useChat({
    api: '/api/chat',
    body: {
      projectId: currentProjectId.get(),
    },
    onError: (error) => {
      console.error('[VoiceAssistant] Request failed:', error);
      toast.error('There was an error processing your request');
    },
    onFinish: (message) => {
      console.log('[VoiceAssistant] AI response complete:', message.content);
      
      // Add to conversation history
      setConversationHistory(prev => [...prev, {
        role: 'assistant',
        content: message.content,
        timestamp: new Date()
      }]);
      
      // Play the response in voice mode
      if (voiceMode.isActive) {
        const textContent = message.content
          .replace(/```[\s\S]*?```/g, '')
          .replace(/`[^`]+`/g, '')
          .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
          .replace(/[#*_~]/g, '')
          .trim();
        
        if (textContent) {
          voiceMode.playResponse(textContent);
        }
      }
    },
  });
  
  // Voice mode integration
  const voiceMode = useVoiceMode({
    onTranscriptComplete: async (transcript) => {
      console.log('[VoiceAssistant] Voice transcript complete:', transcript);
      
      // Add to conversation history
      setConversationHistory(prev => [...prev, {
        role: 'user',
        content: transcript,
        timestamp: new Date()
      }]);
      
      // Save files before sending message
      await workbenchStore.saveAllFiles();
      
      // Send to AI
      append({ role: 'user', content: transcript });
    }
  });
  
  // Auto-initialize voice mode on mount
  useEffect(() => {
    const initVoice = async () => {
      await voiceMode.preInitialize();
      const success = await voiceMode.initialize();
      if (!success) {
        toast.error('Failed to initialize voice mode');
      }
    };
    
    initVoice();
    
    // Cleanup on unmount
    return () => {
      if (voiceMode.isActive) {
        voiceMode.cleanup();
      }
    };
  }, []);
  
  // Get current state for orb animation
  const getOrbState = () => {
    if (voiceMode.isSpeaking) return 'speaking';
    if (isLoading) return 'processing';
    if (voiceMode.isListening) return 'listening';
    return 'idle';
  };
  
  const orbState = getOrbState();
  const displayText = voiceMode.interimTranscript || voiceMode.transcript;
  
  // Handle interrupt (stop AI speaking)
  const handleInterrupt = () => {
    voiceMode.stopPlayback();
    setTimeout(() => {
      if (voiceMode.isActive && !voiceMode.isListening) {
        voiceMode.startListening();
      }
    }, 300);
  };
  
  // Handle exit
  const handleExit = () => {
    voiceMode.cleanup();
    navigate('/');
  };
  
  return (
    <div className={styles.voiceAssistantPage}>
      {/* Background */}
      <div className={styles.background}>
        <div className={styles.gradientOrb} style={{ top: '10%', left: '20%' }} />
        <div className={styles.gradientOrb} style={{ top: '60%', right: '15%' }} />
        <div className={styles.gradientOrb} style={{ bottom: '20%', left: '40%' }} />
      </div>
      
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            className={styles.backButton}
            onClick={handleExit}
            aria-label="Back to chat"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>Back to Chat</span>
          </button>
        </div>
        
        <div className={styles.headerCenter}>
          <h1 className={styles.title}>Voice Assistant</h1>
          <p className={styles.subtitle}>Powered by ElevenLabs & Claude</p>
        </div>
        
        <div className={styles.headerRight}>
          <button
            className={styles.historyButton}
            onClick={() => setShowHistory(!showHistory)}
            aria-label="Toggle conversation history"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>History</span>
          </button>
        </div>
      </header>
      
      {/* Main Content */}
      <main className={styles.main}>
        {/* Animated Orb */}
        <div className={styles.orbContainer}>
          <div className={`${styles.orb} ${styles[`orb--${orbState}`]}`}>
            {/* Outer glow rings */}
            <div className={styles.orbRing} />
            <div className={styles.orbRing} style={{ animationDelay: '0.5s' }} />
            <div className={styles.orbRing} style={{ animationDelay: '1s' }} />
            
            {/* Main orb */}
            <div className={styles.orbCore}>
              {/* Waveform bars when listening */}
              {voiceMode.isListening && (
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
              
              {/* Spinning loader when processing */}
              {isLoading && (
                <div className={styles.spinner}>
                  <svg className={styles.spinnerSvg} viewBox="0 0 50 50">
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
              
              {/* Sound waves when speaking */}
              {voiceMode.isSpeaking && (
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
          
          {/* Tap to interrupt (when AI is speaking) */}
          {voiceMode.isSpeaking && (
            <button
              className={styles.interruptButton}
              onClick={handleInterrupt}
              aria-label="Interrupt AI"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
              </svg>
              Tap to interrupt
            </button>
          )}
        </div>
        
        {/* Status text */}
        <div className={styles.status}>
          {voiceMode.isListening && <span className={styles.statusText}>Listening...</span>}
          {isLoading && <span className={styles.statusText}>Thinking...</span>}
          {voiceMode.isSpeaking && <span className={styles.statusText}>Speaking...</span>}
          {!voiceMode.isListening && !isLoading && !voiceMode.isSpeaking && (
            <span className={styles.statusText}>Ready to listen</span>
          )}
        </div>
        
        {/* Transcript display */}
        {displayText && (
          <div className={styles.transcriptContainer}>
            <div className={styles.transcriptLabel}>
              {voiceMode.interimTranscript ? 'You\'re saying...' : 'You said:'}
            </div>
            <div className={styles.transcriptText}>
              {displayText}
            </div>
          </div>
        )}
        
        {/* Error display */}
        {state.error && (
          <div className={styles.error}>
            <div className={styles.errorIcon}>⚠️</div>
            <div className={styles.errorText}>{state.error.message}</div>
          </div>
        )}
      </main>
      
      {/* Conversation History Sidebar */}
      {showHistory && (
        <aside className={styles.historySidebar}>
          <div className={styles.historyHeader}>
            <h2>Conversation History</h2>
            <button
              className={styles.closeHistoryButton}
              onClick={() => setShowHistory(false)}
              aria-label="Close history"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className={styles.historyContent}>
            {conversationHistory.length === 0 ? (
              <div className={styles.emptyHistory}>
                <p>No conversation yet</p>
                <p className={styles.emptyHistorySubtext}>Start speaking to begin</p>
              </div>
            ) : (
              <div className={styles.historyList}>
                {conversationHistory.map((item, index) => (
                  <div
                    key={index}
                    className={`${styles.historyItem} ${styles[`historyItem--${item.role}`]}`}
                  >
                    <div className={styles.historyItemHeader}>
                      <span className={styles.historyItemRole}>
                        {item.role === 'user' ? '👤 You' : '🤖 AI'}
                      </span>
                      <span className={styles.historyItemTime}>
                        {item.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                    <div className={styles.historyItemContent}>
                      {item.content}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
      
      {/* Footer Instructions */}
      <footer className={styles.footer}>
        <div className={styles.instructions}>
          <div className={styles.instructionItem}>
            <div className={styles.instructionIcon}>🎤</div>
            <span>Speak naturally - I'll wait for you to finish</span>
          </div>
          <div className={styles.instructionItem}>
            <div className={styles.instructionIcon}>⏸️</div>
            <span>Click the orb to interrupt while I'm speaking</span>
          </div>
          <div className={styles.instructionItem}>
            <div className={styles.instructionIcon}>🔊</div>
            <span>Use headphones for best experience</span>
          </div>
        </div>
      </footer>
    </div>
  );
});

VoiceAssistantPage.displayName = 'VoiceAssistantPage';
