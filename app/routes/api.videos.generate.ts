/**
 * Video Generation API
 * Uses Google Veo 3.1 Lite via OpenRouter with async job + polling
 * Automatically uploads generated videos to Cloudinary
 */
import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  // Check subscription tier - only paid plans can generate videos
  if (!user.subscription_tier || user.subscription_tier === 'cruise' || user.subscription_tier === 'free') {
    return json({ 
      error: 'Video generation is only available on paid plans (Accelerate or Take Off). Please upgrade to use this feature.',
      requiresUpgrade: true,
    }, { status: 403 });
  }

  try {
    const { prompt, muteAudio, imageUrl, duration } = await request.json<{ prompt: string; muteAudio?: boolean; imageUrl?: string; duration?: number }>();
    if (!prompt || prompt.trim().length === 0) {
      return json({ error: 'Prompt is required' }, { status: 400 });
    }

    // Sanitize prompt — remove trademarked/IP-protected terms that Veo blocks
    const sanitizedPrompt = sanitizeVideoPrompt(prompt);

    console.log('[VIDEO-GEN] Generating video for prompt:', sanitizedPrompt, muteAudio ? '(muted)' : '(with audio)', imageUrl ? '(image-to-video)' : '');
    if (sanitizedPrompt !== prompt) {
      console.log('[VIDEO-GEN] Prompt sanitized (original):', prompt);
    }

    const env = context.cloudflare.env as any;
    const apiKey = env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return json({ error: 'OpenRouter API key not configured' }, { status: 500 });
    }

    // Step 1: Submit video generation request
    const requestBody: any = {
      model: 'google/veo-3.1-lite',
      prompt: sanitizedPrompt,
      duration: duration || 4,
      size: '1280x720',
      generate_audio: !muteAudio,
    };

    // If an image URL is provided, use it as the first frame (image-to-video)
    if (imageUrl) {
      requestBody.frame_images = [
        {
          type: 'image_url',
          image_url: { url: imageUrl },
          frame_type: 'first_frame',
        },
      ];
      console.log('[VIDEO-GEN] Using image-to-video with first frame:', imageUrl);
    }

    const response = await fetch('https://openrouter.ai/api/v1/videos', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[VIDEO-GEN] OpenRouter error:', errorData);
      return json({ error: errorData.error?.message || 'Failed to start video generation' }, { status: response.status });
    }

    const result = await response.json() as {
      id: string;
      polling_url: string;
    };

    const pollingUrl = result.polling_url;
    console.log('[VIDEO-GEN] Job submitted:', result.id);

    // Step 2: Poll for completion (max 60 attempts = 5 minutes)
    let attempts = 0;
    const MAX_ATTEMPTS = 60;

    while (attempts < MAX_ATTEMPTS) {
      attempts++;
      
      await new Promise((resolve) => setTimeout(resolve, 5000)); // Wait 5 seconds

      const pollResponse = await fetch(pollingUrl, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
      });

      if (!pollResponse.ok) {
        console.error('[VIDEO-GEN] Polling error:', pollResponse.status);
        continue;
      }

      const statusData = await pollResponse.json() as {
        status: string;
        unsigned_urls?: string[];
        error?: string;
        usage?: {
          cost: number;
          total_tokens?: number;
        };
      };

      console.log('[VIDEO-GEN] Status:', statusData.status, `(attempt ${attempts}/${MAX_ATTEMPTS})`);

      if (statusData.status === 'completed') {
        const videoUrl = statusData.unsigned_urls?.[0];
        
        if (!videoUrl) {
          console.error('[VIDEO-GEN] No video URL in response. Full response:', JSON.stringify(statusData));
          return json({ error: 'No video URL in response' }, { status: 500 });
        }

        console.log('[VIDEO-GEN] Video URL received:', videoUrl);
        console.log('[VIDEO-GEN] Video generated, uploading to Cloudinary...');

        // Upload to Cloudinary
        const cloudinaryUrl = await uploadVideoToCloudinary(videoUrl, prompt, user.id, env, apiKey);

        console.log('[VIDEO-GEN] ✅ Uploaded to Cloudinary:', cloudinaryUrl);

        // Save to database
        const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
        const db = createPlatformAdminClient(env);

        const assetName = prompt.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Generated video';

        const { data: asset, error: dbError } = await db
          .from('user_assets')
          .insert({
            user_id: user.id,
            name: assetName,
            url: cloudinaryUrl,
            thumbnail_url: cloudinaryUrl,
            mime_type: 'video/mp4',
            source: 'generated',
            prompt,
            width: 1280,
            height: 720,
          })
          .select()
          .single();

        if (dbError) {
          console.error('[VIDEO-GEN] Database error:', dbError);
          return json({ error: 'Failed to save video' }, { status: 500 });
        }

        console.log('[VIDEO-GEN] ✅ Saved to database');

        // Deduct credits for video generation
        const cost = statusData.usage?.cost || 0;
        if (cost > 0) {
          const { deductCredits } = await import('~/lib/.server/credits/balance');
          const { calculateCreditsFromCost } = await import('~/lib/.server/credits/calculator');
          
          // Convert provider cost to credit cost (with profit margin)
          const creditCost = calculateCreditsFromCost(cost, env);
          
          const deductResult = await deductCredits(
            {
              userId: user.id,
              amount: creditCost,
              type: 'deduction',
              description: `Video generation: ${assetName}`,
              metadata: {
                feature: 'video-generation',
                model: 'google/veo-3.1-lite',
                prompt: prompt.slice(0, 100),
                duration: duration || 4,
                providerCostUSD: cost,
                creditCost: creditCost,
              },
            },
            env
          );

          if (!deductResult.success) {
            console.warn('[VIDEO-GEN] Credit deduction failed:', deductResult.error);
            // Don't fail the request - video was generated successfully
            // Just log the warning
          } else {
            console.log('[VIDEO-GEN] ✅ Credits deducted:', creditCost.toFixed(6), 'remaining:', deductResult.newBalance?.toFixed(2));
          }
        }

        return json({
          video: { url: cloudinaryUrl },
          asset,
          cost: statusData.usage?.cost,
          tokens: statusData.usage?.total_tokens,
        });
      }

      if (statusData.status === 'failed') {
        console.error('[VIDEO-GEN] Generation failed:', statusData.error);
        return json({ error: statusData.error || 'Video generation failed' }, { status: 500 });
      }

      // Status is still 'processing' or 'pending', continue polling
    }

    // Timeout after max attempts
    return json({ error: 'Video generation timeout. Please try again.' }, { status: 408 });

  } catch (error: any) {
    console.error('[VIDEO-GEN] Error:', error);
    return json({ error: error.message || 'Failed to generate video' }, { status: 500 });
  }
}

