/**
 * Cloudinary Storage Service - Fetch-based (Cloudflare Workers Compatible)
 * Handles image uploads to Cloudinary (25GB free tier)
 * Used for screenshots, mockups, diagrams, and other images
 */

// Cloudinary configuration interface
export interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
}

// Configure Cloudinary
function getCloudinaryConfig(env?: any): CloudinaryConfig {
  // Try to get from passed env first (Cloudflare Workers)
  if (env) {
    return {
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
    };
  }
  
  // Fallback to process.env (Node.js)
  return {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || '',
    api_key: process.env.CLOUDINARY_API_KEY || '',
    api_secret: process.env.CLOUDINARY_API_SECRET || '',
  };
}

/**
 * Generate Cloudinary signature for authenticated requests
 */
function generateSignature(params: Record<string, any>, apiSecret: string): string {
  // Sort parameters alphabetically
  const sortedParams = Object.keys(params)
    .filter(key => key !== 'file' && key !== 'api_key')
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');

  // Create SHA-1 hash using Web Crypto API (Cloudflare Workers compatible)
  const encoder = new TextEncoder();
  const data = encoder.encode(sortedParams + apiSecret);
  
  return crypto.subtle.digest('SHA-1', data).then(hashBuffer => {
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  });
}

/**
 * Upload image to Cloudinary using fetch API
 */
export async function uploadImageToCloudinary(
  fileBuffer: Buffer,
  fileName: string,
  userId: string,
  chatId: string,
  env?: any
): Promise<{
  url: string;
  publicId: string;
  secureUrl: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  thumbnailUrl: string;
}> {
  const config = getCloudinaryConfig(env);
  
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary configuration missing. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET');
  }

  // Generate unique public ID with organized structure
  const timestamp = Date.now();
  const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
  const publicId = `users/${userId}/chats/${chatId}/images/${timestamp}-${sanitizedFileName}`;

  console.log('[Cloudinary] Uploading with public_id:', publicId);

  // Prepare upload parameters
  const uploadParams: Record<string, any> = {
    timestamp: Math.floor(Date.now() / 1000),
    asset_folder: 'ElaricAI',
    public_id: publicId,
    use_filename: false,
    unique_filename: false,
    overwrite: false,
    invalidate: true,
    transformation: 'q_auto,f_auto',
    eager: 'w_300,h_300,c_limit',
  };

  // Generate signature
  const signature = await generateSignature(uploadParams, config.api_secret);

  // Create form data
  const formData = new FormData();
  formData.append('file', new Blob([fileBuffer]), fileName);
  formData.append('api_key', config.api_key);
  formData.append('timestamp', uploadParams.timestamp.toString());
  formData.append('signature', signature);
  formData.append('asset_folder', uploadParams.asset_folder);
  formData.append('public_id', uploadParams.public_id);
  formData.append('use_filename', uploadParams.use_filename.toString());
  formData.append('unique_filename', uploadParams.unique_filename.toString());
  formData.append('overwrite', uploadParams.overwrite.toString());
  formData.append('invalidate', uploadParams.invalidate.toString());
  formData.append('transformation', uploadParams.transformation);
  formData.append('eager', uploadParams.eager);

  // Upload to Cloudinary
  const uploadUrl = `https://api.cloudinary.com/v1_1/${config.cloud_name}/image/upload`;
  
  try {
    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Cloudinary] Upload failed:', errorText);
      throw new Error(`Cloudinary upload failed: ${response.status} ${errorText}`);
    }

    const result = await response.json();

    // Get thumbnail URL
    const thumbnailUrl = result.eager && result.eager.length > 0
      ? result.eager[0].secure_url
      : result.secure_url;

    console.log('[Cloudinary] Upload successful:', {
      requestedPublicId: publicId,
      actualPublicId: result.public_id,
      url: result.secure_url,
    });

    return {
      url: result.url,
      publicId: result.public_id,
      secureUrl: result.secure_url,
      format: result.format,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      thumbnailUrl,
    };
  } catch (error) {
    console.error('[Cloudinary] Upload error:', error);
    throw new Error(`Cloudinary upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Delete image from Cloudinary using fetch API
 */
export async function deleteImageFromCloudinary(publicId: string, env?: any): Promise<void> {
  const config = getCloudinaryConfig(env);
  
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary configuration missing');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    public_id: publicId,
    timestamp,
  };

  const signature = await generateSignature(params, config.api_secret);

  const formData = new FormData();
  formData.append('public_id', publicId);
  formData.append('api_key', config.api_key);
  formData.append('timestamp', timestamp.toString());
  formData.append('signature', signature);

  const deleteUrl = `https://api.cloudinary.com/v1_1/${config.cloud_name}/image/destroy`;

  try {
    const response = await fetch(deleteUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Delete failed: ${response.status} ${errorText}`);
    }

    console.log(`[Cloudinary] Deleted image: ${publicId}`);
  } catch (error) {
    console.error('[Cloudinary] Delete failed:', error);
    throw new Error(`Failed to delete image from Cloudinary: ${error}`);
  }
}

/**
 * Generate transformation URL for image
 */
export function getTransformedImageUrl(
  publicId: string,
  options: {
    width?: number;
    height?: number;
    crop?: 'fill' | 'fit' | 'limit' | 'scale';
    quality?: 'auto' | number;
    format?: 'auto' | 'jpg' | 'png' | 'webp';
  } = {}
): string {
  const config = getCloudinaryConfig();
  
  if (!config.cloud_name) {
    throw new Error('Cloudinary cloud_name not configured');
  }

  const transformations = [];
  
  if (options.width) transformations.push(`w_${options.width}`);
  if (options.height) transformations.push(`h_${options.height}`);
  if (options.crop) transformations.push(`c_${options.crop}`);
  if (options.quality) transformations.push(`q_${options.quality}`);
  if (options.format) transformations.push(`f_${options.format}`);

  const transformStr = transformations.length > 0 ? transformations.join(',') + '/' : '';

  return `https://res.cloudinary.com/${config.cloud_name}/image/upload/${transformStr}${publicId}`;
}

/**
 * Get image metadata from Cloudinary using fetch API
 */
export async function getImageMetadata(publicId: string): Promise<{
  width: number;
  height: number;
  format: string;
  bytes: number;
  url: string;
}> {
  const config = getCloudinaryConfig();
  
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary configuration missing');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = { timestamp };
  const signature = await generateSignature(params, config.api_secret);

  const url = `https://api.cloudinary.com/v1_1/${config.cloud_name}/resources/image/upload/${publicId}?api_key=${config.api_key}&timestamp=${timestamp}&signature=${signature}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to get metadata: ${response.status}`);
    }

    const result = await response.json();
    
    return {
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes,
      url: result.secure_url,
    };
  } catch (error) {
    console.error('[Cloudinary] Failed to get metadata:', error);
    throw new Error(`Failed to get image metadata: ${error}`);
  }
}

