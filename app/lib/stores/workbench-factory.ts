/**
 * Workbench Store Factory
 * Simplified to only use the WorkbenchStore
 */

import { WorkbenchStore } from './workbench';

/**
 * Singleton workbench store instance
 */
export const workbenchStore = new WorkbenchStore();

// Re-export types
export type { WorkbenchViewType, ArtifactState, ArtifactUpdateState } from './workbench';