/**
 * Upload video to Cloudinary
 */
async function uploadVideoToCloudinary(
  videoUrl: string,
  prompt: string,
  userId: string,
  env: any,
  openRouterApiKey: string
): Promise<string> {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary not configured');
  }

  // Download video from OpenRouter (may require auth headers)
  console.log('[VIDEO-GEN] Downloading video from:', videoUrl);
  const videoResponse = await fetch(videoUrl, {
    headers: {
      'Authorization': `Bearer ${openRouterApiKey}`,
    },
  });
  
  if (!videoResponse.ok) {
    const errorText = await videoResponse.text();
    console.error('[VIDEO-GEN] Failed to download video. Status:', videoResponse.status);
    console.error('[VIDEO-GEN] Error response:', errorText);
    throw new Error(`Failed to download video from OpenRouter: ${videoResponse.status} ${errorText}`);
  }

  console.log('[VIDEO-GEN] Video downloaded successfully');
  const videoBlob = await videoResponse.blob();
  
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = `elaric-assets/${userId}/generated`;

  // Generate filename from prompt
  const filename = prompt
    .slice(0, 30)
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase() || 'generated-video';

  // Build signature string
  const paramsToSign = `folder=${folder}&public_id=${filename}&timestamp=${timestamp}`;

  // Generate SHA-1 signature
  const encoder = new TextEncoder();
  const data = encoder.encode(paramsToSign + apiSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  // Upload to Cloudinary
  const formData = new FormData();
  formData.append('file', videoBlob);
  formData.append('api_key', apiKey);
  formData.append('timestamp', timestamp);
  formData.append('signature', signature);
  formData.append('folder', folder);
  formData.append('public_id', filename);
  formData.append('resource_type', 'video');

  const response = await fetch(uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    console.error('[CLOUDINARY] Upload failed:', error);
    throw new Error('Failed to upload video to Cloudinary');
  }

  const result = await response.json() as any;
  return result.secure_url;
}

