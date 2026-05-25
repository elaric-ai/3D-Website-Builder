/**
 * Project Type Detector
 * Determines if a project is a cloned ecommerce app or AI-generated from scratch
 * 
 * Detection methods (in order):
 * 1. Check project_type column (explicit setting)
 * 2. Analyze canvas_state files for ecommerce signatures
 * 3. Check name/description for keywords
 */

export interface ProjectTypeInfo {
  type: 'ecommerce' | 'custom' | 'unknown';
  isCloned: boolean;
  source?: string; // e.g., 'github', 'ai-generated'
  templateName?: string; // e.g., 'shopify-clone', 'woocommerce-clone'
  detectionMethod?: string; // How it was detected
}

/**
 * Ecommerce file signatures - files that indicate a cloned ecommerce project
 */
const ECOMMERCE_FILE_SIGNATURES = [
  // Next.js ecommerce patterns
  'app/(storefront)',
  'app/admin',
  'app/api/products',
  'app/api/checkout',
  'app/api/orders',
  'app/api/categories',
  'app/api/cart',
  'app/api/wishlist',
  'app/(storefront)/product',
  'app/(storefront)/cart',
  'app/(storefront)/checkout',
  'app/(storefront)/category',
  'components/storefront',
  'components/admin',
  'store/use-cart',
  'store/use-wishlist',
  'lib/payments',
  'lib/stripe',
  'supabase/seed.sql',
  'supabase/setup.sql',
  
  // Shopify/WooCommerce patterns
  'app/admin/products',
  'app/admin/orders',
  'app/admin/customers',
  'app/admin/dashboard',
  'app/admin/inventory',
  'app/admin/categories',
  'app/admin/banners',
  'app/admin/reviews',
  
  // Payment integration
  'lib/payments/stripe',
  'app/api/webhooks/stripe',
  'app/api/checkout/stripe',
  
  // Database patterns
  'supabase/contact_messages.sql',
  'supabase/site_settings.sql',
];

/**
 * Detect project type from project data
 */
export function detectProjectType(projectData: {
  project_type?: string | null;
  name?: string;
  description?: string;
  canvas_state?: any;
}): ProjectTypeInfo {
  // Method 1: Check project_type column (explicit setting)
  if (projectData.project_type === 'ecommerce') {
    return {
      type: 'ecommerce',
      isCloned: true,
      source: 'github',
      templateName: extractTemplateNameFromDescription(projectData.description),
      detectionMethod: 'project_type column'
    };
  }

  if (projectData.project_type === 'custom') {
    return {
      type: 'custom',
      isCloned: false,
      source: 'ai-generated',
      detectionMethod: 'project_type column'
    };
  }

  // Method 2: Analyze canvas_state files for ecommerce signatures
  if (projectData.canvas_state && projectData.canvas_state.files) {
    const fileSignatureResult = detectFromCanvasState(projectData.canvas_state.files);
    if (fileSignatureResult) {
      return fileSignatureResult;
    }
  }

  // Method 3: Check name/description for keywords
  const name = (projectData.name || '').toLowerCase();
  const description = (projectData.description || '').toLowerCase();
  const combined = `${name} ${description}`;

  const ecommerceKeywords = [
    'ecommerce', 'e-commerce', 'shopify', 'woocommerce', 'store', 'shop',
    'product', 'cart', 'checkout', 'payment', 'inventory', 'catalog',
    'storefront', 'admin panel', 'order management'
  ];

  const isEcommerce = ecommerceKeywords.some(keyword => combined.includes(keyword));

  if (isEcommerce) {
    return {
      type: 'ecommerce',
      isCloned: true,
      source: 'github',
      templateName: extractTemplateNameFromDescription(projectData.description),
      detectionMethod: 'name/description keywords'
    };
  }

  // Default to custom/AI-generated
  return {
    type: 'custom',
    isCloned: false,
    source: 'ai-generated',
    detectionMethod: 'default fallback'
  };
}

/**
 * Detect ecommerce project from canvas_state files
 */
function detectFromCanvasState(files: Record<string, any>): ProjectTypeInfo | null {
  if (!files || typeof files !== 'object') {
    return null;
  }

  const fileNames = Object.keys(files);
  
  // Count how many ecommerce signatures are present
  let matchCount = 0;
  let matchedSignatures: string[] = [];
  
  for (const signature of ECOMMERCE_FILE_SIGNATURES) {
    const hasSignature = fileNames.some(fileName => 
      fileName.includes(signature) || fileName.toLowerCase().includes(signature.toLowerCase())
    );
    
    if (hasSignature) {
      matchCount++;
      matchedSignatures.push(signature);
    }
  }
  
  // If we find 5+ ecommerce signatures, it's likely a cloned ecommerce project
  if (matchCount >= 5) {
    return {
      type: 'ecommerce',
      isCloned: true,
      source: 'github',
      detectionMethod: `canvas_state analysis (${matchCount} signatures matched)`
    };
  }
  
  return null;
}

/**
 * Extract template name from description
 */
function extractTemplateNameFromDescription(description?: string): string | undefined {
  if (!description) return undefined;

  const lower = description.toLowerCase();
  
  if (lower.includes('shopify')) return 'shopify-clone';
  if (lower.includes('woocommerce')) return 'woocommerce-clone';
  if (lower.includes('amazon')) return 'amazon-clone';
  if (lower.includes('ebay')) return 'ebay-clone';
  if (lower.includes('etsy')) return 'etsy-clone';
  
  return undefined;
}

/**
 * Get thumbnail URL for cloned ecommerce projects
 * Returns a pre-made thumbnail or generic ecommerce image
 */
export function getEcommerceThumbnailUrl(templateName?: string): string {
  // Map of template names to thumbnail URLs (using valid Unsplash images)
  const thumbnailMap: Record<string, string> = {
    'shopify-clone': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1280&h=720&fit=crop&q=80',
    'woocommerce-clone': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1280&h=720&fit=crop&q=80',
    'amazon-clone': 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1280&h=720&fit=crop&q=80',
    'ebay-clone': 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1280&h=720&fit=crop&q=80',
    'etsy-clone': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1280&h=720&fit=crop&q=80',
  };

  // Return specific template thumbnail or generic ecommerce thumbnail
  if (templateName && thumbnailMap[templateName]) {
    return thumbnailMap[templateName];
  }

  // Generic ecommerce store thumbnail - shopping bags/retail theme
  return 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1280&h=720&fit=crop&q=80';
}

/**
 * Check if project should use screenshot capture or pre-made thumbnail
 */
export function shouldUseScreenshotCapture(projectTypeInfo: ProjectTypeInfo): boolean {
  // Use screenshot capture for AI-generated projects
  // Skip screenshot capture for cloned ecommerce projects
  return !projectTypeInfo.isCloned;
}
