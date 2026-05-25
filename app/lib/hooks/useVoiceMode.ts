/**
 * Voice Mode Hook
 * Manages voice AI agent functionality
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { voiceState, voiceSettings, voiceActions } from '~/lib/stores/voice';
import { VoiceErrorType } from '~/types/voice';
import type { VoiceError } from '~/types/voice';
import { toast } from 'react-toastify';
import { useBrowserSTT } from './useBrowserSTT';

interface UseVoiceModeOptions {
  onTranscriptComplete?: (transcript: string) => void;
}

export function useVoiceMode(options: UseVoiceModeOptions = {}) {
  const { onTranscriptComplete } = options;
  
  const state = useStore(voiceState);
  const settings = useStore(voiceSettings);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const currentAudioRef = useRef<AudioBufferSourceNode | null>(null);
  const sendTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Speech recognition - Using Browser STT (FREE, real-time)
  const speechRecognition = useBrowserSTT({
    continuous: !settings.pushToTalk,
    interimResults: true,
    language: 'en-US',
    onTranscript: (transcript, isFinal) => {
      if (isFinal) {
        // Final transcript - wait 2 seconds before sending to allow user to continue
        console.log('[VOICE-MODE] Final transcript received, waiting 2s before sending:', transcript);
        voiceActions.updateTranscript(transcript);
        
        // Clear any existing timeout
        if (sendTimeoutRef.current) {
          clearTimeout(sendTimeoutRef.current);
        }
        
        // Wait 2 seconds before sending
        sendTimeoutRef.current = setTimeout(() => {
          console.log('[VOICE-MODE] 2s elapsed, sending transcript to AI');
          
          // In continuous mode, don't stop - just update state to processing
          voiceActions.startProcessing();
          
          // Send to chat
          onTranscriptComplete?.(transcript);
          
          // Reset after a short delay
          setTimeout(() => {
            speechRecognition.resetTranscript();
            voiceActions.updateTranscript('');
          }, 500);
        }, 2000); // 2 second delay
      } else {
        // Interim transcript - just display
        voiceActions.updateTranscript(transcript);
        
        // Clear any pending send timeout (user is still speaking)
        if (sendTimeoutRef.current) {
          clearTimeout(sendTimeoutRef.current);
          sendTimeoutRef.current = null;
        }
      }
    },
    onError: (error) => {
      console.error('[VOICE-MODE] Speech recognition error:', error);
      const voiceError: VoiceError = {
        type: VoiceErrorType.UNKNOWN,
        message: error,
        recoverable: true
      };
      voiceActions.setError(voiceError);
      toast.error(error);
    }
  });
  
  /**
   * Pre-initialize resources (call on mount to make activation instant)
   */
  const preInitialize = useCallback(async () => {
    try {
      console.log('[VOICE-MODE] Pre-initializing resources');
      
      // Create audio context early
      if (!audioContextRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        audioContextRef.current = new AudioContextClass();
        console.log('[VOICE-MODE] ✅ Audio context pre-created');
      }
      
      // Request microphone permission early (but don't start listening yet)
      try {
        const constraints: MediaStreamConstraints = {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            // Let browser choose best available device (prioritizes headset/earphone mics)
            deviceId: undefined
          }
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        mediaStreamRef.current = stream;
        
        // Log which device is being used
        const audioTrack = stream.getAudioTracks()[0];
        const settings = audioTrack.getSettings();
        console.log('[VOICE-MODE] ✅ Microphone pre-initialized:', {
          deviceId: settings.deviceId,
          label: audioTrack.label,
          echoCancellation: settings.echoCancellation
        });
      } catch (error) {
        console.log('[VOICE-MODE] Microphone permission not granted yet (will request on activation)');
      }
    } catch (error) {
      console.error('[VOICE-MODE] Error pre-initializing:', error);
    }
  }, []);
  
  /**
   * Check if browser supports voice mode
   */
  const checkBrowserSupport = useCallback((): boolean => {
    const hasMediaDevices = !!(navigator.mediaDevices?.getUserMedia);
    const hasAudioContext = !!(window.AudioContext || (window as any).webkitAudioContext);
    const hasWebSocket = !!window.WebSocket;
    
    return hasMediaDevices && hasAudioContext && hasWebSocket;
  }, []);
  
  /**
   * Check if ElevenLabs is configured
   */
  const checkConfiguration = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/voice/elevenlabs?action=check');
      const data = await response.json();
      return data.configured;
    } catch (error) {
      console.error('[VOICE-MODE] Error checking configuration:', error);
      return false;
    }
  }, []);
  
  /**
   * Initialize voice mode
   */
  const initialize = useCallback(async () => {
    try {
      console.log('[VOICE-MODE] Initializing voice mode');
      
      // Check browser support
      if (!checkBrowserSupport()) {
        const error: VoiceError = {
          type: VoiceErrorType.BROWSER_UNSUPPORTED,
          message: 'Your browser does not support voice mode. Please use Chrome, Firefox, or Safari.',
          recoverable: false
        };
        voiceActions.setError(error);
        toast.error(error.message);
        return false;
      }
      
      // Check speech recognition support (always supported with ElevenLabs)
      if (!speechRecognition.isSupported) {
        const error: VoiceError = {
          type: VoiceErrorType.BROWSER_UNSUPPORTED,
          message: 'Speech recognition not available. Please check your internet connection.',
          recoverable: false
        };
        voiceActions.setError(error);
        toast.error(error.message);
        return false;
      }
      
      // Check if ElevenLabs is configured (for TTS)
      const isConfigured = await checkConfiguration();
      if (!isConfigured) {
        console.warn('[VOICE-MODE] ElevenLabs not configured - TTS will be disabled');
        toast.warning('Voice output disabled. Text-to-speech not configured.');
      }
      
      // Request microphone permission (if not already granted)
      if (!mediaStreamRef.current) {
        try {
          const constraints: MediaStreamConstraints = {
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              // Let browser choose best available device (prioritizes headset/earphone mics)
              deviceId: undefined
            }
          };
          
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          mediaStreamRef.current = stream;
          
          // Log which device is being used
          const audioTrack = stream.getAudioTracks()[0];
          const settings = audioTrack.getSettings();
          console.log('[VOICE-MODE] ✅ Microphone access granted:', {
            deviceId: settings.deviceId,
            label: audioTrack.label,
            echoCancellation: settings.echoCancellation
          });
        } catch (error: any) {
          console.error('[VOICE-MODE] Microphone access denied:', error);
          const voiceError: VoiceError = {
            type: VoiceErrorType.MICROPHONE_DENIED,
            message: 'Microphone access denied. Please enable microphone in browser settings.',
            recoverable: true
          };
          voiceActions.setError(voiceError);
          toast.error(voiceError.message, {
            autoClose: 5000
          });
          return false;
        }
      } else {
        console.log('[VOICE-MODE] ✅ Using pre-initialized microphone');
      }
      
      // Create audio context (if not already created)
      if (!audioContextRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        audioContextRef.current = new AudioContextClass();
        console.log('[VOICE-MODE] ✅ Audio context created');
      } else {
        console.log('[VOICE-MODE] ✅ Using pre-initialized audio context');
      }
      
      // Activate voice mode
      voiceActions.activate();
      console.log('[VOICE-MODE] ✅ Voice mode activated');
      
      // Small delay before starting recognition to ensure everything is ready
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Start listening
      const started = speechRecognition.startListening();
      if (started) {
        voiceActions.startListening();
        toast.success('Voice mode activated. Start speaking!', {
          autoClose: 2000
        });
      }
      
      return true;
    } catch (error) {
      console.error('[VOICE-MODE] Error initializing:', error);
      const voiceError: VoiceError = {
        type: VoiceErrorType.UNKNOWN,
        message: 'Failed to initialize voice mode. Please try again.',
        recoverable: true
      };
      voiceActions.setError(voiceError);
      toast.error(voiceError.message);
      return false;
    }
  }, [checkBrowserSupport, checkConfiguration, speechRecognition]);
  
  /**
   * Play audio response
   */
  const playResponse = useCallback(async (text: string) => {
    try {
      // CRITICAL: Stop any currently playing audio FIRST to prevent overlapping
      if (currentAudioRef.current) {
        console.log('[VOICE-MODE] 🛑 Stopping previous audio to prevent overlap');
        try {
          currentAudioRef.current.stop(0); // Stop immediately
          currentAudioRef.current.disconnect();
        } catch (e) {
          console.log('[VOICE-MODE] Previous audio already stopped or disconnected');
        }
        currentAudioRef.current = null;
      }
      
      // Also update state to stop speaking
      voiceActions.stopSpeaking();
      
      // Check if voice mode is still active
      if (!voiceState.get().isActive) {
        console.log('[VOICE-MODE] Voice mode deactivated, skipping playback');
        return;
      }
      
      // Ensure audio context exists
      if (!audioContextRef.current) {
        console.warn('[VOICE-MODE] Audio context not initialized - creating now');
        
        try {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          audioContextRef.current = new AudioContextClass();
          console.log('[VOICE-MODE] ✅ Audio context created on-demand');
        } catch (error) {
          console.error('[VOICE-MODE] Failed to create audio context:', error);
          toast.error('Failed to initialize audio playback');
          voiceActions.stopSpeaking();
          return;
        }
      }
      
      // Resume audio context if suspended (required by browser autoplay policies)
      if (audioContextRef.current.state === 'suspended') {
        console.log('[VOICE-MODE] Resuming suspended audio context');
        await audioContextRef.current.resume();
      }
      
      // Check if ElevenLabs is configured
      const isConfigured = await checkConfiguration();
      if (!isConfigured) {
        console.warn('[VOICE-MODE] ElevenLabs not configured - skipping TTS');
        toast.warning('Text-to-speech not configured. Add ELEVENLABS_API_KEY to enable voice output.');
        voiceActions.stopSpeaking();
        return;
      }
      
      console.log('[VOICE-MODE] Converting text to speech');
      voiceActions.stopProcessing(); // Stop processing state
      voiceActions.startSpeaking();
      
      // Stop speech recognition while AI is speaking to avoid capturing AI voice
      if (speechRecognition.isListening) {
        console.log('[VOICE-MODE] Stopping STT during playback');
        speechRecognition.stopListening();
      }
      
      // Call TTS API
      const response = await fetch('/api/voice/elevenlabs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceId: settings.selectedVoice,
          speed: settings.speed
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'TTS request failed');
      }
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'TTS failed');
      }
      
      console.log('[VOICE-MODE] ✅ Received audio data');
      
      // Check again if voice mode is still active (user might have closed it)
      if (!voiceState.get().isActive) {
        console.log('[VOICE-MODE] Voice mode deactivated during TTS, skipping playback');
        voiceActions.stopSpeaking();
        return;
      }
      
      // Verify audio context still exists
      if (!audioContextRef.current) {
        throw new Error('Audio context was destroyed');
      }
      
      // Decode base64 audio
      const audioData = Uint8Array.from(atob(data.audioData), c => c.charCodeAt(0));
      
      // Decode audio buffer
      const audioBuffer = await audioContextRef.current.decodeAudioData(audioData.buffer);
      
      // Create audio source
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      
      // Create gain node for volume control
      const gainNode = audioContextRef.current.createGain();
      gainNode.gain.value = settings.volume / 100;
      
      // Connect nodes
      source.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);
      
      // Handle playback end
      source.onended = () => {
        console.log('[VOICE-MODE] ✅ Playback finished');
        voiceActions.stopSpeaking();
        currentAudioRef.current = null;
        
        // In continuous mode, restart speech recognition with delay to avoid echo
        if (voiceState.get().isActive) {
          console.log('[VOICE-MODE] Playback finished, waiting before restarting STT');
          voiceActions.startListening();
          
          // Wait 1 second after playback to ensure no echo
          setTimeout(() => {
            if (voiceState.get().isActive && !speechRecognition.isListening) {
              console.log('[VOICE-MODE] Restarting STT after playback (with echo prevention delay)');
              speechRecognition.startListening();
            }
          }, 1000); // 1 second delay to prevent echo
        }
      };
      
      // Play audio
      source.start();
      currentAudioRef.current = source;
      
      console.log('[VOICE-MODE] ✅ Playing audio');
    } catch (error) {
      console.error('[VOICE-MODE] Error playing response:', error);
      voiceActions.stopSpeaking();
      toast.error('Failed to play voice response');
    }
  }, [settings, checkConfiguration]);
  
  /**
   * Stop current playback
   */
  const stopPlayback = useCallback(() => {
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.stop();
        currentAudioRef.current = null;
        voiceActions.stopSpeaking();
        console.log('[VOICE-MODE] Playback stopped');
      } catch (error) {
        console.error('[VOICE-MODE] Error stopping playback:', error);
      }
    }
  }, []);
  
  /**
   * Toggle mute (stop/start STT)
   */
  const toggleMute = useCallback(() => {
    if (speechRecognition.isListening) {
      console.log('[VOICE-MODE] Muting microphone');
      speechRecognition.stopListening();
      voiceActions.updateTranscript('');
      toast.info('Microphone muted', { autoClose: 1000 });
    } else {
      console.log('[VOICE-MODE] Unmuting microphone');
      speechRecognition.startListening();
      toast.info('Microphone active', { autoClose: 1000 });
    }
  }, [speechRecognition]);
  
  /**
   * Cancel current transcript (clear accumulated text)
   */
  const cancelTranscript = useCallback(() => {
    console.log('[VOICE-MODE] Canceling transcript');
    
    // Clear any pending send timeout
    if (sendTimeoutRef.current) {
      clearTimeout(sendTimeoutRef.current);
      sendTimeoutRef.current = null;
    }
    
    speechRecognition.resetTranscript();
    voiceActions.updateTranscript('');
    toast.info('Transcript canceled', { autoClose: 1000 });
  }, [speechRecognition]);
  
  /**
   * Cleanup resources
   */
  const cleanup = useCallback(() => {
    console.log('[VOICE-MODE] Cleaning up resources');
    
    // Clear any pending send timeout
    if (sendTimeoutRef.current) {
      clearTimeout(sendTimeoutRef.current);
      sendTimeoutRef.current = null;
    }
    
    // Stop speech recognition
    if (speechRecognition.isListening) {
      speechRecognition.stopListening();
    }
    
    // Stop playback
    stopPlayback();
    
    // Stop media stream
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    
    // Close audio context
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    
    // Deactivate voice mode
    voiceActions.deactivate();
    
    console.log('[VOICE-MODE] ✅ Cleanup complete');
  }, [stopPlayback, speechRecognition]);
  
  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      if (voiceState.get().isActive) {
        cleanup();
      }
    };
  }, []); // Empty deps - only run on mount/unmount
  
  return {
    // State
    ...state,
    settings,
    
    // Speech recognition state - use from speechRecognition hook
    isListening: speechRecognition.isListening,
    isDetectingSpeech: speechRecognition.isDetectingSpeech,
    audioLevel: speechRecognition.audioLevel,
    transcript: speechRecognition.transcript,
    interimTranscript: speechRecognition.interimTranscript,
    
    // Actions
    preInitialize,
    initialize,
    cleanup,
    playResponse,
    stopPlayback,
    startListening: speechRecognition.startListening,
    stopListening: speechRecognition.stopListening,
    resetTranscript: speechRecognition.resetTranscript,
    toggleMute,
    cancelTranscript,
    
    // Helpers
    checkBrowserSupport,
    checkConfiguration,
    isSpeechSupported: speechRecognition.isSupported
  };
}
