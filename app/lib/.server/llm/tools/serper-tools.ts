/**
 * Serper.dev Tool Definitions
 * Google Search API tools for images, web, and news
 */

import { z } from 'zod';

export const serperTools = {
  search_images: {
    description: `🚨 CRITICAL: Use this tool when users ask for images in their apps! 🚨
    
    Search for images using Google Images via Serper.dev. 
    Returns REAL image URLs that you MUST use in generated code.
    
    When to use:
    - User asks to "create app with [X] images" → Call this tool FIRST!
    - User wants "photos of [X]" → Call this tool!
    - User needs "images for gallery/landing page" → Call this tool!
    
    DO NOT use placeholder URLs (unsplash.com, example.com, etc.)
    DO NOT make up fake image URLs
    ALWAYS call this tool to get REAL URLs, then use them in your code!
    
    Examples:
    - "Create React app with puppy images" → search_images("cute puppies", 10)
    - "Show me sunset photos" → search_images("sunset beach", 5)
    - "I need product images" → search_images("product photography", 8)`,
    parameters: z.object({
      query: z.string().describe('Search query for images (e.g., "cute puppies", "sunset beach", "modern architecture")'),
      count: z.number().optional().default(10).describe('Number of images to return (1-100, default: 10)'),
    }),
  },
  
  search_news: {
    description: `Search for latest news articles using Google News via Serper.dev.
    Use this when users ask for news, current events, or latest updates about a topic.
    Returns recent news articles with titles, links, snippets, and dates.
    
    Examples:
    - "Latest AI news"
    - "Recent updates about React"
    - "What's happening with OpenAI?"
    - "Show me tech news from today"`,
    parameters: z.object({
      query: z.string().describe('Search query for news (e.g., "AI technology", "React updates", "tech news")'),
      count: z.number().optional().default(10).describe('Number of news articles to return (1-100, default: 10)'),
    }),
  },
  
  search_web: {
    description: `Search the web using Google Search via Serper.dev.
    Use this when users need quick web search results with titles, links, and snippets.
    Returns Google search results similar to what you see on google.com.
    Note: For in-depth research with AI-generated answers, use autonomous mode (Tavily) instead.
    
    Examples:
    - "Search for React documentation"
    - "Find tutorials about Next.js"
    - "Look up Tailwind CSS examples"`,
    parameters: z.object({
      query: z.string().describe('Search query (e.g., "React hooks tutorial", "Next.js documentation")'),
      count: z.number().optional().default(10).describe('Number of results to return (1-100, default: 10)'),
    }),
  },
};
