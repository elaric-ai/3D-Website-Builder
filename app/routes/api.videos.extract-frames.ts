/**
 * Extract frames from video and save to assets + project files
 * POST /api/videos/extract-frames
 */
import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { videoUrl, frameCount = 10, projectId } = await request.json();

    if (!videoUrl) {
      return json({ success: false, error: 'Video URL is required' }, { status: 400 });
    }

    console.log('[EXTRACT-FRAMES] Extracting', frameCount, 'frames from:', videoUrl);

    // Get current user
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'User not authenticated' }, { status: 401 });
    }

    // Parse Cloudinary URL
    const urlParts = videoUrl.split('/upload/');
    if (urlParts.length !== 2) {
      return json({ success: false, error: 'Invalid Cloudinary URL format' }, { status: 400 });
    }

    const baseUrl = urlParts[0];
    const videoPath = urlParts[1];

    // Fetch actual video duration from Cloudinary using the video info API
    // This replaces the hardcoded 4-second assumption
    let duration = 4; // fallback
    try {
      // Cloudinary video info: replace /upload/ with /upload/fl_getinfo/ to get metadata
      const infoUrl = `${baseUrl}/upload/fl_getinfo/${videoPath}`;
      const infoRes = await fetch(infoUrl);
      if (infoRes.ok) {
        const infoData = await infoRes.json() as any;
        const d = infoData?.video?.duration || infoData?.duration;
        if (d && typeof d === 'number' && d > 0) {
          duration = d;
          console.log('[EXTRACT-FRAMES] Video duration from Cloudinary:', duration, 's');
        }
      }
    } catch (e) {
      console.warn('[EXTRACT-FRAMES] Could not fetch video duration, using fallback:', duration, 's');
    }

    // Distribute frames evenly across the full video duration
    const interval = duration / (frameCount - 1 || 1);
    
    console.log('[EXTRACT-FRAMES] Generating frame URLs with interval:', interval, 'seconds');
    
    const frameUrls: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < frameCount; i++) {
      const timeOffset = Math.min(i * interval, duration);
      // Use 2 decimal places to avoid duplicate timestamps when frameCount is high
      const timeStr = timeOffset.toFixed(2);
      const frameUrl = `${baseUrl}/upload/so_${timeStr},f_jpg/${videoPath.replace(/\.(mp4|mov|avi|webm|mkv)$/i, '.jpg')}`;
      // Deduplicate — same timestamp would produce identical frames
      if (!seen.has(timeStr)) {
        seen.add(timeStr);
        frameUrls.push(frameUrl);
        console.log('[EXTRACT-FRAMES] Frame', i + 1, 'at', timeStr, 's:', frameUrl);
      }
    }

    // Save frames to assets database
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const db = createPlatformAdminClient(context.cloudflare.env);

    const assets = [];
    for (let i = 0; i < frameUrls.length; i++) {
      const frameUrl = frameUrls[i];
      try {
        const { data: asset, error: dbError } = await db
          .from('user_assets')
          .insert({
            user_id: user.id,
            name: `Frame ${i + 1}`,
            url: frameUrl,
            thumbnail_url: frameUrl,
            mime_type: 'image/jpeg',
            source: 'generated',
            prompt: `Video frame ${i + 1} of ${frameCount}`,
          })
          .select();

        if (dbError) {
          console.error('[EXTRACT-FRAMES] Failed to save frame', i + 1, ':', dbError.message);
        } else if (asset && asset.length > 0) {
          console.log('[EXTRACT-FRAMES] ✅ Saved frame', i + 1, 'to assets:', asset[0].id);
          assets.push(asset[0]);
        }
      } catch (err: any) {
        console.error('[EXTRACT-FRAMES] Exception saving frame', i + 1, ':', err.message);
      }
    }

    // OPTIONAL: Save frames to project files if projectId provided
    if (projectId) {
      try {
        console.log('[EXTRACT-FRAMES] Saving frames to project files...');
        const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
        const db = createPlatformAdminClient(context.cloudflare.env);
        
        // Get current canvas_state directly from database
        const { data: projectData, error: fetchError } = await db
          .from('projects')
          .select('canvas_state')
          .eq('id', projectId)
          .single();
        
        if (fetchError) {
          console.error('[EXTRACT-FRAMES] Failed to fetch project:', fetchError.message);
          throw new Error('Failed to fetch project');
        }
        
        // Get existing files from canvas_state
        const canvasState = projectData?.canvas_state as any;
        const files = canvasState?.files || {};
        
        console.log('[EXTRACT-FRAMES] Current file count:', Object.keys(files).length);
        
        // Download and add frames to assets folder as base64
        for (let i = 0; i < frameUrls.length; i++) {
          const frameUrl = frameUrls[i];
          const fileName = `frame-${i + 1}.jpg`;
          const filePath = `assets/${fileName}`;
          
          try {
            console.log('[EXTRACT-FRAMES] Downloading frame', i + 1, 'from:', frameUrl);
            
            // Download the frame image
            const frameResponse = await fetch(frameUrl);
            if (!frameResponse.ok) {
              console.error('[EXTRACT-FRAMES] Failed to download frame', i + 1, ':', frameResponse.status);
              continue;
            }
            
            // Convert to base64
            const frameBuffer = await frameResponse.arrayBuffer();
            const uint8Array = new Uint8Array(frameBuffer);
            let frameBase64 = '';
            for (let j = 0; j < uint8Array.length; j++) {
              frameBase64 += String.fromCharCode(uint8Array[j]);
            }
            frameBase64 = btoa(frameBase64);
            const dataUrl = `data:image/jpeg;base64,${frameBase64}`;
            
            // Store as data URL in project
            files[filePath] = {
              type: 'file',
              content: dataUrl,
            };
            
            console.log('[EXTRACT-FRAMES] ✅ Added frame', i + 1, 'to project:', filePath, '(size:', frameBuffer.byteLength, 'bytes)');
          } catch (downloadErr: any) {
            console.error('[EXTRACT-FRAMES] Error downloading frame', i + 1, ':', downloadErr.message);
          }
        }
        
        // Update canvas_state directly in database
        const updatedCanvasState = {
          ...canvasState,
          files,
        };
        
        const { error: updateError } = await db
          .from('projects')
          .update({ 
            canvas_state: updatedCanvasState,
            updated_at: new Date().toISOString(),
          })
          .eq('id', projectId);
        
        if (updateError) {
          console.error('[EXTRACT-FRAMES] Failed to update project:', updateError.message);
          throw new Error('Failed to update project');
        }
        
        console.log('[EXTRACT-FRAMES] ✅ Saved', Object.keys(files).length, 'files to project (including', frameUrls.length, 'new frames)');
      } catch (err: any) {
        console.error('[EXTRACT-FRAMES] Failed to save frames to project:', err.message);
        // Don't fail the entire operation if project file save fails
      }
    }

    console.log('[EXTRACT-FRAMES] ✅ Extracted and saved', assets.length, 'frames');

    return json({
      success: true,
      frames: frameUrls,
      assets,
      frameCount: frameUrls.length,
    });

  } catch (error: any) {
    console.error('[EXTRACT-FRAMES] Error:', error);
    return json(
      { success: false, error: error.message || 'Failed to extract frames' },
      { status: 500 }
    );
  }
}
