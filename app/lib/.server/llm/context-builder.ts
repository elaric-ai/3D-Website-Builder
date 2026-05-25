/**
 * Context Builder Service
 * Merges user prompts, attachments, and other context for AI models
 * Handles token budgets and model-specific formatting
 */

import type { Attachment, ContextBuilderInput, ContextBuilderOutput } from '~/types/attachments';
import { getModelCapabilities } from './model-capabilities';

// Maximum tokens from attachments
const MAX_ATTACHMENT_TOKENS = 10000;

// Token estimation: ~4 characters per token
const CHARS_PER_TOKEN = 4;

/**
 * Build context for AI model with attachments
 */
export async function buildContextWithAttachments(
  input: ContextBuilderInput
): Promise<ContextBuilderOutput> {
  const { userPrompt, attachments, model } = input;

  // Get model capabilities
  const capabilities = getModelCapabilities(model);

  // Process attachments based on model capabilities
  const processedAttachments = processAttachments(attachments, capabilities);

  // Enforce token budget
  const budgetedAttachments = enforceTokenBudget(processedAttachments, MAX_ATTACHMENT_TOKENS);

  // Build message content
  const messageContent = buildMessageContent(userPrompt, budgetedAttachments, capabilities);

  // Calculate total tokens
  const tokenCount = calculateTokenCount(messageContent, budgetedAttachments);

  // Generate warnings
  const warnings = generateWarnings(budgetedAttachments, processedAttachments);

  return {
    messages: [
      {
        role: 'user',
        content: messageContent,
      },
    ],
    tokenCount,
    totalTokens: tokenCount,
    warnings,
    truncated: budgetedAttachments.length < processedAttachments.length,
    processedAttachments: budgetedAttachments,
  };
}

/**
 * Process attachments based on model capabilities
 */
function processAttachments(
  attachments: Attachment[],
  capabilities: any
): Array<{
  type: 'text' | 'image_url';
  content?: string;
  url?: string;
  fileName: string;
  tokenCount: number;
  truncated?: boolean;
}> {
  const processed: any[] = [];

  for (const attachment of attachments) {
    if (attachment.fileType === 'image') {
      const imageUrl = attachment.signedUrl || attachment.storageUrl;
      if (capabilities.supportsVision && imageUrl) {
        // Use image URL for vision models
        processed.push({
          type: 'image_url',
          url: imageUrl,
          fileName: attachment.fileName,
          tokenCount: 1000, // Rough estimate for image tokens
        });
      } else if (!imageUrl) {
        // No URL available
        processed.push({
          type: 'text',
          content: `[Image: ${attachment.fileName}]\nNote: Image URL not available.`,
          fileName: attachment.fileName,
          tokenCount: 20,
        });
      } else {
        // Fallback: text description for non-vision models
        processed.push({
          type: 'text',
          content: `[Image: ${attachment.fileName}]\nNote: This model doesn't support vision. Please describe the image or use a vision-capable model.`,
          fileName: attachment.fileName,
          tokenCount: 30,
        });
      }
    } else {
      // Text file - include content
      const content = attachment.content || '';
      const tokenCount = attachment.tokenCount || estimateTokens(content);

      processed.push({
        type: 'text',
        content: `File: ${attachment.fileName}\n\`\`\`\n${content}\n\`\`\``,
        fileName: attachment.fileName,
        tokenCount,
      });
    }
  }

  return processed;
}

/**
 * Enforce token budget (max 10k tokens from attachments)
 */
function enforceTokenBudget(
  attachments: any[],
  maxTokens: number
): any[] {
  let totalTokens = 0;
  const result: any[] = [];

  // Prioritize images first, then files
  const sorted = [...attachments].sort((a, b) => {
    if (a.type === 'image_url' && b.type !== 'image_url') return -1;
    if (a.type !== 'image_url' && b.type === 'image_url') return 1;
    return 0;
  });

  for (const attachment of sorted) {
    if (totalTokens + attachment.tokenCount <= maxTokens) {
      result.push(attachment);
      totalTokens += attachment.tokenCount;
    } else {
      // Try to truncate text files
      if (attachment.type === 'text') {
        const remainingTokens = maxTokens - totalTokens;
        if (remainingTokens > 100) {
          const truncatedContent = truncateContent(
            attachment.content,
            remainingTokens
          );
          result.push({
            ...attachment,
            content: truncatedContent + '\n\n[Content truncated due to token limit]',
            tokenCount: remainingTokens,
            truncated: true,
          });
          totalTokens = maxTokens;
        }
      }
      break;
    }
  }

  return result;
}

