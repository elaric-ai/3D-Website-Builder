import { useStore } from '@nanostores/react';
import type { Message } from 'ai';
import { useChat } from 'ai/react';
import { useAnimate } from 'framer-motion';
import { memo, useEffect, useRef, useState } from 'react';
import { cssTransition, toast, ToastContainer } from 'react-toastify';
import { useMessageParser, usePromptEnhancer, useShortcuts, useSnapScroll } from '~/lib/hooks';
import { useChatHistory, currentProjectId, chatId, currentProjectType } from '~/lib/persistence';
import { chatStore } from '~/lib/stores/chat';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { autoFixRequest, clearAutoFixRequest } from '~/lib/stores/autofix';
import { designContextGenerator } from '~/lib/design-mode/design-context';
import { fileModificationsToHTML } from '~/utils/diff';
import { cubicEasingFn } from '~/utils/easings';
import { createScopedLogger, renderLogger } from '~/utils/logger';
import { BaseChat } from './BaseChat';
import { VoiceAgentMode } from './VoiceAgentMode';
import { useVoiceMode } from '~/lib/hooks/useVoiceMode';
import { ClientOnly } from 'remix-utils/client-only';
import type { Attachment } from '~/types/attachments';
import { userStore } from '~/lib/stores/user';
import { workflow3dStore, updateWorkflow3D, resetWorkflow3D, saveWorkflow3DToDB, loadWorkflow3DFromDB, clearWorkflow3DFromDB } from '~/lib/stores/workflow3d';
import { truncateAfterMessageId } from '~/lib/stores/checkpoint';

const toastAnimation = cssTransition({
  enter: 'animated fadeInRight',
  exit: 'animated fadeOutRight',
});

const logger = createScopedLogger('Chat');

export function Chat() {
  renderLogger.trace('Chat');

  const { ready, initialMessages, storeMessageHistory } = useChatHistory();

  return (
    <>
      {ready && <ChatImpl initialMessages={initialMessages} storeMessageHistory={storeMessageHistory} />}
      <ToastContainer
        closeButton={({ closeToast }) => {
          return (
            <button className="Toastify__close-button" onClick={closeToast}>
              <div className="i-ph:x text-lg" />
            </button>
          );
        }}
        icon={({ type }) => {
          /**
           * @todo Handle more types if we need them. This may require extra color palettes.
           */
          switch (type) {
            case 'success': {
              return <div className="i-ph:check-bold text-bolt-elements-icon-success text-2xl" />;
            }
            case 'error': {
              return <div className="i-ph:warning-circle-bold text-bolt-elements-icon-error text-2xl" />;
            }
          }

          return undefined;
        }}
        position="bottom-right"
        pauseOnFocusLoss
        transition={toastAnimation}
      />
    </>
  );
}

interface ChatProps {
  initialMessages: Message[];
  storeMessageHistory: (messages: Message[], usageMetadata?: {
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    cost?: number;
    creditsUsed?: number;  // Add credits field
  }) => Promise<void>;
}