/**
 * Sanitize a video prompt by replacing trademarked/IP-protected terms
 * that Google Veo blocks due to third-party content provider restrictions.
 * Replacements preserve the intent while using generic descriptors.
 */
function sanitizeVideoPrompt(prompt: string): string {
  // Map of protected terms → generic replacements (case-insensitive)
  const replacements: Array<[RegExp, string]> = [
    // Studio / franchise brands
    [/\bpixar\b/gi, '3D animated'],
    [/\bdisney\b/gi, 'animated'],
    [/\bdreamworks\b/gi, '3D animated'],
    [/\bmarvel\b/gi, 'superhero'],
    [/\bdc comics?\b/gi, 'superhero'],
    [/\bstar wars?\b/gi, 'sci-fi space'],
    [/\bhogwarts\b/gi, 'magical school'],
    [/\bharry potter\b/gi, 'young wizard'],
    [/\blord of the rings?\b/gi, 'epic fantasy'],
    [/\bthe hobbit\b/gi, 'fantasy adventure'],

    // Specific character names (common ones that get flagged)
    [/\bmickey mouse\b/gi, 'cartoon mouse character'],
    [/\bminnie mouse\b/gi, 'cartoon mouse character'],
    [/\bdonald duck\b/gi, 'cartoon duck character'],
    [/\bgoofy\b/gi, 'cartoon dog character'],
    [/\bbuzz lightyear\b/gi, 'space ranger toy character'],
    [/\bwoody\b/gi, 'cowboy toy character'],
    [/\bnemo\b/gi, 'small clownfish'],
    [/\bdory\b/gi, 'blue tang fish'],
    [/\bwall-?e\b/gi, 'small robot character'],
    [/\beve\b/gi, 'sleek robot character'],
    [/\bmike wazowski\b/gi, 'one-eyed green monster'],
    [/\bsully\b/gi, 'large furry blue monster'],
    [/\bshrek\b/gi, 'large green ogre'],
    [/\bdonkey\b/gi, 'talking donkey'],
    [/\bspider-?man\b/gi, 'web-slinging superhero'],
    [/\bbatman\b/gi, 'dark knight superhero'],
    [/\bsuperman\b/gi, 'caped superhero'],
    [/\bwonder woman\b/gi, 'warrior princess superhero'],
    [/\biron man\b/gi, 'armored superhero'],
    [/\bthor\b/gi, 'hammer-wielding superhero'],
    [/\bhulk\b/gi, 'giant green superhero'],
    [/\bpikachu\b/gi, 'small yellow creature'],
    [/\bpokemon\b/gi, 'creature'],
    [/\bsonic\b/gi, 'fast blue hedgehog character'],
    [/\bmario\b/gi, 'plumber character'],
    [/\blink\b/gi, 'elf adventurer character'],
    [/\bzelda\b/gi, 'fantasy princess character'],
    [/\bminecraft\b/gi, 'blocky voxel'],
    [/\bfortnite\b/gi, 'battle royale game'],
  ];

  let sanitized = prompt;
  for (const [pattern, replacement] of replacements) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized;
}
