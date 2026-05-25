/**
 * Voice AI Agent Type Definitions
 * Types for ElevenLabs voice integration
 */

export interface VoiceSettings {
  selectedVoice: string;
  speed: number; // 0.5 - 2.0
  volume: number; // 0 - 100
  autoPlay: boolean;
  pushToTalk: boolean;
}

export interface VoiceModeState {
  isActive: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  currentTranscript: string;
  error: VoiceError | null;
}

export enum VoiceErrorType {
  MICROPHONE_DENIED = 'microphone_denied',
  NETWORK_ERROR = 'network_error',
  API_ERROR = 'api_error',
  BROWSER_UNSUPPORTED = 'browser_unsupported',
  SESSION_EXPIRED = 'session_expired',
  UNKNOWN = 'unknown'
}

export interface VoiceError {
  type: VoiceErrorType;
  message: string;
  recoverable: boolean;
}

export enum VoiceButtonState {
  INACTIVE = 'inactive',
  LISTENING = 'listening',
  PROCESSING = 'processing',
  SPEAKING = 'speaking'
}

export interface TTSRequest {
  text: string;
  voiceId?: string;
  speed?: number;
}

export interface TTSResponse {
  audioData: string; // base64 encoded audio
  duration: number; // Duration in seconds
}

export interface VoiceInfo {
  voice_id: string;
  name: string;
  category: string;
  description?: string;
}

export interface VoicesResponse {
  voices: VoiceInfo[];
}