export const ChatImpl = memo(({ initialMessages, storeMessageHistory }: ChatProps) => {
  useShortcuts();

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [chatStarted, setChatStarted] = useState(initialMessages.length > 0);

  const { showChat } = useStore(chatStore);
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  
  // Fetch user directly in this component
  const [currentUserId, setCurrentUserId] = useState<string>('');
  
  // Project type from atom
  const projectType = useStore(currentProjectType);
  
  // Subscribe directly to currentProjectId atom - this will update on every change
  const projectIdState = useStore(currentProjectId);
  
  // Handler to update project type
  const handleProjectTypeChange = (newType: 'ecommerce' | 'custom' | null) => {
    console.log('[Chat] Project type changed to:', newType);
    currentProjectType.set(newType);
  };
  
  useEffect(() => {
    console.log('[Chat] Fetching user data...');
    fetch('/api/auth/user')
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          console.log('[Chat] ✅ User logged in:', data.user.id);
          setCurrentUserId(data.user.id);
          console.log('[Chat] ✅ currentUserId state updated to:', data.user.id);
        } else {
          console.log('[Chat] ❌ No user logged in');
          setCurrentUserId('');
        }
      })
      .catch(err => {
        console.error('[Chat] ❌ Failed to fetch user:', err);
        setCurrentUserId('');
      });
  }, []);
  
  // Debug log whenever currentUserId changes
  useEffect(() => {
    console.log('[Chat] 🔄 currentUserId changed to:', currentUserId, '(length:', currentUserId.length, ')');
  }, [currentUserId]);

  const [animationScope, animate] = useAnimate();

  // Track usage data per message
  const [usageData, setUsageData] = useState<Record<number, any>>({});
  
  // Voice mode state
  const [isVoiceModeActive, setIsVoiceModeActive] = useState(false);
  const lastSpokenMessageCountRef = useRef(0); // Track which messages we've already spoken
  const lastSpokenLengthRef = useRef(0); // Track how much of current message we've spoken
  const voiceModeActivationCountRef = useRef(0); // Track when voice mode was activated
  const [liveStreamingText, setLiveStreamingText] = useState(''); // Real-time streaming text for voice mode
  
  // Autonomous mode state
  const [autonomousModeEnabled, setAutonomousModeEnabled] = useState(false);
  
  // 3D Website mode state
  const [is3DWebsiteMode, setIs3DWebsiteMode] = useState(false);
  
  // ── 3D Workflow persistence ────────────────────────────────────────────────
  // Restore workflow state when a project is loaded (e.g. navigating back to a chat)
  // This must happen BEFORE the Messages component renders so the workflow panel shows up
  useEffect(() => {
    if (!projectIdState) {
      console.log('[3D-WORKFLOW] No project ID, skipping restoration');
      return;
    }
    
    console.log('[3D-WORKFLOW] Attempting to restore workflow for project:', projectIdState);
    
    loadWorkflow3DFromDB(projectIdState).then(saved => {
      console.log('[3D-WORKFLOW] DB load result:', {
        found: !!saved,
        step: saved?.step,
        userPrompt: saved?.userPrompt?.slice(0, 50),
      });
      
      if (saved && saved.step !== 'idle') {
        console.log('[3D-WORKFLOW] ✅ Restoring saved workflow state for project:', projectIdState, 'step:', saved.step);
        // Ensure panelVisible is true so the workflow panel shows in chat
        const restoredState = { ...saved, panelVisible: true };
        console.log('[3D-WORKFLOW] Setting store with restored state:', {
          step: restoredState.step,
          userPrompt: restoredState.userPrompt?.slice(0, 50),
        });
        workflow3dStore.set(restoredState);
        setIs3DWebsiteMode(true);
        
        if (saved.step === 'done') {
          toast.info('3D workflow completed — check the preview to see your site', { autoClose: 4000 });
        } else {
          toast.info('3D workflow restored — you can continue from where you left off', { autoClose: 4000 });
        }
      } else {
        console.log('[3D-WORKFLOW] ℹ️ No workflow found in DB for this project');
      }
    }).catch(err => {
      console.error('[3D-WORKFLOW] ❌ Failed to load workflow from DB:', err);
    });
  }, [projectIdState]);

  // Auto-save workflow state to DB whenever it changes
  useEffect(() => {
    const unsub = workflow3dStore.subscribe((state) => {
      const pid = currentProjectId.get();
      if (!pid) return;
      if (state.step === 'idle') return;
      if (state.step === 'done') {
        // Keep the done state in DB so panel shows when project is reopened
        saveWorkflow3DToDB(pid);
        return;
      }
      saveWorkflow3DToDB(pid);
    });
    return unsub;
  }, []);

  // Handle 3D website mode toggle
  // Logic:
  // - Mode off → turn on, show panel (fresh if idle, resume if in-progress/done)
  // - Mode on, panel visible → hide panel only (keep state)
  // - Mode on, panel hidden → reopen panel (resume where left off)
  // Only reset workflow when user sends a NEW prompt while mode is active
  const handle3DWebsiteModeToggle = (enabled: boolean) => {
    const current = workflow3dStore.get();

    if (!enabled) {
      // Turn off mode — keep panel visible if workflow is in progress
      setIs3DWebsiteMode(false);
      // Don't hide the panel — user should still see workflow progress
      return;
    }

    // Turning on or reopening
    setIs3DWebsiteMode(true);

    if (current.step === 'idle') {
      // Truly fresh — just show panel waiting for prompt
      resetWorkflow3D();
      updateWorkflow3D({ panelVisible: true });
    } else {
      // Workflow in progress OR done — just reopen the panel to resume/review
      updateWorkflow3D({ panelVisible: true });
    }
  };
  
  // Attachments state
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadProgress, setUploadProgress] = useState<Record<string, any>>({});
  
  // Auth modal state
  const [showAuthModal, setShowAuthModal] = useState(false);
  
  // Clear attachments when chat changes
  useEffect(() => {
    console.log('[Chat] Chat ID changed, clearing attachments');
    setAttachments([]);
    setUploadProgress({});
  }, [chatId.get()]);
  
  // Log autonomous mode changes
  useEffect(() => {
    console.log('[AUTONOMOUS-MODE] Status:', autonomousModeEnabled ? 'ENABLED ✅' : 'DISABLED ❌');
  }, [autonomousModeEnabled]);

  const { messages, isLoading, input, handleInputChange, setInput, stop, append, data, setMessages } = useChat({
    api: '/api/chat',
    // Don't set maxToolRoundtrips - let the server handle multi-step tool execution
    // Setting this on client can cause the client to wait indefinitely for more responses
    keepLastMessageOnError: true, // Keep user message visible even if stream fails
    body: {
      projectId: projectIdState || undefined,
      projectType: projectType,
      autonomousMode: autonomousModeEnabled,
    },
    onError: async (error) => {
      console.error('[CHAT] ❌ Stream error!');
      console.error('[CHAT] Error details:', error);
      logger.error('Request failed\n\n', error);
      
      // Check if this is a plan gate error (402)
      try {
        const responseBody = (error as any)?.message || '';
        // The AI SDK wraps the response body in the error message
        if (responseBody.includes('no_active_plan')) {
          toast.error(
            <div>
              <strong>No active plan</strong>
              <div style={{ fontSize: '0.85em', marginTop: 4 }}>
                Please <a href="/plans" style={{ color: '#C8F5E8', textDecoration: 'underline' }}>choose a plan</a> to start using Elaric AI.
              </div>
            </div>,
            { autoClose: 8000 }
          );
          setLiveStreamingText('');
          return;
        }
        if (responseBody.includes('insufficient_credits')) {
          toast.error(
            <div>
              <strong>Out of credits</strong>
              <div style={{ fontSize: '0.85em', marginTop: 4 }}>
                You've used all your credits. <a href="/plans" style={{ color: '#C8F5E8', textDecoration: 'underline' }}>Upgrade your plan</a> or wait for the monthly reset.
              </div>
            </div>,
            { autoClose: 8000 }
          );
          setLiveStreamingText('');
          return;
        }
      } catch (_) {}
      
      toast.error('There was an error processing your request');
      
      // Ensure loading state is reset on error
      setLiveStreamingText('');
      
      // IMPORTANT: Don't let useChat remove the user message on error
      // The message should stay visible even if AI response fails
      // Messages will be persisted by the save effect below
    },
    onFinish: (message, { usage, finishReason }) => {
      console.log('[CHAT] ✅ Stream finished!');
      console.log('[CHAT] Finish reason:', finishReason);
      console.log('[CHAT] Message length:', message.content.length);
      console.log('[CHAT] Usage data:', usage);
      
      logger.debug('Finished streaming');
      logger.debug('Usage data from onFinish:', usage);
      logger.debug('Finish reason:', finishReason);
      
      // Clear live streaming text when done
      setLiveStreamingText('');
      
      // Store usage data for the last assistant message
      if (usage) {
        const assistantMessageIndex = messages.filter(m => m.role === 'assistant').length;
        logger.debug('Storing usage for assistant message index:', assistantMessageIndex);
        
        setUsageData(prev => ({
          ...prev,
          [assistantMessageIndex]: {
            model: 'google/gemini-3.1-flash-lite-preview-20260303', // Get from env or response
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
            cost: (usage as any).cost, // May be included by provider
          }
        }));
        
        logger.debug('Usage data stored successfully');
      } else {
        logger.warn('No usage data in onFinish callback');
      }
    },
    initialMessages,
  });
  
  // Safety mechanism: Force reset isLoading if it gets stuck
  // This prevents the infinite loading state issue
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  useEffect(() => {
    if (isLoading) {
      console.log('[CHAT] 🔄 Loading started, setting 2-minute safety timeout');
      // Set a 2-minute timeout as a safety mechanism (matches server-side timeout)
      loadingTimeoutRef.current = setTimeout(() => {
        console.error('[CHAT] ⚠️ Loading timeout reached! Force stopping...');
        console.error('[CHAT] This indicates the stream did not properly finish');
        stop(); // Force stop the stream
        toast.error('Request timed out. Please try again.');
      }, 300000); // 5 minutes - matches server-side timeout
    } else {
      console.log('[CHAT] ✅ Loading finished, clearing timeout');
      // Clear timeout when loading finishes normally
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
        loadingTimeoutRef.current = null;
      }
    }
    
    return () => {
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, [isLoading, stop]);

  // Also capture usage from data stream and extract projectId
  useEffect(() => {
    if (data && Array.isArray(data)) {
      console.log('[Chat] Data stream received:', data);
      (data as any[]).forEach((item: any) => {
        console.log('[Chat] Data item:', item);
        if (item.usage) {
          logger.debug('Usage from data stream:', item);
          const assistantMessageIndex = messages.filter(m => m.role === 'assistant').length - 1;
          if (assistantMessageIndex >= 0) {
            setUsageData(prev => ({
              ...prev,
              [assistantMessageIndex]: {
                model: item.model,
                promptTokens: item.usage.promptTokens,
                completionTokens: item.usage.completionTokens,
                totalTokens: item.usage.totalTokens,
                cost: item.usage.cost,
              }
            }));
          }
        }
        
        // Extract projectId from data stream and update state if needed
        if (item.projectId && !projectIdState) {
          logger.debug('Received projectId from API:', item.projectId);
          currentProjectId.set(item.projectId);
          // Note: projectIdState will be updated via subscription
          
          // Update browser URL to include project ID
          const newUrl = `/chat/${item.projectId}`;
          window.history.replaceState({ projectId: item.projectId }, '', newUrl);
          logger.debug('Updated URL to:', newUrl);
        }
      });
    }
  }, [data, messages, projectIdState]);

  const { enhancingPrompt, promptEnhanced, enhancePrompt, resetEnhancer } = usePromptEnhancer();
  const { parsedMessages, parseMessages } = useMessageParser();

  const TEXTAREA_MIN_HEIGHT = 76;
  const TEXTAREA_MAX_HEIGHT = chatStarted ? 400 : 200;

  useEffect(() => {
    const hasMessages = initialMessages.length > 0;
    chatStore.setKey('started', hasMessages);
    setChatStarted(hasMessages);
  }, [initialMessages]);
  
  // Listen for auto-fix requests
  useEffect(() => {
    console.log('[AUTO-FIX-LISTENER] Setting up listener');
    
    const unsubscribe = autoFixRequest.subscribe((request) => {
      console.log('[AUTO-FIX-LISTENER] Store changed, request:', request);
      
      if (request) {
        console.log('[AUTO-FIX-LISTENER] Received request to fix errors:', request);
        
        // Format errors for AI
        const errorDetails = request.errors.map((err, i) => {
          const location = err.file ? `${err.file}${err.line ? `:${err.line}` : ''}` : 'unknown location';
          return `${i + 1}. [${err.errorType}] ${location}\n   ${err.message}`;
        }).join('\n\n');
        
        const message = `I detected ${request.errors.length} error(s) in the code:\n\n${errorDetails}\n\nPlease fix these errors.`;
        
        console.log('[AUTO-FIX-LISTENER] Formatted message:', message);
        console.log('[AUTO-FIX-LISTENER] Calling append...');
        
        // Send to AI via append
        append({
          role: 'user',
          content: message,
        });
        
        console.log('[AUTO-FIX-LISTENER] Append called, clearing request');
        
        // Clear the request
        clearAutoFixRequest();
      }
    });
    
    return () => {
      console.log('[AUTO-FIX-LISTENER] Cleaning up listener');
      unsubscribe();
    };
  }, [append]);

  // Track if we've already saved this message count to prevent duplicates
  const [lastSavedCount, setLastSavedCount] = useState(initialMessages.length);
  const savingRef = useRef(false); // Prevent duplicate saves

  useEffect(() => {
    parseMessages(messages, isLoading);

    // Sync messages to checkpoint store so Artifact components can access history
    import('~/lib/stores/checkpoint').then(({ checkpointMessages }) => {
      checkpointMessages.set(messages);
    });
    // Log usage data for debugging
    if (Object.keys(usageData).length > 0) {
      logger.debug('Current usage data:', usageData);
    }
    
    // Update live streaming text for voice mode (real-time)
    if (isVoiceModeActive && messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage.role === 'assistant' && isLoading) {
        // AI is currently streaming - update live text
        setLiveStreamingText(lastMessage.content);
        console.log('[Chat] Streaming text length:', lastMessage.content.length);
      }
    }

    // Only attempt save if:
    // 1. We have new messages
    // 2. We're not already saving
    // 3. We have a valid project ID or this is the first message
    if (messages.length <= lastSavedCount || savingRef.current) {
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) return;

    logger.debug('Attempting to save:', { 
      messagesLength: messages.length, 
      lastSavedCount, 
      lastMessageRole: lastMessage.role,
      isLoading
    });

    // CASE 1: User message - save immediately
    if (lastMessage.role === 'user') {
      logger.debug('💾 Saving user message:', lastMessage.content.slice(0, 50));
      savingRef.current = true;
      
      storeMessageHistory(messages, undefined)
        .then(() => {
          logger.debug('✅ User message saved');
          setLastSavedCount(messages.length);
          savingRef.current = false;
        })
        .catch((error) => {
          logger.error('❌ User message save failed:', error);
          toast.error('Failed to save message');
          savingRef.current = false;
        });
      return;
    }

    // CASE 2: Assistant message - wait for streaming to complete
    if (!isLoading && lastMessage.role === 'assistant') {
      // Check if the assistant message has content
      if (!lastMessage.content || lastMessage.content.length === 0) {
        logger.debug('⏳ Assistant message empty, waiting...');
        return;
      }

      // Get the assistant message index (count of assistant messages)
      const assistantMessageIndex = messages.filter(m => m.role === 'assistant').length - 1;
      const lastUsage = usageData[assistantMessageIndex];
      logger.debug('💾 Saving assistant message:', { 
        contentLength: lastMessage.content.length,
        assistantMessageIndex,
        hasUsage: lastUsage !== undefined,
        usageData: lastUsage
      });

      savingRef.current = true;
      
      storeMessageHistory(messages, lastUsage || undefined)
        .then(() => {
          logger.debug('✅ Assistant message saved');
          setLastSavedCount(messages.length);
          savingRef.current = false;
        })
        .catch((error) => {
          logger.error('❌ Assistant message save failed:', error);
          toast.error('Failed to save response');
          savingRef.current = false;
        });
    }
  }, [messages, isLoading, usageData, lastSavedCount, storeMessageHistory]);

  const scrollTextArea = () => {
    const textarea = textareaRef.current;

    if (textarea) {
      textarea.scrollTop = textarea.scrollHeight;
    }
  };

  const abort = () => {
    stop();
    chatStore.setKey('aborted', true);
    workbenchStore.abortAllActions();
  };

  useEffect(() => {
    const textarea = textareaRef.current;

    if (textarea) {
      // If input is empty, reset to minimum height
      if (!input || input.trim().length === 0) {
        textarea.style.height = `${TEXTAREA_MIN_HEIGHT}px`;
        textarea.style.overflowY = 'hidden';
        return;
      }

      textarea.style.height = 'auto';

      const scrollHeight = textarea.scrollHeight;

      textarea.style.height = `${Math.min(scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
      textarea.style.overflowY = scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
    }
  }, [input, textareaRef]);

  const runAnimation = async () => {
    if (chatStarted) {
      return;
    }
    
    // Skip animation if in voice mode (elements don't exist in full-screen mode)
    if (isVoiceModeActive) {
      chatStore.setKey('started', true);
      setChatStarted(true);
      return;
    }

    await Promise.all([
      animate('#examples', { opacity: 0, display: 'none' }, { duration: 0.1 }),
      animate('#intro', { opacity: 0, flex: 1 }, { duration: 0.2, ease: cubicEasingFn }),
    ]);

    chatStore.setKey('started', true);

    setChatStarted(true);
  };

  // Handle the final message from the 3D workflow pipeline (sends to AI to build the site)
  const handle3DWorkflowSendMessage = (message: string) => {
    console.log('[Chat] 3D Workflow final message — sending to AI');
    append({
      role: 'user',
      content: message,
    });
    runAnimation();
  };

  const sendMessage = async (_event: React.UIEvent, messageInput?: string) => {
    const _input = messageInput || input;

    if (_input.length === 0 || isLoading) {
      return;
    }

    // Check if user is logged in
    if (!currentUserId) {
      console.log('[Chat] User not logged in, showing auth modal');
      setShowAuthModal(true);
      return;
    }

    /**
     * @note (delm) Usually saving files shouldn't take long but it may take longer if there
     * many unsaved files. In that case we need to block user input and show an indicator
     * of some kind so the user is aware that something is happening. But I consider the
     * happy case to be no unsaved files and I would expect users to save their changes
     * before they send another message.
     */
    await workbenchStore.saveAllFiles();

    const fileModifications = workbenchStore.getFileModifcations();
    
    // Get design mode context if element is selected
    const selectedElement = workbenchStore.selectedElement.get();
    
    // NEW: Fetch file content from Sandpack files store if we have a selected element with a file path
    if (selectedElement?.file) {
      try {
        // Read file directly from files store
        const { filesStore } = await import('~/lib/stores/files');
        const file = filesStore.getFile(selectedElement.file);
        
        if (file) {
          selectedElement.fileContent = file.content;
          console.log('[Chat] Added file content to selected element from files store:', selectedElement.file);
        }
      } catch (error) {
        console.warn('[Chat] Could not fetch file content from files store for design mode:', error);
        // Fallback to files store
        try {
          const fileEntry = workbenchStore.files.get()[selectedElement.file];
          if (fileEntry && fileEntry.type === 'file') {
            selectedElement.fileContent = fileEntry.content;
            console.log('[Chat] Added file content to selected element from files store:', selectedElement.file);
          }
        } catch (fallbackError) {
          console.warn('[Chat] Fallback also failed:', fallbackError);
        }
      }
    }
    
    const designContext = designContextGenerator.generateContext(selectedElement);

    chatStore.setKey('aborted', false);

    runAnimation();
    
    // Get the inspector prompt (design mode element details)
    const inspectorPrompt = workbenchStore.inspectorPrompt.get();
    
    // Parse any asset references dropped from file tree: [asset: name](url)
    // Replace them with just the URL so AI gets the direct Cloudinary link
    const parseAssetReferences = (text: string): string => {
      return text.replace(/\[asset:\s*([^\]]+)\]\(([^)]+)\)/g, (_, name, url) => {
        return `${url} (filename: ${name.trim()})`;
      });
    };
    
    // Build the final message content
    let messageContent = parseAssetReferences(_input);
    
    // Check if we should skip workflow and send as normal message
    // Skip workflow if:
    // 1. Files already exist in the workbench (user is customizing existing code)
    // 2. Workflow is already done (user is iterating on completed workflow)
    const hasExistingFiles = workbenchStore.filesCount > 0;
    const workflowState = workflow3dStore.get();
    const workflowAlreadyDone = workflowState.step === 'done' || workflowState.step === 'building-site';
    const shouldSkipWorkflow = hasExistingFiles || workflowAlreadyDone;
    
    // If 3D Website mode is active AND we should start a new workflow, start the workflow pipeline
    if (is3DWebsiteMode && !shouldSkipWorkflow) {
      const prompt = _input.trim();

      // Create a project in the DB right away so it shows in the sidebar
      // and the workflow state can be persisted against a real project ID
      if (!currentProjectId.get()) {
        const desc = `3D Website: ${prompt.slice(0, 60)}`;
        fetch('/api/chat/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [{ id: 'init', role: 'user', content: prompt, createdAt: new Date() }],
            description: desc,
          }),
        })
          .then(r => r.json())
          .then((data: any) => {
            if (data.success && data.projectId) {
              console.log('[3D-WORKFLOW] Project created:', data.projectId);
              currentProjectId.set(data.projectId);
              chatId.set(data.projectId);
              // Update URL so user can bookmark/share
              window.history.replaceState({ projectId: data.projectId }, '', `/chat/${data.projectId}`);
              
              // NOW initialize the workflow state with all fields
              // This must happen AFTER project is created so auto-save has a projectId
              updateWorkflow3D({
                step: 'asset-choice',
                userPrompt: prompt,
                panelVisible: true,
                imageMode: null,
                lastImagePrompt: null,
                lastVideoPrompt: null,
                image1Url: null,
                image2Url: null,
                videoMode: null,
                videoDuration: null,
                videoUrl: null,
                frameMode: null,
                extractedFrameUrls: null,
                error: null,
                enhancedImagePrompt1: null,
                enhancedImagePrompt2: null,
                enhancedVideoPrompt: null,
              });
              
              // Persist workflow state now that we have a project ID
              saveWorkflow3DToDB(data.projectId);
              console.log('[3D-WORKFLOW] Workflow state saved to DB for project:', data.projectId);
            }
          })
          .catch(err => console.warn('[3D-WORKFLOW] Could not create project:', err));
      } else {
        // Project ID exists - initialize workflow and save
        console.log('[3D-WORKFLOW] Using existing project ID:', currentProjectId.get());
        
        // Initialize the workflow state with all fields
        updateWorkflow3D({
          step: 'asset-choice',
          userPrompt: prompt,
          panelVisible: true,
          imageMode: null,
          lastImagePrompt: null,
          lastVideoPrompt: null,
          image1Url: null,
          image2Url: null,
          videoMode: null,
          videoDuration: null,
          videoUrl: null,
          frameMode: null,
          extractedFrameUrls: null,
          error: null,
          enhancedImagePrompt1: null,
          enhancedImagePrompt2: null,
          enhancedVideoPrompt: null,
        });
        
        // Save to DB
        saveWorkflow3DToDB(currentProjectId.get()!);
      }

      setInput('');
      handleInputChange?.({ target: { value: '' } } as any);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.value = '';
          textareaRef.current.style.setProperty('height', `${TEXTAREA_MIN_HEIGHT}px`, 'important');
          textareaRef.current.style.overflowY = 'hidden';
        }
      }, 10);
      resetEnhancer();
      textareaRef.current?.blur();
      runAnimation();
      console.log('[Chat] 🎲 3D Website mode — starting workflow pipeline for:', prompt);
      return;
    }
    
    // If we reach here and 3D mode is on but we're skipping workflow, log it
    if (is3DWebsiteMode && shouldSkipWorkflow) {
      console.log('[Chat] 3D Website mode active but skipping workflow:', {
        hasExistingFiles,
        workflowAlreadyDone,
        reason: hasExistingFiles ? 'files exist' : 'workflow already done'
      });
      // Ensure workflow state is preserved in DB and panel is visible
      const pid = currentProjectId.get();
      if (pid && workflowState.step !== 'idle') {
        console.log('[Chat] Preserving workflow state in DB:', workflowState.step);
        // Make sure panel is visible so user can see the workflow
        updateWorkflow3D({ panelVisible: true });
        saveWorkflow3DToDB(pid);
      }
    }    
    // Add design context if available
    if (designContext) {
      messageContent = `${designContext}\n\n${_input}`;
      console.log('[Chat] Adding design context to message');
    }
    
    // Add inspector prompt (element details from design mode) if available
    if (inspectorPrompt) {
      messageContent = `${messageContent}\n\n${inspectorPrompt}`;
      console.log('[Chat] Adding inspector prompt to message');
      // Clear the inspector prompt after using it
      workbenchStore.setInspectorPrompt(null);
    }

    // Retrieve and combine community asset prompts
    const communityAssetPrompts = JSON.parse(sessionStorage.getItem('communityAssetPrompts') || '{}');
    const assetPromptsArray = Object.values(communityAssetPrompts) as string[];
    if (assetPromptsArray.length > 0) {
      const combinedAssetPrompts = assetPromptsArray.join('\n\n');
      messageContent = `${combinedAssetPrompts}\n\n${messageContent}`;
      console.log('[Chat] Adding community asset prompts to message');
      // Clear the community asset prompts after using them
      sessionStorage.removeItem('communityAssetPrompts');
    }

    // Retrieve and combine asset URLs
    const assetUrls = JSON.parse(sessionStorage.getItem('assetUrls') || '{}');
    const assetUrlsArray = Object.entries(assetUrls) as [string, string][];
    if (assetUrlsArray.length > 0) {
      const assetReferences = assetUrlsArray.map(([name, url]) => `[asset: ${name}](${url})`).join(' ');
      messageContent = `${messageContent}\n\n${assetReferences}`;
      console.log('[Chat] Adding asset URLs to message');
      // Clear the asset URLs after using them
      sessionStorage.removeItem('assetUrls');
    }

    // Retrieve and combine template prompts
    const templatePrompts = JSON.parse(sessionStorage.getItem('templatePrompts') || '{}');
    const templatePromptsArray = Object.values(templatePrompts) as string[];
    if (templatePromptsArray.length > 0) {
      const combinedTemplatePrompts = templatePromptsArray.join('\n\n');
      messageContent = `${combinedTemplatePrompts}\n\n${messageContent}`;
      console.log('[Chat] Adding template prompts to message');
      // Clear the template prompts after using them
      sessionStorage.removeItem('templatePrompts');
    }

    if (fileModifications !== undefined) {
      const diff = fileModificationsToHTML(fileModifications);

      append({ 
        role: 'user', 
        content: `${diff}\n\n${messageContent}`,
        experimental_attachments: attachments.map(a => ({
          name: a.fileName,
          contentType: a.mimeType,
          url: a.storageUrl,
        })),
      });

      workbenchStore.resetAllFileModifications();
    } else {
      append({ 
        role: 'user', 
        content: messageContent,
        experimental_attachments: attachments.map(a => ({
          name: a.fileName,
          contentType: a.mimeType,
          url: a.storageUrl,
        })),
      });
    }

    setInput('');
    
    // Trigger handleInputChange with empty event to ensure React state updates
    handleInputChange?.({ target: { value: '' } } as any);
    
    // Force reset textarea height with !important
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.value = '';
        textareaRef.current.style.setProperty('height', `${TEXTAREA_MIN_HEIGHT}px`, 'important');
        textareaRef.current.style.overflowY = 'hidden';
      }
    }, 10);
    
    // Clear attachments after sending
    setAttachments([]);

    resetEnhancer();

    textareaRef.current?.blur();
  };
  
  // Voice mode integration
  const voiceMode = useVoiceMode({
    onTranscriptComplete: (transcript) => {
      console.log('[Chat] Voice transcript complete:', transcript);
      // Send the transcript as a message
      sendMessage({} as React.UIEvent, transcript);
    }
  });
  
  // DON'T pre-initialize - let it initialize only when user clicks the button
  // This prevents microphone permission requests on page load
  
  // Handle voice mode activation
  const handleVoiceModeToggle = async () => {
    if (isVoiceModeActive) {
      // Deactivate voice mode
      voiceMode.cleanup();
      setIsVoiceModeActive(false);
    } else {
      // If we're on home page without a project, create one first
      if (!currentProjectId.get()) {
        console.log('[Chat] Creating new project for voice mode');
        const newProjectId = crypto.randomUUID();
        currentProjectId.set(newProjectId);
        chatId.set(newProjectId);
        
        // Navigate to the new project URL
        window.history.pushState({}, '', `/chat/${newProjectId}`);
        
        console.log('[Chat] Project ID set for voice mode');
        
        // Create project in database to avoid foreign key constraint errors
        try {
          const response = await fetch('/api/projects/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectId: newProjectId, name: 'Voice Chat' })
          });
          
          if (!response.ok) {
            console.error('[Chat] Failed to create project in database');
          } else {
            console.log('[Chat] ✅ Project created in database');
          }
        } catch (error) {
          console.error('[Chat] Error creating project:', error);
        }
      }
      
      // Mark current message count as already spoken (don't speak old messages)
      lastSpokenMessageCountRef.current = messages.length;
      console.log('[Chat] Voice mode activated, marking', messages.length, 'existing messages as already spoken');
      
      // Activate voice mode
      const success = await voiceMode.initialize();
      if (success) {
        setIsVoiceModeActive(true);
      }
    }
  };
  
  // Handle voice mode close
  const handleVoiceModeClose = () => {
    voiceMode.cleanup();
    setIsVoiceModeActive(false);
  };
  
  // Handle interrupt (stop AI speaking)
  const handleVoiceModeInterrupt = () => {
    voiceMode.stopPlayback();
    // Restart listening after interruption (with small delay to avoid race condition)
    setTimeout(() => {
      if (voiceMode.isActive && !voiceMode.isListening) {
        voiceMode.startListening();
        console.log('[Chat] Restarted listening after interrupt');
      }
    }, 300); // 300ms delay
  };
  
  // Play AI response when streaming completes in voice mode
  useEffect(() => {
    console.log('[Chat] Voice playback check:', {
      isVoiceModeActive,
      voiceModeIsActive: voiceMode.isActive,
      isLoading,
      messagesLength: messages.length,
      lastMessageRole: messages[messages.length - 1]?.role,
      lastSpokenCount: lastSpokenMessageCountRef.current
    });
    
    // Only process if voice mode is active
    if (isVoiceModeActive && voiceMode.isActive && !isLoading && messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      
      // Only speak NEW assistant messages (not already spoken)
      if (lastMessage.role === 'assistant' && messages.length > lastSpokenMessageCountRef.current) {
        const textContent = lastMessage.content
          .replace(/```[\s\S]*?```/g, '') // Remove code blocks
          .replace(/`[^`]+`/g, '') // Remove inline code
          .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // Remove links
          .replace(/[#*_~]/g, '') // Remove markdown
          .trim();
        
        if (textContent) {
          console.log('[Chat] 🎤 Speaking AI response:', textContent.length, 'chars');
          lastSpokenMessageCountRef.current = messages.length;
          voiceMode.playResponse(textContent);
        } else {
          console.log('[Chat] ⚠️ No text content to speak after filtering');
        }
      }
    }
  }, [isVoiceModeActive, voiceMode.isActive, isLoading, messages]);
  
  // Reset counters when voice mode activates
  useEffect(() => {
    if (isVoiceModeActive && voiceMode.isActive) {
      console.log('[Chat] Voice mode activated - resetting counters');
      voiceModeActivationCountRef.current = messages.length;
      lastSpokenMessageCountRef.current = messages.length;
      lastSpokenLengthRef.current = 0;
    }
  }, [isVoiceModeActive, voiceMode.isActive]);
  
  // Get streaming text for voice mode display
  const getStreamingText = () => {
    if (!isVoiceModeActive) {
      return '';
    }
    
    // Use live streaming text if available (real-time)
    if (liveStreamingText) {
      return liveStreamingText;
    }
    
    // Fallback to messages array
    if (messages.length === 0) {
      return '';
    }
    
    const lastMessage = messages[messages.length - 1];
    
    // Show text for NEW assistant messages (after voice mode was activated)
    if (lastMessage.role === 'assistant' && messages.length > voiceModeActivationCountRef.current) {
      return lastMessage.content;
    }
    
    return '';
  };

  const [messageRef, scrollRef] = useSnapScroll();
  
  // Listen for checkpoint revert truncation signal from Artifact components.
  // When truncateAfterMessageId is set, trim local messages to that point
  // and reset the saved count so the trimmed state is treated as the new baseline.
  useEffect(() => {
    const unsub = truncateAfterMessageId.subscribe((targetId: string | null) => {
      if (!targetId) return;

      const targetIndex = messages.findIndex((m) => m.id === targetId);
      if (targetIndex === -1) return;

      // Keep messages up to and including the target (the checkpoint assistant message)
      const trimmed = messages.slice(0, targetIndex + 1);
      setMessages(trimmed);
      setLastSavedCount(trimmed.length);

      // Clear the signal
      truncateAfterMessageId.set(null);
      console.log(`[CHECKPOINT] Trimmed local messages to ${trimmed.length} (was ${messages.length})`);
    });
    return unsub;
  }, [messages, setMessages]);

  // Get selected element for design mode indicator
  const selectedElement = useStore(workbenchStore.selectedElement);

  return (
    <BaseChat
      ref={animationScope}
      textareaRef={textareaRef}
      input={input}
      showChat={showChat}
      showWorkbench={showWorkbench}
      chatStarted={chatStarted}
      isStreaming={isLoading}
      enhancingPrompt={enhancingPrompt}
      promptEnhanced={promptEnhanced}
      sendMessage={sendMessage}
      messageRef={messageRef}
      scrollRef={scrollRef}
      handleInputChange={handleInputChange}
      handleStop={abort}
      selectedElement={selectedElement}
      isVoiceModeActive={isVoiceModeActive}
      onVoiceModeToggle={handleVoiceModeToggle}
      autonomousModeEnabled={autonomousModeEnabled}
      onAutonomousModeToggle={setAutonomousModeEnabled}
      is3DWebsiteMode={is3DWebsiteMode}
      on3DWebsiteModeToggle={handle3DWebsiteModeToggle}
      on3DWorkflowSendMessage={handle3DWorkflowSendMessage}
      attachments={attachments}
      onAttachmentsChange={setAttachments}
      uploadProgress={uploadProgress}
      onUploadProgressChange={setUploadProgress}
      userId={currentUserId}
      chatId={chatId.get() || ''}
      projectId={projectIdState || ''}
      projectType={projectType}
      onProjectTypeChange={handleProjectTypeChange}
      showAuthModal={showAuthModal}
      onCloseAuthModal={() => setShowAuthModal(false)}
      voiceMode={
        isVoiceModeActive ? (
          <VoiceAgentMode
            isListening={voiceMode.isListening}
            isSpeaking={voiceMode.isSpeaking}
            isProcessing={isLoading}
            isDetectingSpeech={voiceMode.isDetectingSpeech}
            audioLevel={voiceMode.audioLevel}
            transcript={voiceMode.transcript}
            interimTranscript={voiceMode.interimTranscript}
            streamingText={getStreamingText()}
            onClose={handleVoiceModeClose}
            onInterrupt={handleVoiceModeInterrupt}
            onMuteToggle={voiceMode.toggleMute}
            onCancelTranscript={voiceMode.cancelTranscript}
            isMuted={!voiceMode.isListening}
          />
        ) : null
      }
      messages={messages.map((message, i) => {
        if (message.role === 'user') {
          return message;
        }

        return {
          ...message,
          content: parsedMessages[i] || '',
          usage: usageData[i], // Attach usage data to assistant messages
        };
      })}
      enhancePrompt={() => {
        enhancePrompt(input, (input) => {
          setInput(input);
          scrollTextArea();
        });
      }}
    />
  );
});