/**
 * Build message content based on model capabilities
 */
function buildMessageContent(
  prompt: string,
  attachments: any[],
  capabilities: any
): any {
  if (!capabilities.supportsVision || attachments.length === 0) {
    // Simple text message
    const attachmentText = attachments
      .filter((a) => a.type === 'text')
      .map((a) => a.content)
      .join('\n\n');

    return attachmentText ? `${attachmentText}\n\n${prompt}` : prompt;
  }

  // Multimodal message format (for vision models)
  const content: any[] = [];

  // Add text attachments first
  const textAttachments = attachments.filter((a) => a.type === 'text');
  if (textAttachments.length > 0) {
    content.push({
      type: 'text',
      text: textAttachments.map((a) => a.content).join('\n\n'),
    });
  }

  // Add images
  const imageAttachments = attachments.filter((a) => a.type === 'image_url');
  for (const img of imageAttachments) {
    // Validate URL exists and is a string
    if (img.url && typeof img.url === 'string' && img.url.trim().length > 0) {
      content.push({
        type: 'image_url',
        image_url: {
          url: img.url,
        },
      });
    } else {
      console.warn('[CONTEXT-BUILDER] Skipping image with invalid URL:', img.fileName);
    }
  }

  // Add user prompt
  content.push({
    type: 'text',
    text: prompt,
  });

  // Final validation: ensure no undefined items
  const validContent = content.filter((item) => 
    item && 
    item.type && 
    (item.type === 'text' ? item.text !== undefined : item.image_url !== undefined)
  );

  if (validContent.length === 0) {
    console.error('[CONTEXT-BUILDER] All content items invalid, returning prompt as string');
    return prompt;
  }

  return validContent;
}

/**
 * Calculate total token count
 */
function calculateTokenCount(messageContent: any, attachments: any[]): number {
  let total = 0;

  // Count attachment tokens
  for (const attachment of attachments) {
    total += attachment.tokenCount;
  }

  // Count prompt tokens
  if (typeof messageContent === 'string') {
    total += estimateTokens(messageContent);
  } else if (Array.isArray(messageContent)) {
    for (const item of messageContent) {
      if (item.type === 'text') {
        total += estimateTokens(item.text);
      }
    }
  }

  return total;
}

/**
 * Generate warnings for user
 */
function generateWarnings(budgeted: any[], original: any[]): string[] {
  const warnings: string[] = [];

  if (budgeted.length < original.length) {
    const skipped = original.length - budgeted.length;
    warnings.push(
      `${skipped} attachment(s) skipped due to token budget limit (10,000 tokens max)`
    );
  }

  const truncated = budgeted.filter((a) => a.truncated);
  if (truncated.length > 0) {
    warnings.push(
      `${truncated.length} file(s) truncated to fit within token budget`
    );
  }

  return warnings;
}

/**
 * Truncate content to fit token budget
 */
function truncateContent(content: string, maxTokens: number): string {
  const maxChars = maxTokens * CHARS_PER_TOKEN;
  if (content.length <= maxChars) {
    return content;
  }

  return content.substring(0, maxChars);
}

/**
 * Estimate token count from text
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Check if attachments exceed token budget
 */
export function checkTokenBudget(attachments: Attachment[]): {
  withinBudget: boolean;
  totalTokens: number;
  maxTokens: number;
} {
  let totalTokens = 0;

  for (const attachment of attachments) {
    if (attachment.fileType === 'image') {
      totalTokens += 1000; // Estimate for images
    } else {
      totalTokens += attachment.tokenCount || 0;
    }
  }

  return {
    withinBudget: totalTokens <= MAX_ATTACHMENT_TOKENS,
    totalTokens,
    maxTokens: MAX_ATTACHMENT_TOKENS,
  };
}
