import type { Message } from 'ai';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StreamingMessageParser } from '~/lib/runtime/message-parser';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { createScopedLogger } from '~/utils/logger';

const logger = createScopedLogger('useMessageParser');

const messageParser = new StreamingMessageParser({
  callbacks: {
    onArtifactOpen: (data) => {
      console.log('🔥 onArtifactOpen called:', data);
      logger.trace('onArtifactOpen', data);

      workbenchStore.showWorkbench.set(true);
      workbenchStore.addArtifact(data);
    },
    onArtifactClose: (data) => {
      console.log('🔥 onArtifactClose called:', data);
      logger.trace('onArtifactClose');

      workbenchStore.updateArtifact(data, { closed: true });
    },
    onActionOpen: (data) => {
      console.log('🔥 onActionOpen called:', data.action);
      logger.trace('onActionOpen', data.action);

      // we only add shell actions when when the close tag got parsed because only then we have the content
      if (data.action.type !== 'shell') {
        workbenchStore.addAction(data);
      }
    },
    onActionClose: (data) => {
      console.log('🔥 onActionClose called:', data.action);
      logger.trace('onActionClose', data.action);

      if (data.action.type === 'shell') {
        workbenchStore.addAction(data);
      }

      workbenchStore.runAction(data);
    },
  },
});

export function useMessageParser() {
  const [parsedMessages, setParsedMessages] = useState<{ [key: number]: string }>({});
  // Track the last assistant message ID so we can flush it when loading ends
  const lastAssistantMessageIdRef = useRef<string | null>(null);

  const parseMessages = useCallback((messages: Message[], isLoading: boolean) => {
    console.log('🔥 parseMessages called with', messages.length, 'messages, isLoading:', isLoading);
    
    let reset = false;

    if (import.meta.env.DEV && !isLoading) {
      reset = true;
      messageParser.reset();
    }

    for (const [index, message] of messages.entries()) {
      if (message.role === 'assistant') {
        console.log('🔥 Parsing assistant message', index, 'content length:', message.content.length);
        console.log('🔥 First 200 chars:', message.content.substring(0, 200));
        
        const newParsedContent = messageParser.parse(message.id, message.content);
        lastAssistantMessageIdRef.current = message.id;

        console.log('🔥 Parsed content length:', newParsedContent.length);

        setParsedMessages((prevParsed) => ({
          ...prevParsed,
          [index]: !reset ? (prevParsed[index] || '') + newParsedContent : newParsedContent,
        }));
      }
    }

    // When the stream finishes, flush any incomplete action (e.g. stream cut off at token limit)
    if (!isLoading && lastAssistantMessageIdRef.current) {
      console.log('🔥 Flushing parser for message:', lastAssistantMessageIdRef.current);
      messageParser.flush(lastAssistantMessageIdRef.current);
    }
  }, []);

  return { parsedMessages, parseMessages };
}
