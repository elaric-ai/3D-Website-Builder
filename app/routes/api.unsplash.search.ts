/**
 * Unsplash Search API Route
 * Provides contextual image search for AI-generated websites
 * POST /api/unsplash/search
 */
import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';
import { searchPhotos } from '~/lib/.server/unsplash/client';

export async function action({ request }: ActionFunctionArgs) {
  try {
    const { query, count = 10 } = await request.json();

    if (!query || typeof query !== 'string') {
      return json(
        { success: false, error: 'Query parameter is required' },
        { status: 400 }
      );
    }

    console.log('[UNSPLASH-API] Searching for:', query, 'count:', count);

    const photos = await searchPhotos(query, count);

    return json({
      success: true,
      query,
      count: photos.length,
      photos: photos.map(photo => ({
        id: photo.id,
        url: photo.url,
        thumbnail: photo.thumbnail,
        alt: photo.alt,
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
      })),
    });
  } catch (error: any) {
    console.error('[UNSPLASH-API] Error:', error);
    return json(
      {
        success: false,
        error: error.message || 'Failed to search Unsplash',
      },
      { status: 500 }
    );
  }
}
