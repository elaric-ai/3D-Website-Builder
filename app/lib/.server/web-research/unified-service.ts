/**
 * Unified Web Research Service
 * Intelligently chooses between Tavily (fast) and TinyFish (deep)
 */

import { createTavilyClient } from '../tavily/client';
import { createTinyFishClient } from '../tinyfish/client';

interface ResearchResult {
  success: boolean;
  data?: any;
  source: 'tavily' | 'tinyfish' | 'none';
  duration: number;
  error?: string;
}

export class UnifiedWebResearchService {
  private tavilyClient: any;
  private tinyfishClient: any;
  private env: any;

  constructor(env?: any) {
    this.env = env;
    this.tavilyClient = createTavilyClient(env);
    this.tinyfishClient = createTinyFishClient(env);
    
    // Log which clients are available
    console.log('[WEB-RESEARCH] 🔧 Initializing service');
    console.log('[WEB-RESEARCH] Tavily client:', this.tavilyClient ? '✅ Available' : '❌ Not configured');
    console.log('[WEB-RESEARCH] TinyFish client:', this.tinyfishClient ? '✅ Available' : '❌ Not configured');
  }

  /**
   * Determine if query needs web research
   */
  shouldResearch(query: string): boolean {
    const lowerQuery = query.toLowerCase();
    
    const triggers = [
      // Time-sensitive queries
      'latest', 'current', 'recent', 'new', 'updated', 'today', 'now', 'this year',
      '2024', '2025', '2026', '2027', 'modern', 'upcoming', 'future',
      
      // Information requests
      'tell me about', 'tell me', 'about the', 'information about', 'info about',
      'details about', 'explain', 'describe',
      
      // Documentation & Learning
      'documentation', 'docs', 'api', 'reference', 'manual', 'specification',
      'how to', 'how do', 'how can', 'tutorial', 'guide', 'learn', 'teach',
      'example', 'sample', 'demo', 'walkthrough', 'step by step',
      
      // Installation & Setup
      'install', 'setup', 'set up', 'configure', 'integrate', 'add', 'enable',
      'initialize', 'create', 'start', 'begin', 'getting started',
      
      // Package & Dependencies
      'library', 'package', 'npm', 'yarn', 'pip', 'dependency', 'module',
      'framework', 'tool', 'plugin', 'extension',
      
      // Pricing & Business
      'pricing', 'cost', 'price', 'plan', 'subscription', 'free', 'paid',
      'tier', 'billing', 'charge',
      
      // Search & Discovery
      'find', 'search', 'look up', 'get', 'show me', 'list', 'what is',
      'what are', 'where', 'which', 'who', 'when',
      
      // Comparison & Analysis
      'compare', 'vs', 'versus', 'difference', 'better', 'best', 'alternative',
      'similar', 'like', 'instead of', 'replace',
      
      // Versions & Updates
      'version', 'release', 'changelog', 'update', 'upgrade', 'migrate',
      'breaking change', 'deprecated',
      
      // Troubleshooting
      'error', 'issue', 'problem', 'fix', 'solve', 'debug', 'troubleshoot',
      'not working', 'broken', 'fail',
      
      // Specific Technologies (common queries)
      'react', 'vue', 'angular', 'node', 'python', 'java', 'javascript',
      'typescript', 'next.js', 'nextjs', 'tailwind', 'supabase', 'vercel',
      'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'api key', 'authentication',
      
      // Products & Devices (need current info)
      'iphone', 'ipad', 'macbook', 'samsung', 'galaxy', 'pixel', 'android',
      'windows', 'mac', 'linux', 'chrome', 'firefox', 'safari', 'edge',
      'playstation', 'xbox', 'nintendo', 'switch', 'tesla', 'nvidia', 'amd',
      
      // Question words (often need current info)
      'what', 'why', 'how', 'when', 'where', 'which', 'who',
    ];

    const hasMatch = triggers.some(trigger => lowerQuery.includes(trigger));
    
    if (hasMatch) {
      console.log('[WEB-RESEARCH] ✅ Query matches trigger keywords');
    } else {
      console.log('[WEB-RESEARCH] ⏭️ Query does not match any trigger keywords');
    }
    
    return hasMatch;
  }

