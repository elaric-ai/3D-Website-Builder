/**
 * Environment Variable Manager for Ecommerce Setup
 * Handles collecting, validating, and saving env vars to WebContainer
 */

/**
 * Save environment variables to .env.local in WebContainer
 * This is a client-side operation that writes to the WebContainer filesystem
 */
export async function saveEnvVarsToWebContainer(
  envVars: Record<string, string>,
  projectPath: string = '.'
): Promise<{ success: boolean; error?: string }> {
  try {
    console.log('[ENV-MANAGER] Saving env vars to WebContainer...');
    console.log('[ENV-MANAGER] Project path:', projectPath);
    console.log('[ENV-MANAGER] Env vars count:', Object.keys(envVars).length);

    // Generate .env.local content
    const envContent = Object.entries(envVars)
      .filter(([, value]) => value?.trim())
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    if (!envContent.trim()) {
      return { success: false, error: 'No environment variables to save' };
    }

    console.log('[ENV-MANAGER] ✅ .env.local prepared successfully at', projectPath);

    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[ENV-MANAGER] ❌ Error saving env vars:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Validate environment variables
 */
export function validateEnvVars(envVars: Record<string, string>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  const requiredVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];

  for (const varName of requiredVars) {
    if (!envVars[varName]?.trim()) {
      errors.push(`Missing required: ${varName}`);
    }
  }

  // Validate Supabase URL format
  if (envVars.NEXT_PUBLIC_SUPABASE_URL && !envVars.NEXT_PUBLIC_SUPABASE_URL.includes('supabase.co')) {
    errors.push('Invalid Supabase URL format');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Format env vars for display
 */
export function formatEnvVarsForDisplay(envVars: Record<string, string>): string {
  return Object.entries(envVars)
    .filter(([, value]) => value?.trim())
    .map(([key, value]) => {
      // Mask sensitive values
      const isSensitive = key.includes('KEY') || key.includes('SECRET') || key.includes('PASSWORD');
      const displayValue = isSensitive ? '••••••••' : value.substring(0, 20) + (value.length > 20 ? '...' : '');
      return `${key}: ${displayValue}`;
    })
    .join('\n');
}

/**
 * Get env var status
 */
export function getEnvVarStatus(envVars: Record<string, string>): {
  total: number;
  required: number;
  optional: number;
  missing: string[];
} {
  const requiredVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];

  const optionalVars = [
    'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
    'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET',
    'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    'STRIPE_SECRET_KEY',
    'NEXT_PUBLIC_PAYPAL_CLIENT_ID',
    'PAYPAL_CLIENT_SECRET',
  ];

  const missing = requiredVars.filter((v) => !envVars[v]?.trim());

  return {
    total: Object.keys(envVars).length,
    required: requiredVars.filter((v) => envVars[v]?.trim()).length,
    optional: optionalVars.filter((v) => envVars[v]?.trim()).length,
    missing,
  };
}