/**
 * Check if Cloudinary is configured
 */
export function isCloudinaryConfigured(env?: any): boolean {
  const config = getCloudinaryConfig(env);
  return !!(config.cloud_name && config.api_key && config.api_secret);
}

/**
 * List images in a folder using fetch API
 */
export async function listImagesInFolder(
  userId: string,
  chatId: string,
  maxResults: number = 100
): Promise<Array<{
  publicId: string;
  url: string;
  format: string;
  bytes: number;
  createdAt: string;
}>> {
  const config = getCloudinaryConfig();
  
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary configuration missing');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    timestamp,
    prefix: `users/${userId}/chats/${chatId}`,
    max_results: maxResults,
  };
  
  const signature = await generateSignature(params, config.api_secret);

  const url = `https://api.cloudinary.com/v1_1/${config.cloud_name}/resources/image?api_key=${config.api_key}&timestamp=${timestamp}&signature=${signature}&prefix=${params.prefix}&max_results=${maxResults}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to list images: ${response.status}`);
    }

    const result = await response.json();

    return result.resources.map((resource: any) => ({
      publicId: resource.public_id,
      url: resource.secure_url,
      format: resource.format,
      bytes: resource.bytes,
      createdAt: resource.created_at,
    }));
  } catch (error) {
    console.error('[Cloudinary] Failed to list images:', error);
    throw new Error(`Failed to list images: ${error}`);
  }
}

/**
 * Cleanup old images (for maintenance)
 */
export async function cleanupOldImages(daysOld: number = 30): Promise<number> {
  const config = getCloudinaryConfig();
  
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary configuration missing');
  }

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    timestamp,
    prefix: 'users/',
    max_results: 500,
  };
  
  const signature = await generateSignature(params, config.api_secret);

  const url = `https://api.cloudinary.com/v1_1/${config.cloud_name}/resources/image?api_key=${config.api_key}&timestamp=${timestamp}&signature=${signature}&prefix=${params.prefix}&max_results=500`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to list images: ${response.status}`);
    }

    const result = await response.json();
    let deletedCount = 0;

    for (const resource of result.resources) {
      const createdAt = new Date(resource.created_at);
      
      if (createdAt < cutoffDate) {
        await deleteImageFromCloudinary(resource.public_id);
        deletedCount++;
      }
    }

    console.log(`[Cloudinary] Cleaned up ${deletedCount} old images`);
    return deletedCount;
  } catch (error) {
    console.error('[Cloudinary] Cleanup failed:', error);
    throw new Error(`Failed to cleanup old images: ${error}`);
  }
}
