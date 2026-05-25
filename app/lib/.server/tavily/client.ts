/**
 * Tavily Search API Client
 * Fast web search optimized for AI (2-3 seconds)
 * Free tier: 1000 searches/month
 * Get API key: https://tavily.com
 */

interface TavilyConfig {
  apiKey: string;
  timeout?: number;
}

interface TavilyRequest {
  query: string;
  search_depth?: 'basic' | 'advanced';
  max_results?: number;
  include_answer?: boolean;
  include_raw_content?: boolean;
}

interface TavilyResponse {
  success: boolean;
  answer?: string;
  results?: Array<{
    title: string;
    url: string;
    content: string;
    score: number;
  }>;
  duration: number;
  error?: string;
}

export class TavilyClient {
  private config: TavilyConfig;
  private readonly DEFAULT_TIMEOUT = 10000; // 10 seconds

  constructor(config: TavilyConfig) {
    this.config = {
      ...config,
      timeout: config.timeout || this.DEFAULT_TIMEOUT,
    };
  }

  /**
   * Execute fast web search
   */
  async search(request: TavilyRequest): Promise<TavilyResponse> {
    console.log('[TAVILY] 🔍 Starting search...');
    console.log('[TAVILY] Query:', request.query);
    console.log('[TAVILY] Search depth:', request.search_depth || 'basic');
    console.log('[TAVILY] Max results:', request.max_results || 5);
    
    if (!this.config.apiKey || this.config.apiKey === 'your_tavily_api_key_here') {
      console.error('[TAVILY] ❌ API key not configured');
      throw new Error('Tavily API key not configured');
    }

    console.log('[TAVILY] ✅ API key found (length:', this.config.apiKey.length, ')');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
    const startTime = Date.now();

    try {
      const requestBody = {
        api_key: this.config.apiKey,
        query: request.query,
        search_depth: request.search_depth || 'basic',
        max_results: request.max_results || 5,
        include_answer: request.include_answer !== false,
        include_raw_content: request.include_raw_content || false,
      };

      console.log('[TAVILY] 📤 Sending request to https://api.tavily.com/search');
      console.log('[TAVILY] Request body (without API key):', {
        query: requestBody.query,
        search_depth: requestBody.search_depth,
        max_results: requestBody.max_results,
        include_answer: requestBody.include_answer,
        include_raw_content: requestBody.include_raw_content,
      });

      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      console.log('[TAVILY] 📥 Response received');
      console.log('[TAVILY] Status:', response.status, response.statusText);
      console.log('[TAVILY] Duration:', duration, 'ms');

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[TAVILY] ❌ API error response:', errorText);
        throw new Error(`Tavily API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      
      console.log('[TAVILY] ✅ Response parsed successfully');
      console.log('[TAVILY] Answer available:', !!data.answer);
      console.log('[TAVILY] Results count:', data.results?.length || 0);
      
      if (data.answer) {
        console.log('[TAVILY] Answer preview:', data.answer.substring(0, 100) + '...');
      }
      
      if (data.results && data.results.length > 0) {
        console.log('[TAVILY] Top result:', data.results[0].title);
        console.log('[TAVILY] Top result URL:', data.results[0].url);
      }

      return {
        success: true,
        answer: data.answer,
        results: data.results,
        duration,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;
      
      console.error('[TAVILY] ❌ Search failed after', duration, 'ms');
      
      if (error instanceof Error) {
        console.error('[TAVILY] Error name:', error.name);
        console.error('[TAVILY] Error message:', error.message);
        
        if (error.name === 'AbortError') {
          console.error('[TAVILY] ⏱️ Request timeout (exceeded', this.config.timeout, 'ms)');
          throw new Error('Tavily request timeout');
        }
        throw error;
      }
      
      console.error('[TAVILY] Unknown error type:', typeof error);
      throw new Error('Unknown Tavily error');
    }
  }

  /**
   * Check if Tavily is configured
   */
  static isConfigured(env?: any): boolean {
    console.log('[TAVILY] 🔍 Validating configuration...');
    
    const apiKey = env?.TAVILY_API_KEY || process.env.TAVILY_API_KEY;
    const isValid = !!(apiKey && apiKey !== 'your_tavily_api_key_here');
    
    console.log('[TAVILY] API key exists:', !!apiKey);
    console.log('[TAVILY] API key is not placeholder:', apiKey !== 'your_tavily_api_key_here');
    console.log('[TAVILY] Configuration valid:', isValid);
    
    if (!isValid) {
      console.error('[TAVILY] ❌ Configuration check failed:');
      console.error('[TAVILY]   - API key exists:', !!apiKey);
      console.error('[TAVILY]   - API key is not placeholder:', apiKey !== 'your_tavily_api_key_here');
      if (apiKey === 'your_tavily_api_key_here') {
        console.error('[TAVILY]   - API key is still the placeholder value');
      }
    }
    
    return isValid;
  }
}

/**
 * Create Tavily client instance
 */
export function createTavilyClient(env?: any): TavilyClient | null {
  console.log('[TAVILY] 🔧 Initializing Tavily client...');
  console.log('[TAVILY] Environment object provided:', !!env);
  
  const envApiKey = env?.TAVILY_API_KEY;
  const processApiKey = process.env.TAVILY_API_KEY;
  
  console.log('[TAVILY] env.TAVILY_API_KEY exists:', !!envApiKey);
  if (envApiKey) {
    console.log('[TAVILY] env.TAVILY_API_KEY length:', envApiKey.length);
    console.log('[TAVILY] env.TAVILY_API_KEY preview:', envApiKey.substring(0, 10) + '...');
  }
  
  console.log('[TAVILY] process.env.TAVILY_API_KEY exists:', !!processApiKey);
  if (processApiKey) {
    console.log('[TAVILY] process.env.TAVILY_API_KEY length:', processApiKey.length);
    console.log('[TAVILY] process.env.TAVILY_API_KEY preview:', processApiKey.substring(0, 10) + '...');
  }
  
  const apiKey = envApiKey || processApiKey;
  console.log('[TAVILY] Final API key selected:', !!apiKey);
  console.log('[TAVILY] API key source:', envApiKey ? 'env object' : processApiKey ? 'process.env' : 'none');
  
  if (!TavilyClient.isConfigured(env)) {
    console.error('[TAVILY] ❌ Configuration validation failed - returning null');
    console.error('[TAVILY] Available env keys:', env ? Object.keys(env).filter(k => k.includes('TAVILY') || k.includes('API')).join(', ') : 'no env object');
    return null;
  }

  console.log('[TAVILY] ✅ Configuration validated - creating client instance');
  return new TavilyClient({
    apiKey: apiKey!,
  });
}
