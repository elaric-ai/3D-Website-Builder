/**
 * Checkpoint Store
 * Holds the current messages array so Artifact components can access
 * the full message history for checkpoint/revert functionality.
 */

import { atom } from 'nanostores';
import type { Message } from 'ai';

/** Synced from Chat.client.tsx on every render */
export const checkpointMessages = atom<Message[]>([]);

/** Currently reverting messageId (for loading state) */
export const revertingCheckpointId = atom<string | null>(null);

/**
 * When set, Chat.client.tsx will truncate its local messages array to only
 * keep messages up to and including the message with this ID, then clear this atom.
 */
export const truncateAfterMessageId = atom<string | null>(null);
