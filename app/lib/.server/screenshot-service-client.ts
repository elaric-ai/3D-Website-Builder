/**
 * Screenshot Service Client
 * Communicates with the screenshot microservice for thumbnail generation
 */

export interface ScreenshotRequest {
  url: string;
  width?: number;
  height?: number;
  fullPage?: boolean;
  waitForSelector?: string;
  waitForTimeout?: number;
}

export interface MetadataRequest {
  url: string;
}

export interface PageMetadata {
  title: string;
  description?: string;
  loadTime: number;
  hasErrors: boolean;
}

/**
 * Capture a screenshot from the microservice
 */
export async function captureScreenshot(
  request: ScreenshotRequest,
  serviceUrl: string
): Promise<Buffer> {
  if (!serviceUrl) {
    throw new Error('SCREENSHOT_SERVICE_URL is not configured');
  }

  try {
    console.log('[ScreenshotClient] Capturing screenshot:', request.url);

    const response = await fetch(`${serviceUrl}/screenshot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: request.url,
        width: request.width || 1280,
        height: request.height || 720,
        fullPage: request.fullPage || false,
        waitForSelector: request.waitForSelector,
        waitForTimeout: request.waitForTimeout || 0,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Screenshot service error: ${error.message}`);
    }

    const buffer = await response.arrayBuffer();
    console.log('[ScreenshotClient] Screenshot captured successfully');

    return Buffer.from(buffer);
  } catch (error) {
    console.error('[ScreenshotClient] Error capturing screenshot:', error);
    throw error;
  }
}

/**
 * Extract metadata from a page
 */
export async function extractMetadata(
  request: MetadataRequest,
  serviceUrl: string
): Promise<PageMetadata> {
  if (!serviceUrl) {
    throw new Error('SCREENSHOT_SERVICE_URL is not configured');
  }

  try {
    console.log('[ScreenshotClient] Extracting metadata:', request.url);

    const response = await fetch(`${serviceUrl}/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: request.url,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Screenshot service error: ${error.message}`);
    }

    const metadata = await response.json();
    console.log('[ScreenshotClient] Metadata extracted successfully');

    return metadata;
  } catch (error) {
    console.error('[ScreenshotClient] Error extracting metadata:', error);
    throw error;
  }
}

/**
 * Check if screenshot service is available
 */
export async function isScreenshotServiceAvailable(serviceUrl: string): Promise<boolean> {
  if (!serviceUrl) {
    return false;
  }

  try {
    const response = await fetch(`${serviceUrl}/health`, {
      method: 'GET',
    });

    return response.ok;
  } catch (error) {
    console.warn('[ScreenshotClient] Screenshot service unavailable:', error);
    return false;
  }
}
