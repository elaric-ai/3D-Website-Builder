/**
 * Image Proxy Utility
 * Converts external image URLs to use the proxy endpoint
 */

const EXTERNAL_IMAGE_DOMAINS = [
  'i.ibb.co',
  'res.cloudinary.com',
  'cdn.example.com',
  // Add more domains as needed
];

export function isExternalImage(url: string): boolean {
  try {
    const urlObj = new URL(url);
    return EXTERNAL_IMAGE_DOMAINS.some(domain => urlObj.hostname.includes(domain));
  } catch {
    return false;
  }
}

export function getProxiedImageUrl(url: string): string {
  if (!url) return '';
  
  // If it's already a proxy URL, return as-is
  if (url.includes('/api/proxy-image')) {
    return url;
  }
  
  // If it's an external image, proxy it
  if (isExternalImage(url)) {
    return `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }
  
  // Otherwise return original URL (local or data URL)
  return url;
}

/**
 * Replace all image URLs in HTML content with proxied versions
 */
export function replaceImageUrlsInHtml(html: string): string {
  return html.replace(
    /src=["']([^"']+)["']/g,
    (match, url) => {
      const proxiedUrl = getProxiedImageUrl(url);
      return `src="${proxiedUrl}"`;
    }
  );
}
