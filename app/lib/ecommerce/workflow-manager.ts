/**
 * Ecommerce Multi-Phase Workflow Manager
 * Orchestrates the complete ecommerce setup flow:
 * 1. Intent Detection → Clone Template
 * 2. Environment Configuration → Collect Env Vars
 * 3. Build & Run → npm install, npm run dev
 * 4. Customization → AI customizes seed data & design
 * 5. Iteration → Loop until user satisfied
 */

import { ecommercePhase, ecommerceEnvVars, currentProjectId } from '~/lib/persistence/useChatHistory';

export type EcommercePhase = 'idle' | 'cloned' | 'env-pending' | 'building' | 'ready' | 'customizing';

/**
 * Detect if user message indicates ecommerce intent
 * More strict detection to avoid false positives
 */
export function detectEcommerceIntent(message: string): boolean {
  const lowerMessage = message.toLowerCase();
  
  // Strong ecommerce indicators - must have at least one
  const strongIndicators = [
    'ecommerce',
    'e-commerce',
    'online store',
    'shopping site',
    'marketplace',
    'shopping cart',
    'product catalog',
    'storefront',
  ];
  
  // If strong indicator found, it's definitely ecommerce
  if (strongIndicators.some((keyword) => lowerMessage.includes(keyword))) {
    return true;
  }
  
  // Weak indicators - need multiple or combined with action words
  const weakIndicators = [
    'store',
    'shop',
    'products',
    'inventory',
    'retail',
  ];
  
  // Action words that indicate building/creating
  const actionWords = [
    'build',
    'create',
    'make',
    'develop',
    'setup',
    'set up',
  ];
  
  // Niche words (only trigger if combined with action + weak indicator)
  const nicheWords = [
    'clothing',
    'fashion',
    'apparel',
    'furniture',
    'grocery',
    'food',
    'electronics',
    'beauty',
    'jewelry',
  ];
  
  const hasAction = actionWords.some((word) => lowerMessage.includes(word));
  const hasWeakIndicator = weakIndicators.some((word) => lowerMessage.includes(word));
  const hasNiche = nicheWords.some((word) => lowerMessage.includes(word));
  
  // Only trigger if: (action + weak indicator) OR (action + niche + store/shop)
  if (hasAction && hasWeakIndicator) {
    return true;
  }
  
  if (hasAction && hasNiche && (lowerMessage.includes('store') || lowerMessage.includes('shop'))) {
    return true;
  }
  
  return false;
}

/**
 * Extract niche from user message
 * Examples: "clothing store" → "clothing", "furniture marketplace" → "furniture"
 */
export function extractNiche(message: string): string | null {
  const niches: Record<string, string[]> = {
    clothing: ['clothing', 'fashion', 'apparel', 'clothes', 'wear'],
    furniture: ['furniture', 'home', 'decor', 'interior'],
    grocery: ['grocery', 'food', 'supermarket', 'produce', 'market'],
    electronics: ['electronics', 'gadgets', 'phones', 'laptops', 'tech'],
    beauty: ['beauty', 'cosmetics', 'skincare', 'makeup'],
    books: ['books', 'bookstore', 'library', 'reading'],
    sports: ['sports', 'athletic', 'fitness', 'gym'],
    jewelry: ['jewelry', 'jewels', 'accessories', 'watches'],
  };

  const lowerMessage = message.toLowerCase();

  for (const [niche, keywords] of Object.entries(niches)) {
    if (keywords.some((keyword) => lowerMessage.includes(keyword))) {
      return niche;
    }
  }

  return null;
}

/**
 * Generate git clone command for ecommerce template
 */
export function generateCloneCommand(): string {
  return 'git clone https://github.com/Sumansah07/oijheohrfoege.git ecommerce-app';
}

/**
 * Update phase in workflow
 */
export function updatePhase(phase: EcommercePhase) {
  console.log(`[ECOMMERCE-WORKFLOW] Phase: ${phase}`);
  ecommercePhase.set(phase);
}

