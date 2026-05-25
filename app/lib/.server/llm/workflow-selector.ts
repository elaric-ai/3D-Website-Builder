/**
 * Workflow Selector
 * Automatically selects the best workflow pattern based on request type
 */

import type { Messages } from './stream-text';

export type WorkflowType = 'sequential' | 'parallel' | 'evaluation' | 'orchestration' | 'routing';

/**
 * Analyze request and determine best workflow pattern
 */
export function selectWorkflowPattern(messages: Messages): {
  pattern: WorkflowType;
  reason: string;
  config: Record<string, any>;
} {
  const lastMessage = messages[messages.length - 1];
  const content = typeof lastMessage?.content === 'string' ? lastMessage.content.toLowerCase() : '';

  // Parallel Processing: Multiple independent tasks
  if (
    content.includes('generate multiple') ||
    content.includes('create several') ||
    content.includes('make multiple') ||
    content.includes('generate') && content.includes('and') && content.includes('image')
  ) {
    return {
      pattern: 'parallel',
      reason: 'Multiple independent image/content generation tasks detected',
      config: {
        maxConcurrent: 3,
        timeout: 30000,
      },
    };
  }

  // Evaluation Loop: Quality improvement needed
  if (
    content.includes('improve') ||
    content.includes('refine') ||
    content.includes('better') ||
    content.includes('optimize') ||
    content.includes('review') ||
    content.includes('check')
  ) {
    return {
      pattern: 'evaluation',
      reason: 'Quality improvement/refinement task detected',
      config: {
        maxIterations: 3,
        evaluationCriteria: 'Code quality, performance, security, and maintainability',
      },
    };
  }

  // Orchestration: Multiple specialized agents needed
  if (
    content.includes('architect') ||
    content.includes('design') ||
    content.includes('plan') ||
    content.includes('strategy') ||
    content.includes('coordinate')
  ) {
    return {
      pattern: 'orchestration',
      reason: 'Complex multi-agent coordination task detected',
      config: {
        maxRounds: 3,
        agents: ['architect', 'developer', 'reviewer'],
      },
    };
  }

  // Routing: Request classification needed
  if (
    content.includes('should i') ||
    content.includes('which') ||
    content.includes('what type') ||
    content.includes('classify')
  ) {
    return {
      pattern: 'routing',
      reason: 'Request classification/routing task detected',
      config: {
        routes: ['database', 'image', 'code', 'other'],
      },
    };
  }

  // Default: Sequential Processing
  return {
    pattern: 'sequential',
    reason: 'Standard sequential task execution',
    config: {
      maxSteps: 5,
    },
  };
}

/**
 * Determine if parallel processing should be used
 */
export function shouldUseParallel(messages: Messages): boolean {
  const { pattern } = selectWorkflowPattern(messages);
  return pattern === 'parallel';
}

/**
 * Determine if evaluation loop should be used
 */
export function shouldUseEvaluation(messages: Messages): boolean {
  const { pattern } = selectWorkflowPattern(messages);
  return pattern === 'evaluation';
}

/**
 * Determine if orchestration should be used
 */
export function shouldUseOrchestration(messages: Messages): boolean {
  const { pattern } = selectWorkflowPattern(messages);
  return pattern === 'orchestration';
}

/**
 * Get workflow configuration
 */
export function getWorkflowConfig(messages: Messages) {
  const { pattern, reason, config } = selectWorkflowPattern(messages);
  console.log(`[WORKFLOW-SELECTOR] Selected pattern: ${pattern}`);
  console.log(`[WORKFLOW-SELECTOR] Reason: ${reason}`);
  console.log(`[WORKFLOW-SELECTOR] Config:`, config);
  return { pattern, reason, config };
}
