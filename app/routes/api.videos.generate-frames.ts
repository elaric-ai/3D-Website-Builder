/**
 * Keyframe Video Generation API
 * Uses Google Veo 3.1 Lite via OpenRouter with start + end frames
 * Generates transition video between two keyframes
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
    const formData = await request.formData();
    const prompt = formData.get('prompt') as string;
    const startFrame = formData.get('startFrame') as File;
    const endFrame = formData.get('endFrame') as File;
    const duration = parseInt(formData.get('duration') as string) || 4;
    const resolution = (formData.get('resolution') as string) || '1280x720';
    const muteAudio = formData.get('muteAudio') === 'true';

    if (!prompt || prompt.trim().length === 0) {
      return json({ error: 'Prompt is required' }, { status: 400 });
    }

    if (!startFrame || !endFrame) {
      return json({ error: 'Both start and end frames are required' }, { status: 400 });
    }

    // Validate duration (2-8 seconds for Veo 3.1 Lite)
    if (duration < 2 || duration > 8) {
      return json({ error: 'Duration must be between 2 and 8 seconds' }, { status: 400 });
    }

    console.log('[VIDEO-FRAMES] Generating video from keyframes:', prompt, `${duration}s`, resolution, muteAudio ? '(muted)' : '(with audio)');

    const env = context.cloudflare.env as any;
    const apiKey = env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return json({ error: 'OpenRouter API key not configured' }, { status: 500 });
    }

    // Convert images to base64
    const startFrameBuffer = await startFrame.arrayBuffer();
    const startFrameBase64 = Buffer.from(startFrameBuffer).toString('base64');
    const startFrameDataUrl = `data:${startFrame.type};base64,${startFrameBase64}`;

    const endFrameBuffer = await endFrame.arrayBuffer();
    const endFrameBase64 = Buffer.from(endFrameBuffer).toString('base64');
    const endFrameDataUrl = `data:${endFrame.type};base64,${endFrameBase64}`;

    console.log('[VIDEO-FRAMES] Images converted to base64');

    // Step 1: Submit video generation request with base64 images
    const requestBody: any = {
      model: 'google/veo-3.1-lite',
      prompt,
      duration,
      size: resolution,
      start_image: startFrameDataUrl,
      end_image: endFrameDataUrl,
      generate_audio: !muteAudio, // false = no audio (cheaper), true = with audio
    };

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
      console.error('[VIDEO-FRAMES] OpenRouter error:', errorData);
      return json({ error: errorData.error?.message || 'Failed to start video generation' }, { status: response.status });
    }

    const result = await response.json() as {
      id: string;
      polling_url: string;
    };

    const pollingUrl = result.polling_url;
    console.log('[VIDEO-FRAMES] Job submitted:', result.id);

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
        console.error('[VIDEO-FRAMES] Polling error:', pollResponse.status);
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

      console.log('[VIDEO-FRAMES] Status:', statusData.status, `(attempt ${attempts}/${MAX_ATTEMPTS})`);

      if (statusData.status === 'completed') {
        const videoUrl = statusData.unsigned_urls?.[0];
        
        if (!videoUrl) {
          console.error('[VIDEO-FRAMES] No video URL in response. Full response:', JSON.stringify(statusData));
          return json({ error: 'No video URL in response' }, { status: 500 });
        }

        console.log('[VIDEO-FRAMES] Video URL received:', videoUrl);
        console.log('[VIDEO-FRAMES] Video generated, uploading to Cloudinary...');

        // Upload to Cloudinary
        const cloudinaryUrl = await uploadVideoToCloudinary(videoUrl, prompt, user.id, env, apiKey);

        console.log('[VIDEO-FRAMES] ✅ Uploaded to Cloudinary:', cloudinaryUrl);

        // Save to database
        const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
        const db = createPlatformAdminClient(env);

        const assetName = prompt.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Keyframe video';

        // Parse resolution for width/height
        const [width, height] = resolution.split('x').map(Number);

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
            width,
            height,
          })
          .select()
          .single();

        if (dbError) {
          console.error('[VIDEO-FRAMES] Database error:', dbError);
          return json({ error: 'Failed to save video' }, { status: 500 });
        }

        console.log('[VIDEO-FRAMES] ✅ Saved to database');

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
              description: `Keyframe video generation: ${assetName}`,
              metadata: {
                feature: 'keyframe-video-generation',
                model: 'google/veo-3.1-lite',
                prompt: prompt.slice(0, 100),
                duration,
                resolution,
                providerCostUSD: cost,
                creditCost: creditCost,
              },
            },
            env
          );

          if (!deductResult.success) {
            console.warn('[VIDEO-FRAMES] Credit deduction failed:', deductResult.error);
            // Don't fail the request - video was generated successfully
            // Just log the warning
          } else {
            console.log('[VIDEO-FRAMES] ✅ Credits deducted:', creditCost.toFixed(6), 'remaining:', deductResult.newBalance?.toFixed(2));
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
        console.error('[VIDEO-FRAMES] Generation failed:', statusData.error);
        return json({ error: statusData.error || 'Video generation failed' }, { status: 500 });
      }

      // Status is still 'processing' or 'pending', continue polling
    }

    // Timeout after max attempts
    return json({ error: 'Video generation timeout. Please try again.' }, { status: 408 });

  } catch (error: any) {
    console.error('[VIDEO-FRAMES] Error:', error);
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
  console.log('[VIDEO-FRAMES] Downloading video from:', videoUrl);
  const videoResponse = await fetch(videoUrl, {
    headers: {
      'Authorization': `Bearer ${openRouterApiKey}`,
    },
  });
  
  if (!videoResponse.ok) {
    const errorText = await videoResponse.text();
    console.error('[VIDEO-FRAMES] Failed to download video. Status:', videoResponse.status);
    console.error('[VIDEO-FRAMES] Error response:', errorText);
    console.error('[VIDEO-FRAMES] Response headers:', JSON.stringify([...videoResponse.headers.entries()]));
    throw new Error(`Failed to download video from OpenRouter: ${videoResponse.status} ${errorText}`);
  }

  console.log('[VIDEO-FRAMES] Video downloaded successfully, size:', videoResponse.headers.get('content-length'));
  const videoBlob = await videoResponse.blob();
  console.log('[VIDEO-FRAMES] Video blob created, size:', videoBlob.size);
  
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = `elaric-assets/${userId}/generated`;

  // Generate filename from prompt
  const filename = prompt
    .slice(0, 30)
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase() || 'keyframe-video';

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
