/**
 * Upload API Endpoint
 * Handles file uploads with validation and storage routing
 */

import type { ActionFunctionArgs } from '@remix-run/cloudflare';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { validateFileServer, sanitizeFileName } = await import('~/lib/.server/attachments/validation');
  const { uploadFile } = await import('~/lib/.server/attachments/storage-router');
  
  try {
    // Only allow POST requests
    if (request.method !== 'POST') {
      return Response.json(
        { success: false, error: 'Method not allowed' },
        { status: 405 }
      );
    }

    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const chatId = formData.get('chatId') as string;
    const userId = formData.get('userId') as string;

    // Validate required fields
    if (!file) {
      return Response.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    if (!chatId) {
      return Response.json(
        { success: false, error: 'Chat ID is required' },
        { status: 400 }
      );
    }

    if (!userId) {
      return Response.json(
        { success: false, error: 'User ID is required' },
        { status: 400 }
      );
    }

    // Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    // Server-side validation
    const validationResult = await validateFileServer(
      fileBuffer,
      file.name,
      file.type
    );

    if (!validationResult.valid) {
      return Response.json(
        {
          success: false,
          error: validationResult.error,
          warnings: validationResult.warnings,
        },
        { status: 400 }
      );
    }

    // Sanitize filename
    const sanitizedFileName = sanitizeFileName(file.name);

    console.log('[Upload API] Starting upload:', {
      fileName: sanitizedFileName,
      fileType: file.type,
      fileSize: fileBuffer.length,
      userId,
      chatId,
    });

    // Upload to appropriate storage (Cloudinary or Supabase)
    const uploadResult = await uploadFile(
      fileBuffer,
      sanitizedFileName,
      file.type,
      userId,
      chatId,
      context.cloudflare.env
    );

    console.log('[Upload API] Upload successful:', {
      storageProvider: uploadResult.storageProvider,
      storageUrl: uploadResult.storageUrl,
    });

    // Determine file type
    const fileType = file.type.startsWith('image/') ? 'image' : 'file';

    // Extract text content for code files
    let content: string | undefined;
    let tokenCount: number | undefined;

    if (fileType === 'file') {
      content = fileBuffer.toString('utf-8');
      // Simple token estimation: ~4 chars per token
      tokenCount = Math.ceil(content.length / 4);
    }

    // Store metadata in database
    const supabaseUrl = context.cloudflare.env.SUPABASE_URL || context.cloudflare.env.PLATFORM_SUPABASE_URL;
    const supabaseKey = context.cloudflare.env.SUPABASE_SERVICE_ROLE_KEY || context.cloudflare.env.PLATFORM_SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase configuration missing');
    }

    const supabase = createSupabaseClient(supabaseUrl, supabaseKey);

    const { data: attachment, error: dbError } = await supabase
      .from('attachments')
      .insert({
        user_id: userId,
        chat_id: chatId,
        message_id: null, // Will be updated later when message is created
        file_type: fileType,
        mime_type: file.type,
        file_name: sanitizedFileName,
        file_size: fileBuffer.length,
        storage_url: uploadResult.storageUrl,
        storage_key: uploadResult.storageKey,
        thumbnail_url: uploadResult.thumbnailUrl || null,
        signed_url: uploadResult.signedUrl || null,
        signed_url_expires_at: uploadResult.signedUrlExpiresAt?.toISOString() || null,
        token_count: tokenCount || null,
        content: content || null,
      })
      .select()
      .single();

    if (dbError) {
      console.error('[Upload API] Database error:', dbError);
      console.error('[Upload API] Error details:', JSON.stringify(dbError, null, 2));
      return Response.json(
        { 
          success: false, 
          error: 'Failed to save attachment metadata',
          details: dbError.message 
        },
        { status: 500 }
      );
    }

    // Return success response
    return Response.json({
      success: true,
      attachment: {
        id: attachment.id,
        fileType: attachment.file_type,
        mimeType: attachment.mime_type,
        fileName: attachment.file_name,
        fileSize: attachment.file_size,
        storageUrl: attachment.storage_url,
        thumbnailUrl: attachment.thumbnail_url,
        signedUrl: attachment.signed_url || attachment.storage_url,
        tokenCount: attachment.token_count,
        storageProvider: uploadResult.storageProvider,
        createdAt: attachment.created_at,
      },
    });

  } catch (error) {
    console.error('[Upload API] Error:', error);
    
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      },
      { status: 500 }
    );
  }
}
