/**
 * Serper.dev Tool Handlers
 * Execute Serper API calls for images, web, and news search
 */

import { searchImages, searchWeb } from '~/lib/.server/serper/client';

export async function handleSearchImages(params: { query: string; count?: number }) {
  console.log('[SERPER-TOOL] 🖼️ Searching images:', params.query);
  
  try {
    const images = await searchImages(params.query, params.count || 10);
    
    console.log('[SERPER-TOOL] ✅ Found', images.length, 'images');
    
    // Log first 3 images for preview
    if (images.length > 0) {
      console.log('[SERPER-TOOL] 📸 Sample images:');
      images.slice(0, 3).forEach((img, i) => {
        console.log(`[SERPER-TOOL]   ${i + 1}. ${img.title}`);
        console.log(`[SERPER-TOOL]      URL: ${img.imageUrl}`);
        console.log(`[SERPER-TOOL]      Size: ${img.imageWidth}x${img.imageHeight}`);
        console.log(`[SERPER-TOOL]      Source: ${img.domain}`);
      });
      if (images.length > 3) {
        console.log(`[SERPER-TOOL]   ... and ${images.length - 3} more images`);
      }
    }
    
    // Return formatted text that AI can display directly
    const imageList = images.map((img, i) => 
      `${i + 1}. ![${img.title}](${img.imageUrl})\n   Source: ${img.domain} | Size: ${img.imageWidth}x${img.imageHeight}`
    ).join('\n\n');
    
    return `Found ${images.length} images for "${params.query}":\n\n${imageList}\n\nYou can use these image URLs in your code or projects.`;
  } catch (error) {
    console.error('[SERPER-TOOL] ❌ Error:', error);
    return `Failed to search images: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

export async function handleSearchNews(params: { query: string; count?: number }) {
  console.log('[SERPER-TOOL] 📰 Searching news:', params.query);
  
  try {
    const response = await fetch('https://google.serper.dev/news', {
      method: 'POST',
      headers: {
        'X-API-KEY': process.env.SERPER_API_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: params.query,
        num: params.count || 10,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Serper API error: ${response.status}`);
    }
    
    const data = await response.json();
    const news = data.news || [];
    
    console.log('[SERPER-TOOL] ✅ Found', news.length, 'news articles');
    
    // Log first 3 articles for preview
    if (news.length > 0) {
      console.log('[SERPER-TOOL] 📰 Sample articles:');
      news.slice(0, 3).forEach((article: any, i: number) => {
        console.log(`[SERPER-TOOL]   ${i + 1}. ${article.title}`);
        console.log(`[SERPER-TOOL]      Link: ${article.link}`);
        console.log(`[SERPER-TOOL]      Date: ${article.date || 'N/A'}`);
        console.log(`[SERPER-TOOL]      Source: ${article.source || 'N/A'}`);
      });
      if (news.length > 3) {
        console.log(`[SERPER-TOOL]   ... and ${news.length - 3} more articles`);
      }
    }
    
    return {
      success: true,
      count: news.length,
      query: params.query,
      articles: news.map((article: any) => ({
        title: article.title,
        link: article.link,
        snippet: article.snippet,
        date: article.date,
        source: article.source,
        imageUrl: article.imageUrl,
      })),
      message: `Found ${news.length} news articles about "${params.query}".`,
    };
  } catch (error) {
    console.error('[SERPER-TOOL] ❌ Error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      message: `Failed to search news: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export async function handleSearchWeb(params: { query: string; count?: number }) {
  console.log('[SERPER-TOOL] 🔍 Searching web:', params.query);
  
  try {
    const results = await searchWeb(params.query, params.count || 10);
    
    console.log('[SERPER-TOOL] ✅ Found', results.length, 'results');
    
    return {
      success: true,
      count: results.length,
      query: params.query,
      results: results.map(result => ({
        title: result.title,
        link: result.link,
        snippet: result.snippet,
        position: result.position,
        date: result.date,
      })),
      message: `Found ${results.length} web results for "${params.query}".`,
    };
  } catch (error) {
    console.error('[SERPER-TOOL] ❌ Error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      message: `Failed to search web: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}
