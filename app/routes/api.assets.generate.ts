/**
 * Image Generation API
 * Uses Google Gemini 2.5 Flash Image via OpenRouter direct API
 * Automatically uploads generated images to Cloudinary
 */
import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  // Check subscription tier - only paid plans can generate images
  if (!user.subscription_tier || user.subscription_tier === 'cruise' || user.subscription_tier === 'free') {
    return json({ 
      error: 'Image generation is only available on paid plans (Accelerate or Take Off). Please upgrade to use this feature.',
      requiresUpgrade: true,
    }, { status: 403 });
  }

  try {
    const { prompt } = await request.json<{ prompt: string }>();
    if (!prompt || prompt.trim().length === 0) {
      return json({ error: 'Prompt is required' }, { status: 400 });
    }

    console.log('[ASSETS-GEN] Generating image for prompt:', prompt);

    // Use OpenRouter to access Gemini 2.5 Flash Image
    const env = context.cloudflare.env as any;
    const apiKey = env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return json({ error: 'OpenRouter API key not configured' }, { status: 500 });
    }

    // Direct OpenRouter API call (matches your Postman test)
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': request.headers.get('referer') || 'http://localhost',
        'X-Title': 'Vive Code Image Generator',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-image',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[ASSETS-GEN] OpenRouter error:', errorData);
      return json({ error: errorData.error?.message || 'Failed to generate image' }, { status: response.status });
    }

    const data = await response.json() as {
      choices: Array<{
        message: {
          images?: Array<{
            type: string;
            image_url: {
              url: string;
            };
          }>;
        };
      }>;
      usage?: {
        total_tokens: number;
        cost: number;
      };
    };

    console.log('[ASSETS-GEN] Response received:', {
      hasChoices: !!data.choices?.length,
      hasImages: !!data.choices?.[0]?.message?.images?.length,
      cost: data.usage?.cost,
    });

    // Extract images from OpenRouter response format
    if (!data.choices?.[0]?.message?.images?.length) {
      return json({
        error: 'No images generated. Try a more descriptive prompt.',
      }, { status: 400 });
    }

    const imageDataUrl = data.choices[0].message.images[0].image_url.url;
    const mediaType = imageDataUrl.match(/data:([^;]+);/)?.[1] || 'image/png';

    console.log('[ASSETS-GEN] Image generated, uploading to Cloudinary...');

    // Upload to Cloudinary
    const cloudinaryUrl = await uploadToCloudinary(imageDataUrl, prompt, user.id, env);

    console.log('[ASSETS-GEN] ✅ Uploaded to Cloudinary:', cloudinaryUrl);

    // Save to database with Cloudinary URL
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const db = createPlatformAdminClient(env);

    const assetName = prompt.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Generated image';

    const { data: asset, error: dbError } = await db
      .from('user_assets')
      .insert({
        user_id: user.id,
        name: assetName,
        url: cloudinaryUrl,
        thumbnail_url: cloudinaryUrl,
        mime_type: mediaType,
        source: 'generated',
        prompt,
      })
      .select()
      .single();

    if (dbError) {
      console.error('[ASSETS-GEN] Database error:', dbError);
      return json({ error: 'Failed to save asset' }, { status: 500 });
    }

    console.log('[ASSETS-GEN] ✅ Saved to database');

    // Deduct credits for image generation
    const cost = data.usage?.cost || 0;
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
          description: `Image generation: ${assetName}`,
          metadata: {
            feature: 'image-generation',
            model: 'google/gemini-2.5-flash-image',
            prompt: prompt.slice(0, 100),
            providerCostUSD: cost,
            creditCost: creditCost,
          },
        },
        env
      );

      if (!deductResult.success) {
        console.warn('[ASSETS-GEN] Credit deduction failed:', deductResult.error);
        // Don't fail the request - image was generated successfully
        // Just log the warning
      } else {
        console.log('[ASSETS-GEN] ✅ Credits deducted:', creditCost.toFixed(6), 'remaining:', deductResult.newBalance?.toFixed(2));
      }
    }

    return json({ 
      images: [{ data: cloudinaryUrl, mediaType }],
      asset,
      cost: data.usage?.cost,
      tokens: data.usage?.total_tokens,
    });
  } catch (error: any) {
    console.error('[ASSETS-GEN] Error:', error);
    return json({ error: error.message || 'Failed to generate image' }, { status: 500 });
  }
}

/**
 * Upload base64 image to Cloudinary
 */
async function uploadToCloudinary(
  dataUrl: string,
  prompt: string,
  userId: string,
  env: any
): Promise<string> {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary not configured');
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = `elaric-assets/${userId}/generated`;

  // Generate filename from prompt
  const filename = prompt
    .slice(0, 30)
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase() || 'generated-image';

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
  formData.append('file', dataUrl); // Cloudinary accepts data URLs directly!
  formData.append('api_key', apiKey);
  formData.append('timestamp', timestamp);
  formData.append('signature', signature);
  formData.append('folder', folder);
  formData.append('public_id', filename);

  const response = await fetch(uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    console.error('[CLOUDINARY] Upload failed:', error);
    throw new Error('Failed to upload to Cloudinary');
  }

  const result = await response.json() as any;
  return result.secure_url;
}
