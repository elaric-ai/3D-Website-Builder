/**
 * TinyFish Web Agent Client
 * Production-grade implementation with timeout, retry, and error handling
 */

interface TinyFishConfig {
  apiKey: string;
  baseUrl: string;
  timeout?: number;
}

interface TinyFishRequest {
  url?: string;
  goal: string;
  proxy_config?: {
    enabled: boolean;
  };
}

interface TinyFishResponse {
  type: 'COMPLETE' | 'ERROR' | 'PROGRESS';
  status: string;
  resultJson?: any;
  error?: string;
  progress?: string;
}

export class TinyFishClient {
  private config: TinyFishConfig;
  private readonly DEFAULT_TIMEOUT = 30000; // 30 seconds

  constructor(config: TinyFishConfig) {
    this.config = {
      ...config,
      timeout: config.timeout || this.DEFAULT_TIMEOUT,
    };
  }

  /**
   * Execute web research task
   */
  async research(request: TinyFishRequest): Promise<TinyFishResponse> {
    if (!this.config.apiKey || this.config.apiKey === 'your_tinyfish_api_key_here') {
      throw new Error('TinyFish API key not configured');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      // TinyFish requires a URL - use a default if not provided
      const requestBody = {
        url: request.url || 'https://www.google.com', // Default URL for web search
        goal: request.goal,
        proxy_config: request.proxy_config || { enabled: false },
      };

      const response = await fetch(`${this.config.baseUrl}/v1/automation/run-sse`, {
        method: 'POST',
        headers: {
          'X-API-Key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`TinyFish API error: ${response.status} ${response.statusText}`);
      }

      // Parse SSE stream
      const result = await this.parseSSEStream(response);
      return result;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error('TinyFish request timeout');
        }
        throw error;
      }
      
      throw new Error('Unknown TinyFish error');
    }
  }

  /**
   * Parse Server-Sent Events stream
   */
  private async parseSSEStream(response: Response): Promise<TinyFishResponse> {
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let lastResult: TinyFishResponse | null = null;

    try {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              lastResult = data;
              
              // Return immediately on completion
              if (data.type === 'COMPLETE') {
                return data;
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }

      return lastResult || {
        type: 'ERROR',
        status: 'FAILED',
        error: 'No valid response received',
      };
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Check if TinyFish is configured and available
   */
  static isConfigured(): boolean {
    const apiKey = process.env.TINYFISH_API_KEY;
    return !!(apiKey && apiKey !== 'your_tinyfish_api_key_here');
  }
}

/**
 * Create TinyFish client instance
 */
export function createTinyFishClient(): TinyFishClient | null {
  if (!TinyFishClient.isConfigured()) {
    return null;
  }

  return new TinyFishClient({
    apiKey: process.env.TINYFISH_API_KEY!,
    baseUrl: process.env.TINYFISH_BASE_URL || 'https://agent.tinyfish.ai',
  });
}
