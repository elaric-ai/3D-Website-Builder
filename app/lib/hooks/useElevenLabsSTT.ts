/**
 * ElevenLabs Speech-to-Text Hook
 * Uses ElevenLabs Scribe API for reliable speech recognition
 * HTTP-based implementation (works with Cloudflare Workers)
 */

import { useState, useCallback, useRef, useEffect } from 'react';

interface UseElevenLabsSTTOptions {
  continuous?: boolean;
  interimResults?: boolean;
  language?: string;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onError?: (error: string) => void;
}

export function useElevenLabsSTT(options: UseElevenLabsSTTOptions = {}) {
  const {
    continuous = true,
    interimResults = true,
    language = 'en',
    onTranscript,
    onError
  } = options;
  
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isDetectingSpeech, setIsDetectingSpeech] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0); // 0-100
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const processingRef = useRef(false);
  const continuousIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isListeningRef = useRef(false);
  const accumulatedTranscriptRef = useRef<string>('');
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const errorCountRef = useRef(0); // Track consecutive errors
  const MAX_CONSECUTIVE_ERRORS = 3; // Stop after 3 consecutive errors
  
  /**
   * Process audio chunks and send to ElevenLabs
   */
  const processAudioChunks = useCallback(async () => {
    if (processingRef.current || audioChunksRef.current.length === 0) {
      return;
    }
    
    processingRef.current = true;
    
    try {
      // Combine audio chunks into single blob
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm;codecs=opus' });
      
      // CRITICAL: Clear chunks immediately to prevent reprocessing
      audioChunksRef.current = [];
      
      // Skip if audio is too small (need at least 0.3 seconds of audio at 128kbps)
      // 128kbps = 16KB/sec, so 0.3 sec = ~5KB minimum
      if (audioBlob.size < 5000) {
        console.log('[ELEVENLABS-STT] Skipping small audio chunk:', audioBlob.size, 'bytes (need 5000+ for valid audio)');
        setIsDetectingSpeech(false);
        processingRef.current = false;
        return;
      }
      
      // We have enough audio - show that we're detecting speech
      setIsDetectingSpeech(true);
      console.log('[ELEVENLABS-STT] Processing audio chunk, size:', audioBlob.size);
      
      // Send the blob directly as multipart/form-data
      // This preserves the audio format better than base64 conversion
      const formData = new FormData();
      formData.append('audio', audioBlob, 'audio.webm');
      formData.append('language', language);
      
      // Send to backend API
      const response = await fetch('/api/voice/stt', {
        method: 'POST',
        body: formData // Send as FormData, not JSON
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(errorData.error || 'STT request failed');
      }
      
      const data = await response.json() as { success: boolean; transcript?: string };
      
      if (data.success && data.transcript && data.transcript.trim()) {
        const transcriptText = data.transcript.trim();
        
        // Filter out non-speech transcripts and echo
        const nonSpeechPatterns = [
          '[background noise]',
          '[silence]',
          '[music]',
          '[inaudible]',
          '[outro jingle]',
          '[pause]',
          '[intro jingle]',
          '[jingle]',
          '[clicking]',
          '(background noise)',
          '(silence)',
          '(music)',
          '(inaudible)',
          'hello! how can i help you today',
          'how can i help you',
          'take care',
          'come back anytime',
          'see you later',
          'still here whenever',
          "i'm here! just type when you're ready",
          "just let me know what you'd like to build",
          'haha',
          'just type when',
          "i'm here"
        ];
        
        const isNonSpeech = nonSpeechPatterns.some(pattern => 
          transcriptText.toLowerCase().includes(pattern.toLowerCase())
        );
        
        if (isNonSpeech) {
          console.log('[ELEVENLABS-STT] Ignoring non-speech/echo transcript:', transcriptText);
          processingRef.current = false;
          return;
        }
        
        // Also filter if transcript is too similar to common AI responses
        const aiResponsePatterns = [
          /still here/i,
          /just type/i,
          /i'm here/i,
          /let me know/i,
          /ready to/i
        ];
        
        const isAIEcho = aiResponsePatterns.some(pattern => pattern.test(transcriptText));
        
        if (isAIEcho) {
          console.log('[ELEVENLABS-STT] Ignoring AI echo:', transcriptText);
          processingRef.current = false;
          return;
        }
        
        // Also ignore very short transcripts (likely noise)
        if (transcriptText.length < 3) {
          console.log('[ELEVENLABS-STT] Ignoring short transcript:', transcriptText);
          processingRef.current = false;
          return;
        }
        
        console.log('[ELEVENLABS-STT] ✅ Transcript chunk:', transcriptText);
        
        // Reset error count on success
        errorCountRef.current = 0;
        
        // Accumulate transcript instead of sending immediately
        accumulatedTranscriptRef.current += (accumulatedTranscriptRef.current ? ' ' : '') + transcriptText;
        console.log('[ELEVENLABS-STT] Accumulated so far:', accumulatedTranscriptRef.current);
        
        // Clear any existing silence timer
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
        
        // Set new silence timer - wait 3 seconds of silence before sending
        silenceTimerRef.current = setTimeout(() => {
          const finalTranscript = accumulatedTranscriptRef.current.trim();
          if (finalTranscript) {
            console.log('[ELEVENLABS-STT] ✅ Final transcript after 3s silence:', finalTranscript);
            
            // Update state
            setTranscript(prev => prev + ' ' + finalTranscript);
            
            // Call callback with final transcript
            onTranscript?.(finalTranscript, true);
            
            // Reset accumulated transcript
            accumulatedTranscriptRef.current = '';
            setIsDetectingSpeech(false);
          }
        }, 3000); // 3 seconds of silence before sending (increased for natural pauses)
      } else {
        // No transcript - reset detection state
        setIsDetectingSpeech(false);
      }
    } catch (error) {
      console.error('[ELEVENLABS-STT] Error processing audio:', error);
      const errorMessage = error instanceof Error ? error.message : 'Speech recognition failed';
      
      // Increment error count
      errorCountRef.current++;
      console.log('[ELEVENLABS-STT] Error count:', errorCountRef.current, '/', MAX_CONSECUTIVE_ERRORS);
      
      // If we've hit max consecutive errors, stop the recorder to prevent infinite loop
      if (errorCountRef.current >= MAX_CONSECUTIVE_ERRORS) {
        console.error('[ELEVENLABS-STT] ❌ Max consecutive errors reached, stopping recorder');
        onError?.('Speech recognition failed after multiple attempts. Please try again.');
        
        // Stop the recorder
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
          mediaRecorderRef.current = null;
        }
        
        // Stop listening
        setIsListening(false);
        isListeningRef.current = false;
      } else {
        // Just report the error but keep trying
        onError?.(errorMessage);
      }
    } finally {
      processingRef.current = false;
    }
  }, [language, onTranscript, onError]);
  
  /**
   * Start listening
   */
  const startListening = useCallback(async () => {
    try {
      console.log('[ELEVENLABS-STT] Starting speech recognition');
      
      // Reset error count when starting fresh
      errorCountRef.current = 0;
      
      // Get microphone access with echo cancellation
      // Request specific device if available, otherwise use default
      if (!streamRef.current) {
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
        streamRef.current = stream;
        
        // Log which device is being used
        const audioTrack = stream.getAudioTracks()[0];
        const settings = audioTrack.getSettings();
        console.log('[ELEVENLABS-STT] Microphone stream obtained:', {
          deviceId: settings.deviceId,
          label: audioTrack.label,
          echoCancellation: settings.echoCancellation,
          noiseSuppression: settings.noiseSuppression,
          autoGainControl: settings.autoGainControl
        });
        
        // Set up audio level monitoring
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        audioContextRef.current = new AudioContextClass();
        analyserRef.current = audioContextRef.current.createAnalyser();
        const source = audioContextRef.current.createMediaStreamSource(stream);
        source.connect(analyserRef.current);
        analyserRef.current.fftSize = 256;
        
        // Start monitoring audio level
        const monitorAudioLevel = () => {
          if (!analyserRef.current || !isListeningRef.current) {
            setAudioLevel(0);
            return;
          }
          
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(dataArray);
          
          // Calculate average volume
          const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
          const level = Math.min(100, (average / 128) * 100);
          setAudioLevel(Math.round(level));
          
          animationFrameRef.current = requestAnimationFrame(monitorAudioLevel);
        };
        
        monitorAudioLevel();
        console.log('[ELEVENLABS-STT] Audio level monitoring started');
      }
      
      // Stop any existing recorder first
      if (mediaRecorderRef.current) {
        console.log('[ELEVENLABS-STT] Stopping existing recorder');
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        mediaRecorderRef.current = null;
      }
      
      // Clear any existing interval
      if (continuousIntervalRef.current) {
        clearInterval(continuousIntervalRef.current);
        continuousIntervalRef.current = null;
      }
      
      // Reset audio chunks
      audioChunksRef.current = [];
      
      // Create media recorder with best supported format
      // Try formats in order of preference for ElevenLabs compatibility
      let mimeType = 'audio/webm;codecs=opus';
      const supportedTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      
      for (const type of supportedTypes) {
        if (MediaRecorder.isTypeSupported(type)) {
          mimeType = type;
          break;
        }
      }
      
      const mediaRecorder = new MediaRecorder(streamRef.current, {
        mimeType,
        audioBitsPerSecond: 128000 // 128 kbps for good quality
      });
      mediaRecorderRef.current = mediaRecorder;
      console.log('[ELEVENLABS-STT] MediaRecorder created with mimeType:', mimeType);
      
      // Collect audio chunks - accumulate until we have enough, then process
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          console.log('[ELEVENLABS-STT] Audio chunk received, size:', event.data.size);
          audioChunksRef.current.push(event.data);
          
          // Calculate total accumulated size
          const totalSize = audioChunksRef.current.reduce((sum, chunk) => sum + chunk.size, 0);
          console.log('[ELEVENLABS-STT] Total accumulated:', totalSize, 'bytes');
          
          // Process when we have enough audio (at least 0.5 seconds worth)
          // Don't process every chunk - wait for substantial audio
          if (totalSize >= 50000 && !processingRef.current) { // ~3 seconds at 128kbps
            console.log('[ELEVENLABS-STT] Enough audio accumulated, processing...');
            processAudioChunks();
          }
        }
      };
      
      // Process chunks when recording stops (for cleanup)
      mediaRecorder.onstop = () => {
        console.log('[ELEVENLABS-STT] MediaRecorder stopped');
        if (audioChunksRef.current.length > 0 && !processingRef.current) {
          processAudioChunks();
        }
      };
      
      // Start recording - use timeslice for automatic chunking
      if (continuous) {
        // Start recording continuously
        mediaRecorder.start();
        console.log('[ELEVENLABS-STT] MediaRecorder started in continuous mode');
        
        // Stop and restart every 3 seconds to get complete audio files
        // This ensures each recording has proper webm headers
        continuousIntervalRef.current = setInterval(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            console.log('[ELEVENLABS-STT] Stopping recorder to get complete audio file');
            mediaRecorderRef.current.stop();
            
            // Restart after a brief pause
            setTimeout(() => {
              if (isListeningRef.current && streamRef.current) {
                const newRecorder = new MediaRecorder(streamRef.current, {
                  mimeType,
                  audioBitsPerSecond: 128000
                });
                
                // Reattach event handlers
                newRecorder.ondataavailable = mediaRecorder.ondataavailable;
                newRecorder.onstop = mediaRecorder.onstop;
                
                mediaRecorderRef.current = newRecorder;
                newRecorder.start();
                console.log('[ELEVENLABS-STT] Recorder restarted');
              }
            }, 100); // 100ms pause
          }
        }, 3000); // Every 3 seconds
      } else {
        // Single recording mode
        mediaRecorder.start();
        console.log('[ELEVENLABS-STT] MediaRecorder started in single mode');
      }
      
      setIsListening(true);
      isListeningRef.current = true;
      console.log('[ELEVENLABS-STT] ✅ Started listening');
      
      return true;
    } catch (error) {
      console.error('[ELEVENLABS-STT] Error starting:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to start speech recognition';
      onError?.(errorMessage);
      return false;
    }
  }, [continuous, processAudioChunks, onError]);
  
  /**
   * Stop listening
   */
  const stopListening = useCallback(() => {
    console.log('[ELEVENLABS-STT] Stopping speech recognition');
    
    // Update ref first
    isListeningRef.current = false;
    
    // Stop audio level monitoring
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setAudioLevel(0);
    
    // Clear silence timer
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    
    // Clear accumulated transcript
    accumulatedTranscriptRef.current = '';
    
    // Clear interval
    if (continuousIntervalRef.current) {
      clearInterval(continuousIntervalRef.current);
      continuousIntervalRef.current = null;
    }
    
    // Stop media recorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    
    setIsListening(false);
    console.log('[ELEVENLABS-STT] ✅ Stopped listening');
  }, []);
  
  /**
   * Reset transcript
   */
  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    audioChunksRef.current = [];
    accumulatedTranscriptRef.current = '';
    
    // Clear silence timer
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    
    console.log('[ELEVENLABS-STT] Transcript reset');
  }, []);
  
  /**
   * Cleanup on unmount ONLY
   */
  useEffect(() => {
    return () => {
      // Only cleanup on unmount, not on state changes
      if (isListeningRef.current) {
        console.log('[ELEVENLABS-STT] Cleanup on unmount');
        stopListening();
      }
      
      // Stop media stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      
      // Close audio context
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []); // Empty deps - only run on mount/unmount
  
  return {
    isListening,
    transcript,
    interimTranscript,
    isDetectingSpeech,
    audioLevel,
    startListening,
    stopListening,
    resetTranscript,
    isSupported: true // Always supported (server-side)
  };
}
