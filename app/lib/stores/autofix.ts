/**
 * Auto-Fix Store - Triggers AI to fix errors via chat
 */

import { atom } from 'nanostores';

export interface AutoFixRequest {
  errors: Array<{
    file?: string;
    line?: number;
    message: string;
    errorType: string;
  }>;
  timestamp: number;
}

// Store for auto-fix requests
export const autoFixRequest = atom<AutoFixRequest | null>(null);

/**
 * Request AI to fix errors
 */
export function requestAutoFix(errors: AutoFixRequest['errors']) {
  autoFixRequest.set({
    errors,
    timestamp: Date.now(),
  });
}

/**
 * Clear auto-fix request
 */
export function clearAutoFixRequest() {
  autoFixRequest.set(null);
}
