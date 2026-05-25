/**
 * Error Store - Tracks detected errors from auto-debug system
 */

import { atom, map } from 'nanostores';
import type { StructuredError } from '~/lib/autoDebugger/types';

export interface ErrorSession {
  id: string;
  timestamp: number;
  command: string;
  errors: StructuredError[];
  exitCode: number;
  resolved: boolean;
}

// Store all error sessions
export const errorSessions = map<Record<string, ErrorSession>>({});

// Current error count
export const errorCount = atom<number>(0);

// Panel visibility
export const errorPanelOpen = atom<boolean>(false);

/**
 * Add a new error session
 */
export function addErrorSession(session: Omit<ErrorSession, 'id' | 'timestamp' | 'resolved'>) {
  const id = `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  const newSession: ErrorSession = {
    ...session,
    id,
    timestamp: Date.now(),
    resolved: false,
  };
  
  errorSessions.setKey(id, newSession);
  
  // Update error count (only unresolved errors)
  updateErrorCount();
  
  console.log('[ERROR-STORE] Added error session:', id, 'Errors:', session.errors.length);
}

/**
 * Mark error session as resolved
 */
export function resolveErrorSession(id: string) {
  const session = errorSessions.get()[id];
  if (session) {
    errorSessions.setKey(id, { ...session, resolved: true });
    updateErrorCount();
    console.log('[ERROR-STORE] Resolved error session:', id);
  }
}

/**
 * Clear all error sessions
 */
export function clearAllErrors() {
  errorSessions.set({});
  errorCount.set(0);
  console.log('[ERROR-STORE] Cleared all errors');
}

/**
 * Clear resolved errors
 */
export function clearResolvedErrors() {
  const sessions = errorSessions.get();
  const unresolved = Object.entries(sessions)
    .filter(([, session]) => !session.resolved)
    .reduce((acc, [id, session]) => ({ ...acc, [id]: session }), {});
  
  errorSessions.set(unresolved);
  updateErrorCount();
  console.log('[ERROR-STORE] Cleared resolved errors');
}

/**
 * Update error count
 */
function updateErrorCount() {
  const sessions = Object.values(errorSessions.get());
  const unresolvedErrors = sessions
    .filter(s => !s.resolved)
    .reduce((sum, s) => sum + s.errors.length, 0);
  
  errorCount.set(unresolvedErrors);
}

/**
 * Get unresolved error sessions
 */
export function getUnresolvedSessions(): ErrorSession[] {
  return Object.values(errorSessions.get()).filter(s => !s.resolved);
}

/**
 * Get all error sessions (sorted by timestamp, newest first)
 */
export function getAllSessions(): ErrorSession[] {
  return Object.values(errorSessions.get()).sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Toggle error panel
 */
export function toggleErrorPanel() {
  errorPanelOpen.set(!errorPanelOpen.get());
}
