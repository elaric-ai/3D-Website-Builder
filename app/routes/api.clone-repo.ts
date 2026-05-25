/**
 * Clone Repository API
 * Allows AI to clone GitHub repos via tool calling
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

interface CloneRepoRequest {
  repoUrl: string;
  branch?: string;
}

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const { repoUrl, branch = 'main' } = (await request.json()) as CloneRepoRequest;

    if (!repoUrl) {
      return json({ error: 'Repository URL is required' }, { status: 400 });
    }

    // Validate it's a GitHub URL
    if (!repoUrl.includes('github.com')) {
      return json({ error: 'Only GitHub repositories are supported' }, { status: 400 });
    }

    // Return success - the actual cloning happens on the client side
    return json({
      success: true,
      message: `Repository clone initiated for ${repoUrl}`,
      repoUrl,
      branch,
    });
  } catch (error) {
    console.error('[CLONE-REPO-API] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to clone repository',
      },
      { status: 500 }
    );
  }
}
