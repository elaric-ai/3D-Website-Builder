import { useLoaderData } from '@remix-run/react';
import { useState, useEffect } from 'react';
import { atom } from 'nanostores';
import type { Message } from 'ai';
import { toast } from 'react-toastify';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { cloudStore } from '~/lib/stores/cloud';
import { exportFiles, importFiles } from '~/lib/runtime/file-operations';

export interface ChatHistoryItem {
  id: string;
  urlId?: string;
  description?: string;
  messages: Message[];
  timestamp: string;
}

export const chatId = atom<string | undefined>(undefined);
export const description = atom<string | undefined>(undefined);
export const currentProjectId = atom<string | undefined>(undefined);
export const currentProjectType = atom<'ecommerce' | 'custom' | null>(null);
export const isProjectRestoring = atom<boolean>(false);

// Ecommerce workflow phases
export type EcommercePhase = 'idle' | 'cloned' | 'env-pending' | 'building' | 'ready' | 'customizing';
export const ecommercePhase = atom<EcommercePhase>('idle');
export const ecommerceEnvVars = atom<Record<string, string>>({});

export function useChatHistory() {
  const { id: mixedId } = useLoaderData<{ id?: string }>();

  const [initialMessages, setInitialMessages] = useState<Message[]>([]);
  const [ready, setReady] = useState<boolean>(false);
  const [filesRestored, setFilesRestored] = useState<boolean>(false);
  const [urlId, setUrlId] = useState<string | undefined>();

  useEffect(() => {
    // If we have a project ID from URL, load chat history from database
    if (mixedId) {
      console.log('[CHAT-HISTORY] Starting restoration for project:', mixedId);
      
      const loadProject = async () => {
        try {
          // STEP 1: Load and restore files FIRST
          console.log('[CHAT-HISTORY] STEP 1: Loading project files...');
          const fileRes = await fetch(`/api/project/files?projectId=${mixedId}`);
          const fileData = await fileRes.json() as any;
          
          if (fileData.success && fileData.files && Object.keys(fileData.files).length > 0) {
            console.log('[CHAT-HISTORY] Restoring files...', Object.keys(fileData.files).length, 'entries');
            
            // Set restoring flag ONLY if there are files to restore
            isProjectRestoring.set(true);
            
            try {
              await importFiles(fileData.files);
              console.log('[CHAT-HISTORY] ✅ Files restored successfully');
              
              // Give WebContainer file watcher time to detect changes
              await new Promise(resolve => setTimeout(resolve, 500));
              
              // Show workbench so user sees the files
              workbenchStore.setShowWorkbench(true);
            } catch (error) {
              console.error('[CHAT-HISTORY] Error importing files:', error);
              toast.error('Failed to restore project files');
              isProjectRestoring.set(false); // Reset on error so user can still try to generate
            }
          } else {
            console.log('[CHAT-HISTORY] No files to restore (new project or no canvas state)');
            // DON'T set isProjectRestoring for new projects
            isProjectRestoring.set(false);
          }
          
          setFilesRestored(true);

          // STEP 2: Load chat messages and workflow state
          console.log('[CHAT-HISTORY] STEP 2: Loading chat messages...');
          const chatRes = await fetch(`/api/chat/load?projectId=${mixedId}`);
          const data = await chatRes.json() as any;

          if (data.success && data.messages && data.messages.length > 0) {
            console.log('[CHAT-HISTORY] Loaded messages:', data.messages.length);
            setInitialMessages(data.messages);
            setUrlId(mixedId);
            currentProjectId.set(mixedId);
            chatId.set(mixedId);
            
            // Set description from first user message if available
            const firstUserMsg = data.messages.find((m: Message) => m.role === 'user');
            if (firstUserMsg) {
              description.set(firstUserMsg.content.slice(0, 50));
            }
            
            // STEP 2b: Load workflow state if it exists
            console.log('[CHAT-HISTORY] STEP 2b: Loading workflow state...');
            try {
              const workflowRes = await fetch(`/api/workflow3d?projectId=${mixedId}`);
              if (workflowRes.ok) {
                const workflowData = await workflowRes.json() as any;
                if (workflowData.workflow3d && workflowData.workflow3d.step !== 'idle') {
                  console.log('[CHAT-HISTORY] Workflow state found, will be restored by Chat component');
                  // The Chat component will handle restoration via its own useEffect
                }
              }
            } catch (error) {
              console.warn('[CHAT-HISTORY] Could not load workflow state:', error);
            }
            
            // Fetch cloud project ID mapping
            try {
              const projectRes = await fetch(`/api/cloud/bolt-project/${mixedId}`);
              const projectData = await projectRes.json() as any;
              if (projectData.success && projectData.data?.cloud_project_id) {
                cloudStore.setKey('currentProject', projectData.data.cloud_project_id);
                console.log('[CHAT-HISTORY] Set cloud project ID:', projectData.data.cloud_project_id);
              }
            } catch (error) {
              console.warn('[CHAT-HISTORY] Could not fetch cloud project ID:', error);
            }
          } else {
            console.log('[CHAT-HISTORY] No messages found, starting fresh');
            currentProjectId.set(mixedId);
            chatId.set(mixedId);
            isProjectRestoring.set(false); // No historical messages to parse, so not restoring
          }
          
          setReady(true);

          // STEP 3: Clear restoring flag after a delay to allow the Chat component 
          // to render and the MessageParser to process all historical messages without making file writes.
          if (isProjectRestoring.get()) {
            console.log('[CHAT-HISTORY] STEP 3: Waiting for initial parsing to complete...');
            setTimeout(() => {
              isProjectRestoring.set(false);
              console.log('[CHAT-HISTORY] ✅ Project restoration complete, isProjectRestoring set to false');
            }, 5000); // 5 seconds to be very safe during initial load
          }
        } catch (error) {
          console.error('[CHAT-HISTORY] Error during restoration:', error);
          toast.error('Failed to load project');
          isProjectRestoring.set(false);
          setFilesRestored(true);
          setReady(true);
        }
      };

      loadProject();
    } else {
      // New chat - clear everything and start fresh
      console.log('[CHAT-HISTORY] Starting new chat - clearing previous state');
      setInitialMessages([]);
      setUrlId(undefined);
      currentProjectId.set(undefined);
      chatId.set(undefined);
      description.set(undefined);
      isProjectRestoring.set(false);
      setFilesRestored(true);
      setReady(true);
    }
  }, [mixedId]);

  return {
    ready: !mixedId || (ready && filesRestored),
    initialMessages,
    storeMessageHistory: async (messages: Message[], usageMetadata?: {
      model?: string;
      promptTokens?: number;
      completionTokens?: number;
      totalTokens?: number;
      cost?: number;
      creditsUsed?: number;
    }) => {
      if (messages.length === 0) {
        return;
      }

      const { firstArtifact } = workbenchStore;

      // Set description from artifact title or first message
      if (!description.get()) {
        if (firstArtifact?.title) {
          description.set(firstArtifact.title);
        } else if (messages.length > 0) {
          const firstUserMessage = messages.find((m) => m.role === 'user');
          const desc = firstUserMessage?.content.slice(0, 50) || 'New Chat';
          description.set(desc);
        }
      }

      // Save messages to database
      try {
        console.log('[CHAT-HISTORY] Saving messages to database:', messages.length);
        
        const response = await fetch('/api/chat/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages,
            projectId: currentProjectId.get(),
            description: description.get(),
            projectType: currentProjectType.get(),
            usageMetadata,
          }),
        });

        const data: any = await response.json();

        if (data.success) {
          console.log('[CHAT-HISTORY] ✅ Messages saved, project:', data.projectId);
          
          // Update project ID if this is a new chat
          if (!currentProjectId.get() && data.projectId) {
            console.log('[CHAT-HISTORY] Setting projectId:', data.projectId);
            currentProjectId.set(data.projectId);
            chatId.set(data.projectId);
            
            // Navigate to the project URL
            if (!urlId) {
              navigateChat(data.projectId);
              setUrlId(data.projectId);
            }
          }
          
          // Save files after messages are saved successfully
          const projectId = data.projectId || currentProjectId.get();
          if (projectId) {
            try {
              console.log('[CHAT-HISTORY] Exporting files from WebContainer...');
              const files = await exportFiles();
              console.log('[CHAT-HISTORY] Exported', Object.keys(files).length, 'files');
              
              // Log a preview of one file to verify content
              const sampleFile = Object.entries(files).find(([path, entry]) => 
                entry.type === 'file' && path.endsWith('.css')
              );
              if (sampleFile) {
                const [path, entry] = sampleFile;
                console.log('[CHAT-HISTORY]', path, 'preview (first 300 chars):', 
                  entry.type === 'file' ? entry.content?.substring(0, 300) : 'N/A');
              }
              
              console.log('[CHAT-HISTORY] Sending files to API...');
              const fileResponse = await fetch('/api/project/files', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId, files })
              });
              
              const fileData: any = await fileResponse.json();
              if (fileData.success) {
                console.log('[CHAT-HISTORY] ✅ Files saved successfully');
                
                // Trigger thumbnail generation after files are saved
                console.log('[CHAT-HISTORY] Triggering thumbnail generation...');
                try {
                  const thumbnailResponse = await fetch('/api/thumbnails/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      projectId,
                      previewUrl: `http://localhost:3000` // Will be replaced by actual preview URL
                    })
                  });
                  
                  const thumbnailData: any = await thumbnailResponse.json();
                  if (thumbnailData.success) {
                    console.log('[CHAT-HISTORY] ✅ Thumbnail generated:', thumbnailData.projectType, '(' + thumbnailData.source + ')');
                  } else {
                    console.warn('[CHAT-HISTORY] Thumbnail generation failed:', thumbnailData.error);
                  }
                } catch (thumbnailError) {
                  console.warn('[CHAT-HISTORY] Error triggering thumbnail generation:', thumbnailError);
                }
              } else {
                console.error('[CHAT-HISTORY] File save failed:', fileData.error);
              }
            } catch (error) {
              console.error('[CHAT-HISTORY] Error saving files:', error);
              // Don't show error toast - non-critical
            }
          } else {
            console.warn('[CHAT-HISTORY] No projectId available for file save');
          }
        } else {
          console.error('[CHAT-HISTORY] Save failed:', data.error);
          toast.error('Failed to save chat');
        }
      } catch (error) {
        console.error('[CHAT-HISTORY] Error saving chat:', error);
        toast.error('Failed to save chat');
      }
    },
  };
}

export function navigateChat(nextId: string) {
  /**
   * FIXME: Using the intended navigate function causes a rerender for <Chat /> that breaks the app.
   *
   * `navigate(`/chat/${nextId}`, { replace: true });`
   */
  const url = new URL(window.location.href);
  url.pathname = `/chat/${nextId}`;

  window.history.replaceState({}, '', url);
  console.log('[CHAT-HISTORY] Navigated to:', url.pathname);
}
