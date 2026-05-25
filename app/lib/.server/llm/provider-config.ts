/**
 * LLM Provider Configuration
 * Supports OpenRouter, Groq, and direct OpenAI
 */

export type LLMProvider = 'openrouter' | 'groq' | 'openai';

export interface ProviderConfig {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  baseURL?: string;
}

/**
 * Get provider configuration from environment
 */
export function getProviderConfig(env: any): ProviderConfig {
  const provider = (env.LLM_PROVIDER || 'openrouter') as LLMProvider;

  switch (provider) {
    case 'groq':
      return {
        provider: 'groq',
        apiKey: env.GROQ_API_KEY || '',
        model: env.GROQ_MODEL || 'llama-3.1-70b-versatile',
        baseURL: 'https://api.groq.com/openai/v1',
      };

    case 'openai':
      return {
        provider: 'openai',
        apiKey: env.OPENAI_API_KEY || '',
        model: env.OPENAI_MODEL || 'gpt-4-turbo',
        baseURL: 'https://api.openai.com/v1',
      };

    case 'openrouter':
    default:
      return {
        provider: 'openrouter',
        apiKey: env.OPENROUTER_API_KEY || '',
        model: env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet',
        baseURL: 'https://openrouter.ai/api/v1',
      };
  }
}

/**
 * Groq Models
 */
export const GROQ_MODELS = {
  // Llama 3.1 (Best for coding)
  'llama-3.1-70b-versatile': {
    name: 'Llama 3.1 70B',
    contextWindow: 131072,
    speed: 'very-fast',
    cost: 'free',
  },
  'llama-3.1-8b-instant': {
    name: 'Llama 3.1 8B',
    contextWindow: 131072,
    speed: 'extremely-fast',
    cost: 'free',
  },
  
  // Mixtral (Good balance)
  'mixtral-8x7b-32768': {
    name: 'Mixtral 8x7B',
    contextWindow: 32768,
    speed: 'very-fast',
    cost: 'free',
  },
  
  // Gemma (Fast, smaller)
  'gemma2-9b-it': {
    name: 'Gemma 2 9B',
    contextWindow: 8192,
    speed: 'extremely-fast',
    cost: 'free',
  },
};

/**
 * Get recommended model for task
 */
export function getRecommendedGroqModel(task: 'coding' | 'chat' | 'fast'): string {
  switch (task) {
    case 'coding':
      return 'llama-3.1-70b-versatile'; // Best for code generation
    case 'chat':
      return 'mixtral-8x7b-32768'; // Good for conversation
    case 'fast':
      return 'llama-3.1-8b-instant'; // Fastest responses
    default:
      return 'llama-3.1-70b-versatile';
  }
}
