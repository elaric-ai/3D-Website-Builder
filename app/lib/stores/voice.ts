/**
 * Voice Mode State Management
 * Manages voice AI agent state using nanostores
 */

import { atom } from 'nanostores';
import type { VoiceModeState, VoiceSettings, VoiceError } from '~/types/voice';

// Default voice settings
const DEFAULT_SETTINGS: VoiceSettings = {
  selectedVoice: 'NtS6nEHDYMQC9QczMQuq', // Default ElevenLabs voice
  speed: 1.0,
  volume: 80,
  autoPlay: true,
  pushToTalk: false
};

// Load settings from localStorage if available
function loadSettings(): VoiceSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  
  try {
    const saved = localStorage.getItem('voice-settings');
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    }
  } catch (error) {
    console.error('[VOICE-STORE] Error loading settings:', error);
  }
  
  return DEFAULT_SETTINGS;
}

// Save settings to localStorage
function saveSettings(settings: VoiceSettings) {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.setItem('voice-settings', JSON.stringify(settings));
  } catch (error) {
    console.error('[VOICE-STORE] Error saving settings:', error);
  }
}

// Voice mode state
export const voiceState = atom<VoiceModeState>({
  isActive: false,
  isListening: false,
  isSpeaking: false,
  isProcessing: false,
  currentTranscript: '',
  error: null
});

// Voice settings
export const voiceSettings = atom<VoiceSettings>(loadSettings());

// Actions
export const voiceActions = {
  // Activate voice mode
  activate() {
    voiceState.set({
      ...voiceState.get(),
      isActive: true,
      error: null
    });
  },
  
  // Deactivate voice mode
  deactivate() {
    voiceState.set({
      isActive: false,
      isListening: false,
      isSpeaking: false,
      isProcessing: false,
      currentTranscript: '',
      error: null
    });
  },
  
  // Start listening
  startListening() {
    voiceState.set({
      ...voiceState.get(),
      isListening: true,
      isProcessing: false,
      currentTranscript: ''
    });
  },
  
  // Stop listening
  stopListening() {
    voiceState.set({
      ...voiceState.get(),
      isListening: false
    });
  },
  
  // Start processing
  startProcessing() {
    voiceState.set({
      ...voiceState.get(),
      isProcessing: true,
      isListening: false
    });
  },
  
  // Stop processing
  stopProcessing() {
    voiceState.set({
      ...voiceState.get(),
      isProcessing: false
    });
  },
  
  // Start speaking
  startSpeaking() {
    voiceState.set({
      ...voiceState.get(),
      isSpeaking: true
    });
  },
  
  // Stop speaking
  stopSpeaking() {
    voiceState.set({
      ...voiceState.get(),
      isSpeaking: false
    });
  },
  
  // Update transcript
  updateTranscript(transcript: string) {
    voiceState.set({
      ...voiceState.get(),
      currentTranscript: transcript
    });
  },
  
  // Set error
  setError(error: VoiceError) {
    voiceState.set({
      ...voiceState.get(),
      error,
      isListening: false,
      isProcessing: false,
      isSpeaking: false
    });
  },
  
  // Clear error
  clearError() {
    voiceState.set({
      ...voiceState.get(),
      error: null
    });
  },
  
  // Update settings
  updateSettings(updates: Partial<VoiceSettings>) {
    const newSettings = {
      ...voiceSettings.get(),
      ...updates
    };
    voiceSettings.set(newSettings);
    saveSettings(newSettings);
  },
  
  // Reset settings to defaults
  resetSettings() {
    voiceSettings.set(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS);
  }
};
