/**
 * Custom chat hook for OpenRouter with 100% accurate cost tracking
 * Replaces Vercel AI SDK's useChat
 */

import { useState, useCallback, useRef } from 'react';

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolInvocations?: Array<{
    toolCallId: string;
    toolName: string;
    args: any;
    result?: any;
  }>;
}

export interface UsageData {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
  responseTimeMs: number;
}

export function useOpenRouterChat(initialMessages: Message[] = []) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<string | null>(null);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    setInput(e.target.value);
  }, []);

  const stop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  }, []);

  const append = useCallback(async (message: Message, options?: { body?: any }) => {
    setIsLoading(true);
    setError(null);

    // Add user message
    setMessages(prev => [...prev, message]);

    // Create abort controller
    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch('/api/chat-direct', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [...messages, message],
          currentProjectId: options?.body?.currentProjectId,
          boltProjectId: options?.body?.boltProjectId || options?.body?.currentProjectId,  // ← Add this
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Get request ID from headers
      const requestId = response.headers.get('X-Request-Id');
      if (requestId) {
        requestIdRef.current = requestId;
        console.log('[CHAT] Request ID:', requestId);
      }

      // Parse SSE stream
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('No reader available');
      }

      let assistantMessage = '';
      let currentToolInvocations: any[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'text') {
                // Append text to assistant message
                assistantMessage += data.content;
                setMessages(prev => {
                  const updated = [...prev];
                  // Update or add assistant message
                  if (updated[updated.length - 1]?.role === 'assistant') {
                    updated[updated.length - 1] = { 
                      role: 'assistant', 
                      content: assistantMessage, 
                      toolInvocations: currentToolInvocations 
                    };
                  } else {
                    updated.push({ 
                      role: 'assistant', 
                      content: assistantMessage, 
                      toolInvocations: currentToolInvocations 
                    });
                  }
                  return updated;
                });
              } else if (data.type === 'tool_call') {
                // Add tool call
                currentToolInvocations.push({
                  toolCallId: data.toolCallId,
                  toolName: data.toolName,
                  args: data.args,
                });
                setMessages(prev => {
                  const updated = [...prev];
                  if (updated[updated.length - 1]?.role === 'assistant') {
                    updated[updated.length - 1] = { 
                      role: 'assistant', 
                      content: assistantMessage, 
                      toolInvocations: currentToolInvocations 
                    };
                  } else {
                    updated.push({ 
                      role: 'assistant', 
                      content: assistantMessage, 
                      toolInvocations: currentToolInvocations 
                    });
                  }
                  return updated;
                });
              } else if (data.type === 'tool_result') {
                // Update tool result
                const invocation = currentToolInvocations.find(inv => inv.toolCallId === data.toolCallId);
                if (invocation) {
                  invocation.result = data.result;
                  setMessages(prev => {
                    const updated = [...prev];
                    if (updated[updated.length - 1]?.role === 'assistant') {
                      updated[updated.length - 1] = { 
                        role: 'assistant', 
                        content: assistantMessage, 
                        toolInvocations: [...currentToolInvocations] 
                      };
                    }
                    return updated;
                  });
                }
              } else if (data.type === 'done') {
                // Stream complete - trigger onFinish callback
                console.log('[CHAT] ✅ 100% Exact cost:', data.usage.cost);
                console.log('[CHAT] Usage:', data.usage);
                
                // Store request ID for usage fetching
                if (requestId) {
                  requestIdRef.current = requestId;
                }
              }
            } catch (e) {
              console.error('[CHAT] Error parsing SSE:', e);
            }
          }
        }
      }

      setIsLoading(false);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('[CHAT] Request aborted');
      } else {
        console.error('[CHAT] Error:', err);
        setError(err);
      }
      setIsLoading(false);
    }
  }, [messages]);

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      role: 'user',
      content: input.trim(),
    };

    setInput('');
    await append(userMessage);
  }, [input, isLoading, append]);

  return {
    messages,
    input,
    handleInputChange,
    handleSubmit,
    setInput,
    isLoading,
    error,
    stop,
    append,
    requestId: requestIdRef.current,
  };
}
