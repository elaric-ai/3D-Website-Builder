import { useStore } from '@nanostores/react';
import { terminalEventsStore } from '~/lib/stores/terminal-events';
import { classNames } from '~/utils/classNames';
import { useState } from 'react';

export function TerminalLog() {
  const events = useStore(terminalEventsStore);
  const [isExpanded, setIsExpanded] = useState(true);

  if (events.length === 0) {
    return null;
  }

  return (
    <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor overflow-hidden">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-center gap-2 hover:bg-bolt-elements-background-depth-3 transition-colors"
      >
        <div className={`i-ph:caret-${isExpanded ? 'down' : 'right'} text-lg text-bolt-elements-textSecondary`} />
        <span className="font-semibold text-bolt-elements-textPrimary">Terminal Events</span>
        <span className="text-xs text-bolt-elements-textTertiary ml-auto">{events.length} events</span>
      </button>

      {isExpanded && (
        <div className="bg-bolt-elements-background-depth-1 p-4 max-h-96 overflow-y-auto font-mono text-sm space-y-1">
          {events.map((event) => (
            <div
              key={event.id}
              className={classNames(
                'px-2 py-1 rounded',
                {
                  'text-blue-400': event.type === 'command',
                  'text-bolt-elements-textSecondary': event.type === 'output',
                  'text-red-400': event.type === 'error',
                  'text-green-400': event.type === 'success',
                }
              )}
            >
              <span className="opacity-50">
                {new Date(event.timestamp).toLocaleTimeString()}
              </span>
              {' '}
              <span>
                {event.type === 'command' && '$ '}
                {event.type === 'error' && '✗ '}
                {event.type === 'success' && '✓ '}
              </span>
              <span className="break-words">{event.content}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
