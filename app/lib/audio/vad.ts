/**
 * Voice Activity Detection (VAD) Utilities
 * Detects when user is speaking vs silence/noise
 */

export interface VADConfig {
  onSpeechStart: () => void;
  onSpeechEnd: (audio: Float32Array) => void;
  onVADMisfire: () => void;
  onError?: (error: Error) => void;
}

export interface VADInstance {
  start: () => Promise<void>;
  pause: () => void;
  destroy: () => void;
}

/**
 * Initialize Voice Activity Detection
 * Uses @ricky0123/vad-web for accurate speech detection
 */
export async function initializeVAD(config: VADConfig): Promise<VADInstance> {
  try {
    // Dynamic import to avoid SSR issues
    const { MicVAD } = await import('@ricky0123/vad-web');
    
    console.log('[VAD] Initializing Voice Activity Detection');
    
    const vad = await MicVAD.new({
      onSpeechStart: () => {
        console.log('[VAD] Speech detected - START');
        config.onSpeechStart();
      },
      onSpeechEnd: (audio: Float32Array) => {
        console.log('[VAD] Speech detected - END', audio.length, 'samples');
        config.onSpeechEnd(audio);
      },
      onVADMisfire: () => {
        console.log('[VAD] False positive detected');
        config.onVADMisfire();
      },
      // Tuned for better accuracy
      positiveSpeechThreshold: 0.8,  // Higher = less sensitive to noise
      negativeSpeechThreshold: 0.5,  // When to stop listening
      redemptionFrames: 8,            // Frames to wait before ending
      preSpeechPadFrames: 1,          // Padding before speech
      minSpeechFrames: 3,             // Minimum frames to consider speech
    });
    
    console.log('[VAD] ✅ VAD initialized successfully');
    
    return vad;
  } catch (error) {
    console.error('[VAD] Failed to initialize:', error);
    if (config.onError) {
      config.onError(error as Error);
    }
    throw error;
  }
}

/**
 * Simple fallback VAD using Web Audio API
 * Used when @ricky0123/vad-web is not available
 */
export class SimpleSpeechDetector {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private isDetecting = false;
  private checkInterval: number | null = null;
  
  constructor(
    private onSpeechStart: () => void,
    private onSpeechEnd: () => void,
    private threshold = 0.02 // Volume threshold
  ) {}
  
  async start(stream: MediaStream): Promise<void> {
    this.stream = stream;
    this.audioContext = new AudioContext();
    this.analyser = this.audioContext.createAnalyser();
    
    const source = this.audioContext.createMediaStreamSource(stream);
    source.connect(this.analyser);
    
    this.analyser.fftSize = 2048;
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    let isSpeaking = false;
    let silenceFrames = 0;
    const SILENCE_THRESHOLD = 10; // Frames of silence before stopping
    
    this.checkInterval = window.setInterval(() => {
      if (!this.analyser) return;
      
      this.analyser.getByteTimeDomainData(dataArray);
      
      // Calculate volume
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        const normalized = (dataArray[i] - 128) / 128;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / bufferLength);
      
      if (rms > this.threshold) {
        if (!isSpeaking) {
          isSpeaking = true;
          silenceFrames = 0;
          this.onSpeechStart();
        }
      } else if (isSpeaking) {
        silenceFrames++;
        if (silenceFrames > SILENCE_THRESHOLD) {
          isSpeaking = false;
          silenceFrames = 0;
          this.onSpeechEnd();
        }
      }
    }, 100); // Check every 100ms
  }
  
  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    
    this.analyser = null;
    this.stream = null;
  }
}