  /**
   * Enhance query with conversation context for follow-up questions
   * Handles pronouns like "it", "this", "that" by adding context from previous messages
   */
  enhanceQueryWithContext(query: string, messages: any[]): string {
    const lowerQuery = query.toLowerCase().trim();
    
    // Check if query is a follow-up (short, has pronouns, or lacks specific nouns)
    const isFollowUp = 
      query.length < 50 || // Short query
      /\b(it|this|that|they|them|its|their)\b/i.test(query) || // Has pronouns
      /^(when|where|why|how|what|which|who)\b/i.test(query); // Starts with question word
    
    if (!isFollowUp || messages.length < 2) {
      return query; // No enhancement needed
    }
    
    // Look back through recent messages to find context
    // Check last 3 user messages and last 2 assistant messages
    let contextTopics: string[] = [];
    
    for (let i = messages.length - 2; i >= 0 && i >= messages.length - 6; i--) {
      const msg = messages[i];
      const content = typeof msg.content === 'string' ? msg.content : '';
      
      if (!content) continue;
      
      // Extract potential topics (capitalized words, technical terms)
      const topics = content.match(/\b[A-Z][a-zA-Z0-9\s\-\.]{2,30}\b/g);
      if (topics && topics.length > 0) {
        // Take first 2-3 topics from each message
        contextTopics.push(...topics.slice(0, 3));
      }
      
      // Stop after finding enough context
      if (contextTopics.length >= 3) break;
    }
    
    // If we found context, enhance the query
    if (contextTopics.length > 0) {
      // Remove duplicates and take top 2
      const uniqueTopics = [...new Set(contextTopics)].slice(0, 2);
      const contextStr = uniqueTopics.join(' ');
      
      // Enhance query based on pattern
      if (/^when\b/i.test(query)) {
        return `When was ${contextStr} ${query.replace(/^when\s*/i, '')}`.trim();
      } else if (/^where\b/i.test(query)) {
        return `Where ${contextStr} ${query.replace(/^where\s*/i, '')}`.trim();
      } else if (/^why\b/i.test(query)) {
        return `Why ${contextStr} ${query.replace(/^why\s*/i, '')}`.trim();
      } else if (/^how\b/i.test(query)) {
        return `How ${contextStr} ${query.replace(/^how\s*/i, '')}`.trim();
      } else if (/^what\b/i.test(query)) {
        return `What ${contextStr} ${query.replace(/^what\s*/i, '')}`.trim();
      } else {
        // For other queries, prepend context
        return `${contextStr} ${query}`.trim();
      }
    }
    
    return query; // No enhancement possible
  }

  /**
   * Determine which service to use
   * Tavily: Fast queries, general search
   * TinyFish: Deep scraping, specific URLs
   */
  private chooseService(query: string): 'tavily' | 'tinyfish' | 'both' {
    const lowerQuery = query.toLowerCase();

    console.log('[WEB-RESEARCH] 🤔 Choosing service for query:', query.substring(0, 50));
    console.log('[WEB-RESEARCH] Tavily available?', !!this.tavilyClient);
    console.log('[WEB-RESEARCH] TinyFish available?', !!this.tinyfishClient);

    // Use TinyFish for deep scraping needs
    if (
      lowerQuery.includes('scrape') ||
      lowerQuery.includes('extract') ||
      lowerQuery.includes('detailed') ||
      lowerQuery.includes('full content')
    ) {
      console.log('[WEB-RESEARCH] 📋 Deep scraping keywords detected');
      return this.tinyfishClient ? 'tinyfish' : 'tavily';
    }

    // Use Tavily for fast queries (preferred)
    if (this.tavilyClient) {
      console.log('[WEB-RESEARCH] ⚡ Choosing Tavily (fast search)');
      return 'tavily';
    }

    // Fallback to TinyFish
    if (this.tinyfishClient) {
      console.log('[WEB-RESEARCH] 🐟 Falling back to TinyFish');
      return 'tinyfish';
    }

    console.log('[WEB-RESEARCH] ⚠️ No service available, will fail');
    return 'tavily'; // Will fail gracefully
  }

