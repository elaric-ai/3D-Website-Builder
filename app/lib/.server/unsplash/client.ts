/**
 * Unsplash API Client
 * Free stock photos with CORS enabled - perfect for WebContainer
 * Docs: https://unsplash.com/documentation
 */

export interface UnsplashPhoto {
  id: string;
  url: string;
  thumbnail: string;
  alt: string;
  photographer: string;
  photographerUrl: string;
  downloadUrl: string;
}

/**
 * Search photos on Unsplash
 * All images have CORS enabled - work perfectly in WebContainer!
 */
export async function searchPhotos(query: string, count = 10): Promise<UnsplashPhoto[]> {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY;
  
  if (!apiKey) {
    throw new Error('UNSPLASH_ACCESS_KEY not configured');
  }

  console.log('[UNSPLASH] 🖼️ Searching photos:', query);
  const startTime = Date.now();

  try {
    const response = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${count}&orientation=landscape`,
      {
        headers: {
          'Authorization': `Client-ID ${apiKey}`,
          'Accept-Version': 'v1',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Unsplash API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const duration = Date.now() - startTime;

    const photos: UnsplashPhoto[] = (data.results || []).map((photo: any) => ({
      id: photo.id,
      url: photo.urls.regular, // High quality, CORS-enabled
      thumbnail: photo.urls.small, // Smaller version
      alt: photo.alt_description || photo.description || query,
      photographer: photo.user.name,
      photographerUrl: photo.user.links.html,
      downloadUrl: photo.links.download_location, // For tracking downloads
    }));

    console.log('[UNSPLASH] ✅ Found', photos.length, 'photos in', duration, 'ms');
    console.log('[UNSPLASH] 🌐 All images are CORS-enabled and will work in WebContainer!');

    return photos;
  } catch (error) {
    console.error('[UNSPLASH] ❌ Error:', error);
    throw error;
  }
}

/**
 * Get random photos from Unsplash
 */
export async function getRandomPhotos(query?: string, count = 10): Promise<UnsplashPhoto[]> {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY;
  
  if (!apiKey) {
    throw new Error('UNSPLASH_ACCESS_KEY not configured');
  }

  console.log('[UNSPLASH] 🎲 Getting random photos:', query || 'any');
  const startTime = Date.now();

  try {
    const url = query
      ? `https://api.unsplash.com/photos/random?query=${encodeURIComponent(query)}&count=${count}&orientation=landscape`
      : `https://api.unsplash.com/photos/random?count=${count}&orientation=landscape`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Client-ID ${apiKey}`,
        'Accept-Version': 'v1',
      },
    });

    if (!response.ok) {
      throw new Error(`Unsplash API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const duration = Date.now() - startTime;

    // Response is array for random photos
    const photosArray = Array.isArray(data) ? data : [data];

    const photos: UnsplashPhoto[] = photosArray.map((photo: any) => ({
      id: photo.id,
      url: photo.urls.regular,
      thumbnail: photo.urls.small,
      alt: photo.alt_description || photo.description || query || 'Random photo',
      photographer: photo.user.name,
      photographerUrl: photo.user.links.html,
      downloadUrl: photo.links.download_location,
    }));

    console.log('[UNSPLASH] ✅ Got', photos.length, 'random photos in', duration, 'ms');

    return photos;
  } catch (error) {
    console.error('[UNSPLASH] ❌ Error:', error);
    throw error;
  }
}
