/**
 * AI SDK Workflow Patterns
 * Implements multiple workflow patterns for different use cases
 */

import { streamText as _streamText, tool } from 'ai';
import type { Messages } from './stream-text';

/**
 * Sequential Processing Pattern
 * Steps executed in order, each step's output becomes input for next
 * Best for: Database operations, data transformations, dependent tasks
 */
export async function sequentialWorkflow(options: {
  messages: Messages;
  model: any;
  systemPrompt: string;
  tools: Record<string, any>;
  maxSteps?: number;
  onText?: (text: string) => void;
  onToolCall?: (name: string, args: any) => void;
  onToolResult?: (name: string, result: any) => void;
}) {
  const {
    messages,
    model,
    systemPrompt,
    tools,
    maxSteps = 5,
    onText,
    onToolCall,
    onToolResult,
  } = options;

  console.log('[WORKFLOW] Sequential pattern: maxSteps =', maxSteps);

  const result = await _streamText({
    model,
    system: systemPrompt,
    messages: messages as any,
    tools,
    maxSteps,
  });

  return result;
}

/**
 * Parallel Processing Pattern
 * Independent tasks run simultaneously
 * Best for: Image generation, multiple reviews, independent analyses
 */
export async function parallelWorkflow(options: {
  messages: Messages;
  model: any;
  systemPrompt: string;
  tasks: Array<{
    name: string;
    prompt: string;
    systemPrompt?: string;
  }>;
  onTaskComplete?: (name: string, result: any) => void;
}) {
  const { messages, model, systemPrompt, tasks, onTaskComplete } = options;

  console.log('[WORKFLOW] Parallel pattern: running', tasks.length, 'tasks');

  // Run all tasks in parallel
  const results = await Promise.all(
    tasks.map(async (task) => {
      try {
        const result = await _streamText({
          model,
          system: task.systemPrompt || systemPrompt,
          messages: [
            ...messages,
            {
              role: 'user',
              content: task.prompt,
            },
          ] as any,
        });

        const text = await result.text;
        onTaskComplete?.(task.name, { success: true, result: text });
        return { name: task.name, success: true, result: text };
      } catch (error) {
        onTaskComplete?.(task.name, { success: false, error });
        return { name: task.name, success: false, error };
      }
    })
  );

  return results;
}

/**
 * Evaluation/Feedback Loop Pattern
 * Results checked and improved iteratively
 * Best for: Code generation, content refinement, quality assurance
 */
export async function evaluationLoopWorkflow(options: {
  messages: Messages;
  model: any;
  systemPrompt: string;
  tools: Record<string, any>;
  evaluationCriteria: string;
  maxIterations?: number;
  onIteration?: (iteration: number, result: any, feedback: string) => void;
}) {
  const {
    messages,
    model,
    systemPrompt,
    tools,
    evaluationCriteria,
    maxIterations = 3,
    onIteration,
  } = options;

  console.log('[WORKFLOW] Evaluation loop pattern: maxIterations =', maxIterations);

  let currentMessages = [...messages];
  let iteration = 0;
  let finalResult = null;

  while (iteration < maxIterations) {
    iteration++;
    console.log('[WORKFLOW] Evaluation iteration', iteration);

    // Generate result
    const result = await _streamText({
      model,
      system: systemPrompt,
      messages: currentMessages as any,
      tools,
      maxSteps: 1,
    });

    const generatedText = await result.text;
    finalResult = generatedText;

    // Evaluate result
    const evaluationResult = await _streamText({
      model,
      system: `You are an evaluator. Check if the result meets these criteria:\n${evaluationCriteria}\n\nRespond with: PASS or FAIL and specific feedback.`,
      messages: [
        {
          role: 'user',
          content: `Evaluate this result:\n${generatedText}`,
        },
      ] as any,
    });

    const feedback = await evaluationResult.text;
    onIteration?.(iteration, generatedText, feedback);

    if (feedback.includes('PASS')) {
      console.log('[WORKFLOW] Evaluation passed at iteration', iteration);
      break;
    }

    // Add feedback for next iteration
    currentMessages.push({
      role: 'assistant',
      content: generatedText,
    });
    currentMessages.push({
      role: 'user',
      content: `Feedback: ${feedback}\n\nPlease improve based on this feedback.`,
    });
  }

  return finalResult;
}

/**
 * Orchestration Pattern
 * Coordinating multiple components/agents
 * Best for: Complex workflows with multiple specialized agents
 */
export async function orchestrationWorkflow(options: {
  messages: Messages;
  model: any;
  systemPrompt: string;
  agents: Array<{
    name: string;
    role: string;
    tools: Record<string, any>;
  }>;
  coordinator?: {
    role: string;
    tools: Record<string, any>;
  };
  maxRounds?: number;
  onAgentResponse?: (agent: string, response: string) => void;
}) {
  const {
    messages,
    model,
    systemPrompt,
    agents,
    coordinator,
    maxRounds = 3,
    onAgentResponse,
  } = options;

  console.log('[WORKFLOW] Orchestration pattern: agents =', agents.map((a) => a.name));

  let currentMessages = [...messages];
  let round = 0;

  while (round < maxRounds) {
    round++;
    console.log('[WORKFLOW] Orchestration round', round);

    // Each agent processes in sequence
    for (const agent of agents) {
      const agentSystemPrompt = `${systemPrompt}\n\nYou are ${agent.role}. Your role is to ${agent.role}.`;

      const result = await _streamText({
        model,
        system: agentSystemPrompt,
        messages: currentMessages as any,
        tools: agent.tools,
        maxSteps: 2,
      });

      const agentResponse = await result.text;
      onAgentResponse?.(agent.name, agentResponse);

      currentMessages.push({
        role: 'assistant',
        content: `[${agent.name}]: ${agentResponse}`,
      });
    }

    // Coordinator reviews and decides if done
    if (coordinator) {
      const coordinatorResult = await _streamText({
        model,
        system: `${systemPrompt}\n\nYou are the coordinator. Review the agents' responses and decide if the task is complete. Respond with COMPLETE or CONTINUE.`,
        messages: currentMessages as any,
        tools: coordinator.tools,
        maxSteps: 1,
      });

      const coordinatorResponse = await coordinatorResult.text;
      if (coordinatorResponse.includes('COMPLETE')) {
        console.log('[WORKFLOW] Orchestration complete at round', round);
        break;
      }

      currentMessages.push({
        role: 'assistant',
        content: `[Coordinator]: ${coordinatorResponse}`,
      });
    }
  }

  return currentMessages[currentMessages.length - 1];
}

/**
 * Routing Pattern
 * Directing work based on context
 * Best for: Request classification, conditional workflows
 */
export async function routingWorkflow(options: {
  messages: Messages;
  model: any;
  systemPrompt: string;
  routes: Array<{
    name: string;
    condition: (input: string) => boolean;
    handler: (messages: Messages) => Promise<string>;
  }>;
}) {
  const { messages, model, systemPrompt, routes } = options;

  console.log('[WORKFLOW] Routing pattern: evaluating', routes.length, 'routes');

  const lastMessage = messages[messages.length - 1];
  const input = typeof lastMessage?.content === 'string' ? lastMessage.content : '';

  // Find matching route
  for (const route of routes) {
    if (route.condition(input)) {
      console.log('[WORKFLOW] Route matched:', route.name);
      return await route.handler(messages);
    }
  }

  // Default: sequential workflow
  console.log('[WORKFLOW] No route matched, using default sequential');
  return await sequentialWorkflow({
    messages,
    model,
    systemPrompt,
    tools: {},
  });
}
