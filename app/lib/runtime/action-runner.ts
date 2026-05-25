/**
 * Action Runner
 * Simplified version that works with in-memory files instead of WebContainer
 */

import { map, type MapStore } from 'nanostores';
import type { BoltAction } from '~/types/actions';
import { createScopedLogger } from '~/utils/logger';
import { unreachable } from '~/utils/unreachable';
import type { ActionCallbackData } from './message-parser';
import { filesStore } from '~/lib/stores/files';

const logger = createScopedLogger('ActionRunner');

export type ActionStatus = 'pending' | 'running' | 'complete' | 'aborted' | 'failed';

export type BaseActionState = BoltAction & {
  status: Exclude<ActionStatus, 'failed'>;
  abort: () => void;
  executed: boolean;
  abortSignal: AbortSignal;
};

export type FailedActionState = BoltAction &
  Omit<BaseActionState, 'status'> & {
    status: Extract<ActionStatus, 'failed'>;
    error: string;
  };

export type ActionState = BaseActionState | FailedActionState;

type BaseActionUpdate = Partial<Pick<BaseActionState, 'status' | 'abort' | 'executed'>>;

export type ActionStateUpdate =
  | BaseActionUpdate
  | (Omit<BaseActionUpdate, 'status'> & { status: 'failed'; error: string });

type ActionsMap = MapStore<Record<string, ActionState>>;

export class ActionRunner {
  #currentExecutionPromise: Promise<void> = Promise.resolve();
  #projectId: string | null = null;

  actions: ActionsMap = map({});

  constructor(projectId?: string | null) {
    this.#projectId = projectId || null;
  }

  setProjectId(projectId: string | null) {
    this.#projectId = projectId;
    logger.debug('Project ID set to:', projectId);
  }

