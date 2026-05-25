/**
 * API endpoint to save environment variables for ecommerce setup
 * POST /api/ecommerce/env
 * 
 * Saves env vars to .env.local in the WebContainer
 */

import { json, type ActionFunction } from '@remix-run/cloudflare';
import { generateEnvContent, areEnvVarsComplete } from '~/lib/ecommerce/workflow-manager';

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const { envVars } = await request.json() as { envVars: Record<string, string> };

    if (!envVars || typeof envVars !== 'object') {
      return json({ success: false, error: 'Invalid env vars' }, { status: 400 });
    }

    // Validate required vars
    if (!areEnvVarsComplete(envVars)) {
      return json(
        { success: false, error: 'Missing required environment variables' },
        { status: 400 }
      );
    }

    // Generate .env.local content
    const envContent = generateEnvContent(envVars);

    console.log('[ECOMMERCE-ENV] Saving env vars to .env.local');
    console.log('[ECOMMERCE-ENV] Vars:', Object.keys(envVars));

    // Return success - the client will handle writing to WebContainer
    return json({
      success: true,
      message: 'Environment variables validated',
      envContent,
      varsCount: Object.keys(envVars).length,
    });
  } catch (error) {
    console.error('[ECOMMERCE-ENV] Error:', error);
    return json(
      { success: false, error: 'Failed to process environment variables' },
      { status: 500 }
    );
  }
};