  /**
   * Execute web research with intelligent service selection
   */
  async research(query: string): Promise<ResearchResult> {
    const startTime = Date.now();
    const service = this.chooseService(query);

    console.log('[WEB-RESEARCH] 🎯 Selected service:', service);

    try {
      if (service === 'tavily' && this.tavilyClient) {
        console.log('[WEB-RESEARCH] 🚀 Using Tavily (fast)');
        
        const result = await this.tavilyClient.search({
          query,
          search_depth: 'basic',
          max_results: 5,
          include_answer: true,
        });

        if (result.success) {
          console.log('[WEB-RESEARCH] ✅ Tavily completed in', result.duration, 'ms');
          
          // Log detailed response preview (200 words)
          if (result.answer) {
            const words = result.answer.split(/\s+/).slice(0, 200).join(' ');
            console.log('[WEB-RESEARCH] 📝 Answer preview (200 words):');
            console.log(words + (result.answer.split(/\s+/).length > 200 ? '...' : ''));
          }
          
          if (result.results && result.results.length > 0) {
            console.log('[WEB-RESEARCH] 📚 Sources found:', result.results.length);
            result.results.forEach((r: any, i: number) => {
              console.log(`[WEB-RESEARCH]   ${i + 1}. ${r.title} - ${r.url}`);
            });
          }
          
          return {
            success: true,
            data: {
              answer: result.answer,
              results: result.results,
            },
            source: 'tavily',
            duration: Date.now() - startTime,
          };
        }
      }

      if (service === 'tinyfish' && this.tinyfishClient) {
        console.log('[WEB-RESEARCH] 🐟 Using TinyFish (deep scraping)');
        
        const result = await this.tinyfishClient.research({
          url: this.extractUrl(query) || 'https://www.google.com',
          goal: `Research and extract information about: ${query}`,
          proxy_config: { enabled: false },
        });

        if (result.type === 'COMPLETE' && result.resultJson) {
          console.log('[WEB-RESEARCH] ✅ TinyFish completed');
          return {
            success: true,
            data: result.resultJson,
            source: 'tinyfish',
            duration: Date.now() - startTime,
          };
        }
      }

      return {
        success: false,
        source: 'none',
        duration: Date.now() - startTime,
        error: 'No research service available',
      };
    } catch (error) {
      console.error('[WEB-RESEARCH] ❌ Error:', error);
      return {
        success: false,
        source: 'none',
        duration: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Extract URL from query if present
   */
  private extractUrl(query: string): string | undefined {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = query.match(urlRegex);
    return matches?.[0];
  }

  /**
   * Format research results for LLM context
   */
  formatForContext(result: ResearchResult): string {
    if (!result.success || !result.data) {
      return '';
    }

    if (result.source === 'tavily') {
      const formatted = `
<web_research source="Tavily" duration="${result.duration}ms">
${result.data.answer ? `<answer>${result.data.answer}</answer>` : ''}
<results>
${result.data.results?.map((r: any, i: number) => `
  <result index="${i + 1}">
    <title>${r.title}</title>
    <url>${r.url}</url>
    <content>${r.content}</content>
    <relevance>${r.score}</relevance>
  </result>
`).join('')}
</results>
</web_research>

Use the above current web data to provide accurate, up-to-date information.
`.trim();

      // Log that context is being formatted for injection
      console.log('[WEB-RESEARCH] 📦 Formatting context for AI injection');
      console.log('[WEB-RESEARCH] 📏 Context size:', formatted.length, 'characters');
      console.log('[WEB-RESEARCH] ✅ Context ready to inject into AI prompt');
      
      return formatted;
    }

    if (result.source === 'tinyfish') {
      return `
<web_research source="TinyFish" duration="${result.duration}ms">
<data>
${JSON.stringify(result.data, null, 2)}
</data>
</web_research>

Use the above scraped web data to provide accurate information.
`.trim();
    }

    return '';
  }
}

/**
 * Create unified web research service instance
 */
export function createUnifiedWebResearch(env?: any): UnifiedWebResearchService {
  return new UnifiedWebResearchService(env);
}

/**
 * Singleton instance (for backward compatibility, but won't work in Cloudflare Workers production)
 * Use createUnifiedWebResearch(env) instead
 */
export const unifiedWebResearch = new UnifiedWebResearchService();