/**
 * Save environment variables
 */
export function saveEnvVars(vars: Record<string, string>) {
  console.log('[ECOMMERCE-WORKFLOW] Saving env vars:', Object.keys(vars));
  ecommerceEnvVars.set(vars);
}

/**
 * Get saved environment variables
 */
export function getEnvVars(): Record<string, string> {
  return ecommerceEnvVars.get();
}

/**
 * Generate seed data customization prompt for AI
 */
export function generateSeedCustomizationPrompt(niche: string): string {
  const seedCustomizations: Record<string, string> = {
    clothing: `
Customize the ecommerce seed data for a clothing store:
1. Update categories to: Men, Women, Accessories, Seasonal
2. Update products to include clothing items like:
   - Blazers, Shirts, Pants, Dresses, Sweaters, Jackets
   - Shoes, Bags, Belts, Scarves
3. Use fashion-appropriate product descriptions
4. Set prices in the $50-$300 range
5. Use fashion-related Unsplash images
6. Update colors to: Navy, Beige, Black, White, Burgundy
    `,
    furniture: `
Customize the ecommerce seed data for a furniture store:
1. Update categories to: Living Room, Bedroom, Kitchen, Outdoor, Office
2. Update products to include furniture items like:
   - Sofas, Beds, Dining Tables, Chairs, Cabinets, Desks
   - Shelves, Nightstands, Dressers
3. Use furniture-appropriate product descriptions
4. Set prices in the $200-$2000 range
5. Use furniture-related Unsplash images
6. Update colors to: Wood tones, Gray, Brown, Cream
    `,
    grocery: `
Customize the ecommerce seed data for a grocery store:
1. Update categories to: Produce, Dairy, Meat, Pantry, Beverages, Frozen
2. Update products to include grocery items like:
   - Fruits, Vegetables, Dairy products, Meats, Grains, Drinks
3. Use grocery-appropriate product descriptions
4. Set prices in the $2-$50 range
5. Use grocery-related Unsplash images
6. Update colors to: Green, Red, Orange, White
    `,
    electronics: `
Customize the ecommerce seed data for an electronics store:
1. Update categories to: Phones, Laptops, Accessories, Audio, Wearables
2. Update products to include electronics like:
   - Smartphones, Laptops, Tablets, Headphones, Chargers, Cases
3. Use electronics-appropriate product descriptions
4. Set prices in the $50-$2000 range
5. Use electronics-related Unsplash images
6. Update colors to: Black, Silver, Blue, Gray
    `,
  };

  return (
    seedCustomizations[niche] ||
    `
Customize the ecommerce seed data for a ${niche} store:
1. Update categories appropriate for ${niche}
2. Update products to include items relevant to ${niche}
3. Use appropriate product descriptions
4. Set prices in a reasonable range for ${niche}
5. Use relevant Unsplash images
6. Update colors to match the ${niche} aesthetic
    `
  );
}

/**
 * Generate design customization prompt for AI
 */
export function generateDesignCustomizationPrompt(niche: string): string {
  return `
Update the ecommerce app design for a ${niche} store:
1. Update color scheme to match ${niche} aesthetic
2. Update typography and spacing if needed
3. Update hero section imagery and copy
4. Update navigation and menu items
5. Ensure the design is modern and professional
6. Make sure all components are responsive
  `;
}

/**
 * Generate build commands for the workflow
 */
export function generateBuildCommands(): string[] {
  return [
    'cd ecommerce-app',
    'npm install',
    'npm run dev',
  ];
}

/**
 * Check if env vars are complete
 */
export function areEnvVarsComplete(vars: Record<string, string>): boolean {
  const requiredVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];

  return requiredVars.every((key) => vars[key]?.trim());
}

/**
 * Generate .env.local content from vars
 */
export function generateEnvContent(vars: Record<string, string>): string {
  const lines = Object.entries(vars)
    .filter(([, value]) => value?.trim())
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  return lines + '\n';
}
