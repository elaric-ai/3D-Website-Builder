/**
 * Error Panel - Shows detected errors in a beautiful UI
 */

import { useStore } from '@nanostores/react';
import { errorPanelOpen, toggleErrorPanel, getAllSessions, clearAllErrors, clearResolvedErrors, resolveErrorSession } from '~/lib/stores/errors';
import type { ErrorSession } from '~/lib/stores/errors';
import type { StructuredError } from '~/lib/autoDebugger/types';

interface ErrorPanelProps {
  sendMessage?: (event: React.UIEvent, messageInput?: string) => void;
}

export function ErrorPanel({ sendMessage }: ErrorPanelProps) {
  const isOpen = useStore(errorPanelOpen);
  const sessions = getAllSessions();
  
  if (!isOpen) return null;
  
  const unresolvedCount = sessions.filter(s => !s.resolved).length;
  const totalErrors = sessions.reduce((sum, s) => sum + s.errors.length, 0);
  
  return (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        // Close modal if clicking on backdrop
        if (e.target === e.currentTarget) {
          toggleErrorPanel();
        }
      }}
    >
      <div 
        className="w-full max-w-4xl max-h-[80vh] m-4 bg-bolt-elements-background-depth-1 rounded-lg shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()} // Prevent clicks from bubbling to backdrop
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-bolt-elements-borderColor">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-500/10 rounded-lg">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-red-500"
              >
                <path d="M8 2v4" />
                <path d="M16 2v4" />
                <path d="M12 20v-8" />
                <path d="M6 10h12" />
                <path d="M6 14h12" />
                <rect x="6" y="6" width="12" height="12" rx="2" />
                <path d="M2 10h4" />
                <path d="M18 10h4" />
                <path d="M2 14h4" />
                <path d="M18 14h4" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-bolt-elements-textPrimary">
                Bug Detector
              </h2>
              <p className="text-sm text-bolt-elements-textSecondary">
                {unresolvedCount === 0 ? (
                  'No active errors'
                ) : (
                  `${unresolvedCount} session${unresolvedCount === 1 ? '' : 's'} with ${totalErrors} error${totalErrors === 1 ? '' : 's'}`
                )}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <>
                <button
                  onClick={clearResolvedErrors}
                  className="px-3 py-1.5 text-sm text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-2 rounded-md transition-colors"
                >
                  Clear Resolved
                </button>
                <button
                  onClick={clearAllErrors}
                  className="px-3 py-1.5 text-sm text-red-500 hover:bg-red-500/10 rounded-md transition-colors"
                >
                  Clear All
                </button>
              </>
            )}
            <button
              onClick={toggleErrorPanel}
              className="p-2 hover:bg-bolt-elements-background-depth-2 rounded-md transition-colors"
              aria-label="Close"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        
        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-12">
              <div className="p-4 bg-green-500/10 rounded-full mb-4">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-green-500">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-bolt-elements-textPrimary mb-2">
                No Errors Detected
              </h3>
              <p className="text-sm text-bolt-elements-textSecondary max-w-md">
                Your code is running smoothly! The auto-debug system is monitoring for any issues.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {sessions.map((session) => (
                <ErrorSessionCard key={session.id} session={session} sendMessage={sendMessage} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ErrorSessionCard({ session, sendMessage }: { session: ErrorSession; sendMessage?: (event: React.UIEvent, messageInput?: string) => void }) {
  const errorsByType = session.errors.reduce((acc, err) => {
    acc[err.errorType] = (acc[err.errorType] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  const timeAgo = getTimeAgo(session.timestamp);
  
  return (
    <div className={`border rounded-lg overflow-hidden ${
      session.resolved 
        ? 'border-green-500/30 bg-green-500/5' 
        : 'border-red-500/30 bg-red-500/5'
    }`}>
      {/* Session Header */}
      <div className="p-4 border-b border-bolt-elements-borderColor/50">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                session.resolved 
                  ? 'bg-green-500/20 text-green-500' 
                  : 'bg-red-500/20 text-red-500'
              }`}>
                {session.resolved ? 'Resolved' : 'Active'}
              </span>
              <span className="text-xs text-bolt-elements-textSecondary">{timeAgo}</span>
            </div>
            <code className="text-sm text-bolt-elements-textPrimary font-mono">
              {session.command}
            </code>
            <div className="flex items-center gap-3 mt-2 text-xs text-bolt-elements-textSecondary">
              <span>Exit Code: {session.exitCode}</span>
              <span>•</span>
              <span>{session.errors.length} error{session.errors.length === 1 ? '' : 's'}</span>
              {Object.entries(errorsByType).map(([type, count]) => (
                <span key={type}>
                  • {count} {type}
                </span>
              ))}
            </div>
          </div>
          
          {!session.resolved && (
            <div className="flex gap-2">
              <button
                onClick={() => {
                  console.log('[AUTO-FIX] Button clicked!');
                  
                  // Format error message
                  const errorDetails = session.errors.map((err, i) => {
                    const location = err.file ? `${err.file}${err.line ? `:${err.line}` : ''}` : 'unknown location';
                    return `${i + 1}. [${err.errorType}] ${location}\n   ${err.message}`;
                  }).join('\n\n');
                  
                  const message = `Fix these ${session.errors.length} error(s):\n\n${errorDetails}`;
                  
                  console.log('[AUTO-FIX] Formatted message:', message);
                  
                  // Close panel first
                  toggleErrorPanel();
                  
                  if (sendMessage) {
                    console.log('[AUTO-FIX] Calling sendMessage directly');
                    // Use the sendMessage function passed from BaseChat
                    sendMessage({} as React.UIEvent, message);
                    console.log('[AUTO-FIX] ✅ Message sent to AI!');
                  } else {
                    console.error('[AUTO-FIX] ❌ sendMessage function not available');
                    alert('Error: Could not send message to AI. Please try again.');
                  }
                }}
                className="ml-4 px-3 py-1.5 text-sm text-blue-500 hover:bg-blue-500/10 rounded-md transition-colors flex items-center gap-1"
                title="Send errors to AI for fixing"
                type="button"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                Auto-Fix
              </button>
              <button
                onClick={() => resolveErrorSession(session.id)}
                className="px-3 py-1.5 text-sm text-green-500 hover:bg-green-500/10 rounded-md transition-colors"
              >
                Mark Resolved
              </button>
            </div>
          )}
        </div>
      </div>
      
      {/* Errors List */}
      <div className="p-4 space-y-3">
        {session.errors.map((error, index) => (
          <ErrorCard key={index} error={error} index={index + 1} />
        ))}
      </div>
    </div>
  );
}

function ErrorCard({ error, index }: { error: StructuredError; index: number }) {
  const typeColors = {
    type: 'text-blue-500 bg-blue-500/10',
    lint: 'text-yellow-500 bg-yellow-500/10',
    runtime: 'text-red-500 bg-red-500/10',
    build: 'text-orange-500 bg-orange-500/10',
    dependency: 'text-purple-500 bg-purple-500/10',
  };
  
  const typeColor = typeColors[error.errorType] || 'text-gray-500 bg-gray-500/10';
  
  return (
    <div className="p-3 bg-bolt-elements-background-depth-2 rounded-lg">
      <div className="flex items-start gap-3">
        <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center text-xs font-bold text-bolt-elements-textSecondary bg-bolt-elements-background-depth-3 rounded">
          {index}
        </span>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span className={`px-2 py-0.5 text-xs font-medium rounded ${typeColor}`}>
              {error.errorType}
            </span>
            {error.file && (
              <code className="text-xs text-bolt-elements-textSecondary font-mono truncate">
                {error.file}{error.line ? `:${error.line}` : ''}
              </code>
            )}
            {error.fixable && (
              <span className="px-2 py-0.5 text-xs font-medium rounded bg-green-500/20 text-green-500">
                Auto-fixable
              </span>
            )}
          </div>
          
          <p className="text-sm text-bolt-elements-textPrimary mb-2">
            {error.message}
          </p>
          
          {error.codeSnippet && (
            <pre className="text-xs text-bolt-elements-textSecondary bg-bolt-elements-background-depth-3 p-2 rounded overflow-x-auto">
              {error.codeSnippet}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}

function getTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
