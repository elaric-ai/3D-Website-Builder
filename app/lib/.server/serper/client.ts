/**
 * Serper.dev API Client
 * Google Search API for web results, images, news, etc.
 * Docs: https://serper.dev/docs
 */

export interface SerperImageResult {
  title: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  thumbnailUrl: string;
  thumbnailWidth: number;
  thumbnailHeight: number;
  source: string;
  domain: string;
  link: string;
  position: number;
}

export interface SerperSearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
  date?: string;
}

export interface SerperResponse {
  searchParameters: {
    q: string;
    type: string;
    num: number;
  };
  images?: SerperImageResult[];
  organic?: SerperSearchResult[];
  answerBox?: {
    answer?: string;
    snippet?: string;
    title?: string;
  };
}

/**
 * Search Google Images via Serper.dev
 */
export async function searchImages(query: string, num = 10, env?: any): Promise<SerperImageResult[]> {
  const apiKey = env?.SERPER_API_KEY || process.env.SERPER_API_KEY;
  
  if (!apiKey) {
    throw new Error('SERPER_API_KEY not configured');
  }

  console.log('[SERPER] 🖼️ Searching images:', query);
  const startTime = Date.now();

  try {
    const response = await fetch('https://google.serper.dev/images', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: query,
        num: num, // Number of results (1-100)
      }),
    });

    if (!response.ok) {
      throw new Error(`Serper API error: ${response.status} ${response.statusText}`);
    }

    const data: SerperResponse = await response.json();
    const duration = Date.now() - startTime;

    console.log('[SERPER] ✅ Found', data.images?.length || 0, 'images in', duration, 'ms');

    return data.images || [];
  } catch (error) {
    console.error('[SERPER] ❌ Error:', error);
    throw error;
  }
}

/**
 * Search Google Web via Serper.dev
 */
export async function searchWeb(query: string, num = 10, env?: any): Promise<SerperSearchResult[]> {
  const apiKey = env?.SERPER_API_KEY || process.env.SERPER_API_KEY;
  
  if (!apiKey) {
    throw new Error('SERPER_API_KEY not configured');
  }

  console.log('[SERPER] 🔍 Searching web:', query);
  const startTime = Date.now();

  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: query,
        num: num,
      }),
    });

    if (!response.ok) {
      throw new Error(`Serper API error: ${response.status} ${response.statusText}`);
    }

    const data: SerperResponse = await response.json();
    const duration = Date.now() - startTime;

    console.log('[SERPER] ✅ Found', data.organic?.length || 0, 'results in', duration, 'ms');

    return data.organic || [];
  } catch (error) {
    console.error('[SERPER] ❌ Error:', error);
    throw error;
  }
}

/**
 * Get answer box from Google (featured snippet)
 */
export async function getAnswerBox(query: string, env?: any): Promise<string | null> {
  const apiKey = env?.SERPER_API_KEY || process.env.SERPER_API_KEY;
  
  if (!apiKey) {
    throw new Error('SERPER_API_KEY not configured');
  }

  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: query,
        num: 1,
      }),
    });

    if (!response.ok) {
      return null;
    }

    const data: SerperResponse = await response.json();
    
    if (data.answerBox?.answer) {
      return data.answerBox.answer;
    }
    
    if (data.answerBox?.snippet) {
      return data.answerBox.snippet;
    }

    return null;
  } catch (error) {
    console.error('[SERPER] ❌ Error getting answer box:', error);
    return null;
  }
}
