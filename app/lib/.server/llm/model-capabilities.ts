/**
 * Model Capability Registry
 * Detects and caches AI model capabilities (vision support, tools, etc.)
 */

import type { ModelCapabilities } from '~/types/attachments';

// Model capability registry
const MODEL_CAPABILITIES: Record<string, ModelCapabilities> = {
  // Claude 3+ models - All support vision
  'anthropic/claude-3-opus': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 5 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'anthropic/claude-3-sonnet': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 5 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'anthropic/claude-3.5-sonnet': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 5 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'anthropic/claude-3-haiku': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 5 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'anthropic/claude-3.5-haiku': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 5 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },

  // GPT-4 Vision models
  'openai/gpt-4-vision-preview': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 128000,
    maxImageSize: 20 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'openai/gpt-4-turbo': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 128000,
    maxImageSize: 20 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'openai/gpt-4o': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 128000,
    maxImageSize: 20 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'openai/gpt-4o-mini': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 128000,
    maxImageSize: 20 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },

  // Gemini models
  'google/gemini-pro-vision': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 32000,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },
  'google/gemini-1.5-pro': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 1000000,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },
  'google/gemini-1.5-flash': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 1000000,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },
  'google/gemini-2.5-flash': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 1000000,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },
  'google/gemini-3-flash-preview': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 1000000,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },
  'google/gemini-3.1-flash-lite-preview': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 1048576,
    maxImageSize: 4 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
  },

  // Qwen models
  'qwen/qwen-2-vl-72b-instruct': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 32000,
    maxImageSize: 10 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },

  // Moonshot AI models
  'moonshotai/kimi-k2.5': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 128000,
    maxImageSize: 10 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'moonshotai/kimi-k2.6': {
    supportsVision: true,
    supportsTools: true,
    maxTokens: 262142, // 262.1K context and output
    maxImageSize: 10 * 1024 * 1024,
    supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },

  // Xiaomi models
  'xiaomi/mimo-v2-flash': {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 65536, // Max output is 65.5K tokens, context is 262K
    maxImageSize: 0,
    supportedImageFormats: [],
  },

  // Non-vision models (fallback)
  'anthropic/claude-2': {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 100000,
    maxImageSize: 0,
    supportedImageFormats: [],
  },
  'anthropic/claude-2.1': {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 200000,
    maxImageSize: 0,
    supportedImageFormats: [],
  },
  'openai/gpt-3.5-turbo': {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 16000,
    maxImageSize: 0,
    supportedImageFormats: [],
  },
  'openai/gpt-4': {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 8000,
    maxImageSize: 0,
    supportedImageFormats: [],
  },
};

// Cache for capability lookups
const capabilityCache = new Map<string, ModelCapabilities>();

/**
 * Get capabilities for a specific model
 */
export function getModelCapabilities(modelId: string): ModelCapabilities {
  // Check cache first
  if (capabilityCache.has(modelId)) {
    return capabilityCache.get(modelId)!;
  }

  // Check exact match in registry
  if (MODEL_CAPABILITIES[modelId]) {
    const capabilities = MODEL_CAPABILITIES[modelId];
    capabilityCache.set(modelId, capabilities);
    return capabilities;
  }

  // Pattern matching for model families
  const capabilities = detectCapabilitiesByPattern(modelId);
  capabilityCache.set(modelId, capabilities);
  return capabilities;
}

/**
 * Detect capabilities by model ID pattern
 */
function detectCapabilitiesByPattern(modelId: string): ModelCapabilities {
  if (!modelId) {
    console.warn('[MODEL-CAPABILITIES] Model ID is undefined, returning default capabilities');
    return {
      supportsVision: false,
      supportsTools: true,
      maxTokens: 204096,
      maxImageSize: 0,
      supportedImageFormats: [],
    };
  }
  
  const lowerModelId = modelId.toLowerCase();

  // Claude 3+ family
  if (lowerModelId.includes('claude-3') || lowerModelId.includes('claude-3.5')) {
    return {
      supportsVision: true,
      supportsTools: true,
      maxTokens: 200000,
      maxImageSize: 5 * 1024 * 1024,
      supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    };
  }

  // GPT-4 Vision family
  if (lowerModelId.includes('gpt-4') && (lowerModelId.includes('vision') || lowerModelId.includes('turbo') || lowerModelId.includes('4o'))) {
    return {
      supportsVision: true,
      supportsTools: true,
      maxTokens: 128000,
      maxImageSize: 20 * 1024 * 1024,
      supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    };
  }

  // Gemini family
  if (lowerModelId.includes('gemini')) {
    return {
      supportsVision: true,
      supportsTools: true,
      maxTokens: 1000000,
      maxImageSize: 4 * 1024 * 1024,
      supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp'],
    };
  }

  // Qwen family (vision-capable models)
  if (lowerModelId.includes('qwen') && lowerModelId.includes('vl')) {
    return {
      supportsVision: true,
      supportsTools: true,
      maxTokens: 128000,
      maxImageSize: 10 * 1024 * 1024,
      supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    };
  }

  // Moonshot AI family (Kimi models with vision)
  if (lowerModelId.includes('moonshot') || lowerModelId.includes('kimi')) {
    // K2.6 has higher context window
    if (lowerModelId.includes('k2.6')) {
      return {
        supportsVision: true,
        supportsTools: true,
        maxTokens: 262142,
        maxImageSize: 10 * 1024 * 1024,
        supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      };
    }
    return {
      supportsVision: true,
      supportsTools: true,
      maxTokens: 128000,
      maxImageSize: 10 * 1024 * 1024,
      supportedImageFormats: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    };
  }

  // Default: no vision support
  return {
    supportsVision: false,
    supportsTools: true,
    maxTokens: 100000,
    maxImageSize: 0,
    supportedImageFormats: [],
  };
}

/**
 * Check if a model supports vision
 */
export function supportsVision(modelId: string): boolean {
  return getModelCapabilities(modelId).supportsVision;
}

/**
 * Check if a model supports tools
 */
export function supportsTools(modelId: string): boolean {
  return getModelCapabilities(modelId).supportsTools;
}

/**
 * Check if an image format is supported by a model
 */
export function supportsImageFormat(modelId: string, mimeType: string): boolean {
  const capabilities = getModelCapabilities(modelId);
  return capabilities.supportedImageFormats.includes(mimeType);
}

/**
 * Get max image size for a model
 */
export function getMaxImageSize(modelId: string): number {
  return getModelCapabilities(modelId).maxImageSize;
}

/**
 * Get all models that support vision
 */
export function getVisionModels(): string[] {
  return Object.keys(MODEL_CAPABILITIES).filter(
    (modelId) => MODEL_CAPABILITIES[modelId].supportsVision
  );
}

/**
 * Clear capability cache (useful for testing)
 */
export function clearCapabilityCache(): void {
  capabilityCache.clear();
}

/**
 * Add custom model capabilities (for extensibility)
 */
export function registerModelCapabilities(
  modelId: string,
  capabilities: ModelCapabilities
): void {
  MODEL_CAPABILITIES[modelId] = capabilities;
  capabilityCache.set(modelId, capabilities);
}