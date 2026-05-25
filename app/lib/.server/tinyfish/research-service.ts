/**
 * Web Research Service
 * Intelligent query analysis and web data fetching
 */

import { createTinyFishClient } from './client';

interface ResearchResult {
  success: boolean;
  data?: any;
  error?: string;
  duration: number;
}

export class WebResearchService {
  private client = createTinyFishClient();

  /**
   * Determine if query would benefit from web research
   */
  shouldResearch(query: string): boolean {
    if (!this.client) {
      console.log('[TINYFISH] ❌ Client not configured');
      return false;
    }

    const lowerQuery = query.toLowerCase();
    
    // Keywords that indicate need for live web data
    const triggers = [
      'latest', 'current', 'recent', 'new', 'updated',
      'documentation', 'docs', 'api', 'reference',
      'how to integrate', 'how to use', 'how to install',
      'library', 'package', 'npm', 'dependency',
      'pricing', 'cost', 'price', 'compare',
      'find', 'search', 'look up', 'get',
      'example', 'tutorial', 'guide',
      'version', 'release', 'changelog',
    ];

    const shouldResearch = triggers.some(trigger => lowerQuery.includes(trigger));
    console.log('[TINYFISH] 🔍 Query analysis:', {
      query: query.substring(0, 100),
      shouldResearch,
      matchedTriggers: triggers.filter(t => lowerQuery.includes(t))
    });
    
    return shouldResearch;
  }

  /**
   * Extract relevant URLs from query
   */
  private extractUrls(query: string): string[] {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = query.match(urlRegex);
    return matches || [];
  }

  /**
   * Generate research goal from user query
   */
  private generateResearchGoal(query: string): string {
    // Extract key information needs
    const lowerQuery = query.toLowerCase();
    
    if (lowerQuery.includes('documentation') || lowerQuery.includes('docs')) {
      return `Find official documentation, API references, and usage examples for: ${query}. Return structured JSON with documentation links, code examples, and key concepts.`;
    }
    
    if (lowerQuery.includes('pricing') || lowerQuery.includes('cost')) {
      return `Find current pricing information, plans, and costs for: ${query}. Return structured JSON with pricing tiers, features, and comparisons.`;
    }
    
    if (lowerQuery.includes('how to')) {
      return `Find step-by-step guides, tutorials, and implementation examples for: ${query}. Return structured JSON with instructions, code snippets, and best practices.`;
    }
    
    if (lowerQuery.includes('compare')) {
      return `Compare and analyze options for: ${query}. Return structured JSON with feature comparisons, pros/cons, and recommendations.`;
    }
    
    // Default: general research
    return `Research and extract up-to-date structured information about: ${query}. Return comprehensive JSON with relevant data, links, and key findings.`;
  }

  /**
   * Determine target URL for research
   */
  private determineTargetUrl(query: string): string | undefined {
    // Check for explicit URLs in query
    const urls = this.extractUrls(query);
    if (urls.length > 0) {
      return urls[0];
    }

    // Infer URL from context
    const lowerQuery = query.toLowerCase();
    
    if (lowerQuery.includes('npm') || lowerQuery.includes('package')) {
      return 'https://www.npmjs.com';
    }
    
    if (lowerQuery.includes('github')) {
      return 'https://github.com';
    }
    
    if (lowerQuery.includes('stack overflow')) {
      return 'https://stackoverflow.com';
    }
    
    // Let TinyFish search the web
    return undefined;
  }

  /**
   * Execute web research
   */
  async research(query: string): Promise<ResearchResult> {
    const startTime = Date.now();

    if (!this.client) {
      console.log('[TINYFISH] ❌ Client not configured');
      return {
        success: false,
        error: 'TinyFish not configured',
        duration: Date.now() - startTime,
      };
    }

    try {
      const goal = this.generateResearchGoal(query);
      const url = this.determineTargetUrl(query);

      console.log('[TINYFISH] 🚀 Starting research:', {
        goal: goal.substring(0, 100) + '...',
        targetUrl: url || 'web search',
      });

      const result = await this.client.research({
        url,
        goal,
        proxy_config: { enabled: false },
      });

      console.log('[TINYFISH] 📊 Research result:', {
        type: result.type,
        status: result.status,
        hasData: !!result.resultJson,
        dataSize: result.resultJson ? JSON.stringify(result.resultJson).length : 0,
        duration: Date.now() - startTime + 'ms'
      });

      if (result.type === 'COMPLETE' && result.resultJson) {
        console.log('[TINYFISH] ✅ Research successful!');
        console.log('[TINYFISH] 📦 Data preview:', JSON.stringify(result.resultJson).substring(0, 200) + '...');
        
        return {
          success: true,
          data: result.resultJson,
          duration: Date.now() - startTime,
        };
      }

      console.log('[TINYFISH] ⚠️ Research failed:', result.error || 'No data returned');
      return {
        success: false,
        error: result.error || 'Research failed',
        duration: Date.now() - startTime,
      };
    } catch (error) {
      console.error('[TINYFISH] ❌ Research error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * Format research results for LLM context
   */
  formatForContext(result: ResearchResult): string {
    if (!result.success || !result.data) {
      console.log('[TINYFISH] ⚠️ No data to format for context');
      return '';
    }

    const formatted = `
<web_research>
<source>TinyFish Web Agent</source>
<duration>${result.duration}ms</duration>
<data>
${JSON.stringify(result.data, null, 2)}
</data>
</web_research>

The above data was retrieved from live web sources. Use it to provide accurate, up-to-date information in your response.
`.trim();

    console.log('[TINYFISH] 📝 Formatted context length:', formatted.length, 'characters');
    return formatted;
  }
}

/**
 * Singleton instance
 */
export const webResearchService = new WebResearchService();