  addAction(data: ActionCallbackData) {
    const { actionId } = data;

    const actions = this.actions.get();
    const action = actions[actionId];

    if (action) {
      // action already added
      return;
    }

    const abortController = new AbortController();

    this.actions.setKey(actionId, {
      ...data.action,
      status: 'pending',
      executed: false,
      abort: () => {
        abortController.abort();
        this.#updateAction(actionId, { status: 'aborted' });
      },
      abortSignal: abortController.signal,
    });

    this.#currentExecutionPromise.then(() => {
      this.#updateAction(actionId, { status: 'running' });
    });
  }

  async runAction(data: ActionCallbackData) {
    const { actionId } = data;
    const action = this.actions.get()[actionId];

    if (!action) {
      unreachable(`Action ${actionId} not found`);
    }

    if (action.executed) {
      return;
    }

    this.#updateAction(actionId, { ...action, ...data.action, executed: true });

    this.#currentExecutionPromise = this.#currentExecutionPromise
      .then(() => {
        return this.#executeAction(actionId);
      })
      .catch((error) => {
        console.error('Action failed:', error);
      });
  }

  async #executeAction(actionId: string) {
    const action = this.actions.get()[actionId];

    this.#updateAction(actionId, { status: 'running' });

    try {
      switch (action.type) {
        case 'shell': {
          // Shell commands are not supported in this runtime
          // We'll just log them and mark as complete
          await this.#runShellAction(action);
          break;
        }
        case 'file': {
          // Check if we are currently restoring the project from database
          try {
            const { isProjectRestoring } = await import('~/lib/persistence/useChatHistory');
            if (isProjectRestoring.get()) {
              logger.debug('Skipping historical file action during restoration:', action.filePath);
              break;
            }
          } catch (err) {
            logger.warn('Could not check restoration status:', err);
          }

          await this.#runFileAction(action);
          break;
        }
      }

      this.#updateAction(actionId, { status: action.abortSignal.aborted ? 'aborted' : 'complete' });
    } catch (error) {
      this.#updateAction(actionId, { status: 'failed', error: 'Action failed' });
      throw error;
    }
  }

  async #runShellAction(action: ActionState) {
    if (action.type !== 'shell') {
      unreachable('Expected shell action');
    }

    // Shell commands are not supported in this runtime
    // For npm install, dependencies are handled automatically
    // For npm run dev, preview auto-runs
    
    logger.info('[SHELL] Command (simulated):', action.content);
    
    // Special handling for git clone - skip it
    if (action.content.trim().startsWith('git clone')) {
      logger.info('[SHELL] Git clone not supported - files should be provided directly');
      return;
    }
    
    // For other commands, just log them
    if (action.content.includes('npm install') || action.content.includes('yarn install')) {
      logger.info('[SHELL] Dependencies will be installed automatically');
    } else if (action.content.includes('npm run dev') || action.content.includes('yarn dev')) {
      logger.info('[SHELL] Dev server will start automatically in preview');
    } else {
      logger.info('[SHELL] Command not executed (shell commands not supported)');
    }
    
    // Simulate a small delay
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  async #runFileAction(action: ActionState) {
    if (action.type !== 'file') {
      unreachable('Expected file action');
    }

    console.log('🔥 runFileAction called for:', action.filePath);

    try {
      let content = action.content;
      
      console.log('🔥 File content length:', content.length);

      // Fix broken imports in component files BEFORE writing
      if ((action.filePath.includes('components/') || action.filePath.includes('app/')) && 
          (action.filePath.endsWith('.tsx') || action.filePath.endsWith('.ts'))) {
        const originalContent = content;
        
        // Replace broken relative imports with absolute imports
        content = content.replace(
          /from\s+["']\.\.\/components\/ui\/([^"']+)["']/g,
          'from "@/components/ui/$1"'
        );
        content = content.replace(
          /from\s+["']\.\.\/ui\/([^"']+)["']/g,
          'from "@/components/ui/$1"'
        );
        content = content.replace(
          /from\s+["']\.\.\/components\/([^"']+)["']/g,
          'from "@/components/$1"'
        );
        content = content.replace(
          /from\s+["']\.\.\/\.\.\/components\/([^"']+)["']/g,
          'from "@/components/$1"'
        );
        
        // Fix @/server/* imports
        content = content.replace(
          /from\s+["']@\/server\/([^"']+)["']/g,
          'from "@/lib/$1"'
        );
        
        if (content !== originalContent) {
          logger.info(`🔧 Fixed broken imports in: ${action.filePath}`);
        }
      }

      // Inject project ID into database client files
      if (this.#projectId && this.#isDatabaseFile(action.filePath)) {
        logger.info('🔧 Injecting project ID into database file:', action.filePath, 'Project ID:', this.#projectId);
        content = content.replace(/__PROJECT_ID__/g, this.#projectId);
      }

      // Create parent directories if needed
      // Normalize path - ensure it starts with /
      const normalizedPath = action.filePath.startsWith('/') ? action.filePath : `/${action.filePath}`;
      
      const folder = normalizedPath.includes('/') 
        ? normalizedPath.substring(0, normalizedPath.lastIndexOf('/'))
        : '';

      if (folder && folder !== '/') {
        await filesStore.createDirectory(folder);
      }

      // Write file to store
      await filesStore.saveFile(normalizedPath, content);
      
      console.log('🔥 File written successfully:', normalizedPath);
      logger.debug(`File written: ${normalizedPath}`);
    } catch (error) {
      console.error('🔥 Failed to write file:', error);
      logger.error('Failed to write file\n\n', error);
      throw error;
    }
  }

  /**
   * Check if file is a database client file that needs project ID injection
   */
  #isDatabaseFile(filePath: string): boolean {
    const normalizedPath = filePath.toLowerCase();
    return (
      normalizedPath.includes('database.js') ||
      normalizedPath.includes('database.ts') ||
      normalizedPath.includes('db.js') ||
      normalizedPath.includes('db.ts') ||
      (normalizedPath.includes('/lib/') && normalizedPath.includes('database'))
    );
  }

  #updateAction(id: string, newState: ActionStateUpdate) {
    const actions = this.actions.get();
    this.actions.setKey(id, { ...actions[id], ...newState });
  }
}
