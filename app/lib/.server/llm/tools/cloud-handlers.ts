/**
 * Cloud Tool Handlers
 * Implementation of AI agent cloud tools
 */

import { getProjectSupabase, createProjectSchema, getPlatformSupabase } from '~/lib/.server/supabase/client';
import {
  validateTableName,
  validateColumnDefinition,
  buildCreateTableSQL,
  validateSQL,
  wrapWithSchema,
} from '~/lib/.server/supabase/sql-guard';
import { ProjectLogger } from '~/lib/.server/supabase/logger';
import type {
  CreateTableParams,
  RunSQLParams,
  CreateBucketParams,
  CreateUserParams,
} from '~/types/cloud';

/**
 * Enable cloud features for a project
 */
export async function handleEnableCloud(
  params: { projectId?: string; projectName: string; boltProjectId?: string },
  env: Env
): Promise<{ success: boolean; projectId?: string; message?: string; error?: string }> {
  try {
    const platform = getPlatformSupabase(env);
    const { v4: uuidv4 } = await import('uuid');

    // If boltProjectId is provided, check if cloud project already exists
    if (params.boltProjectId) {
      const { data: existingProject } = await platform
        .from('projects')
        .select('cloud_project_id, user_id, name')
        .eq('id', params.boltProjectId)
        .single();

      if (existingProject?.cloud_project_id) {
        console.log('[CLOUD] Found existing cloud project:', existingProject.cloud_project_id);
        return {
          success: true,
          projectId: existingProject.cloud_project_id,
          message: `Using existing cloud project for "${params.projectName}". You can now create tables, storage buckets, and manage users.`,
        };
      }

      // If Bolt project exists but no cloud project, create cloud project and update mapping
      if (existingProject) {
        const cloudProjectId = uuidv4();

        // Create new cloud project with the same user_id as the Bolt project
        const { error: insertError } = await platform.from('projects').insert({
          id: cloudProjectId,
          user_id: existingProject.user_id,
          name: params.projectName,
          cloud_mode: 'default',
        });

        if (insertError) {
          return { success: false, error: `Failed to create cloud project: ${insertError.message}` };
        }

        // Create project schema
        await createProjectSchema(cloudProjectId, env);

        // Update the Bolt project with the cloud project ID
        const { error: updateError } = await platform
          .from('projects')
          .update({ cloud_project_id: cloudProjectId })
          .eq('id', params.boltProjectId);
        
        if (updateError) {
          console.error('[CLOUD] Failed to update mapping:', updateError);
          return { success: false, error: `Failed to update project mapping: ${updateError.message}` };
        }
        
        console.log('[CLOUD] ✅ Successfully mapped Bolt project', params.boltProjectId, 'to cloud project', cloudProjectId);
        
        // Verify the mapping was actually stored
        const { data: verifyData, error: verifyError } = await platform
          .from('projects')
          .select('cloud_project_id')
          .eq('id', params.boltProjectId)
          .single();
        
        if (verifyError) {
          console.error('[CLOUD] Failed to verify mapping:', verifyError);
        } else {
          console.log('[CLOUD] ✅ Verified mapping stored:', verifyData);
        }

        return {
          success: true,
          projectId: cloudProjectId,
          message: `Cloud enabled for project "${params.projectName}". You can now create tables, storage buckets, and manage users.`,
        };
      }

      return { success: false, error: 'Bolt project not found' };
    }

    // If no boltProjectId provided, this is an error - we always need a Bolt project
    return { success: false, error: 'No Bolt project ID provided' };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to enable cloud',
    };
  }
}

/**
 * Enable cloud AND create a table in one operation
 */
export async function handleEnableCloudWithTable(
  params: { projectName?: string; tableName: string; columns: any[]; boltProjectId?: string },
  env: Env
): Promise<{ success: boolean; projectId?: string; message?: string; error?: string }> {
  try {
    // Use projectName or default to "Cloud Project"
    const projectName = params.projectName || 'Cloud Project';
    
    // First enable cloud (will reuse existing if boltProjectId provided)
    const enableResult = await handleEnableCloud({ 
      projectName,
      boltProjectId: params.boltProjectId 
    }, env);
    
    if (!enableResult.success || !enableResult.projectId) {
      return enableResult;
    }

    // Then create the table
    const tableResult = await handleCreateTable(
      {
        projectId: enableResult.projectId,
        tableName: params.tableName,
        columns: params.columns,
      },
      env
    );

    if (!tableResult.success) {
      return {
        success: false,
        projectId: enableResult.projectId,
        error: `Cloud enabled but table creation failed: ${tableResult.error}`,
      };
    }

    return {
      success: true,
      projectId: enableResult.projectId,
      message: `Cloud enabled and table "${params.tableName}" created successfully with ${params.columns.length} columns.`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to enable cloud with table',
    };
  }
}

/**
 * Create a database table
 */
export async function handleCreateTable(
  params: CreateTableParams,
  env: Env
): Promise<{ success: boolean; message?: string; error?: string; warnings?: string[] }> {
  try {
    const { projectId, tableName, columns } = params;

    // Validate table name
    const tableValidation = validateTableName(tableName);
    if (!tableValidation.valid) {
      return { success: false, error: tableValidation.error };
    }

    // Validate columns
    for (const col of columns) {
      const colValidation = validateColumnDefinition(col);
      if (!colValidation.valid) {
        return { success: false, error: colValidation.error };
      }
    }

    const { client, mode } = await getProjectSupabase(projectId, env);
    const logger = new ProjectLogger(client, projectId);

    // Build SQL
    const sql = buildCreateTableSQL(tableName, columns);

    // Wrap with schema if default mode
    const finalSQL = mode === 'default' ? wrapWithSchema(sql, projectId) : sql;

    // Execute
    const { error } = await client.rpc('execute_sql', { sql: finalSQL });

    if (error) {
      await logger.logError('create_table', new Error(error.message), { tableName });
      return { success: false, error: error.message };
    }

    await logger.logTableCreation(tableName, columns);

    return {
      success: true,
      message: `Table "${tableName}" created successfully with ${columns.length} columns.`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create table',
    };
  }
}

/**
 * Execute SQL query
 */
export async function handleRunSQL(
  params: RunSQLParams,
  env: Env
): Promise<{ success: boolean; data?: any[]; rowCount?: number; message?: string; error?: string; warnings?: string[] }> {
  try {
    const { projectId, sql } = params;

    // Validate SQL
    const validation = validateSQL(sql);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const { client, mode } = await getProjectSupabase(projectId, env);
    const logger = new ProjectLogger(client, projectId);

    // Wrap with schema if default mode
    const finalSQL = mode === 'default' ? wrapWithSchema(sql, projectId) : sql;

    const startTime = Date.now();

    // Execute
    const { data, error } = await client.rpc('execute_sql', { sql: finalSQL });

    const executionTime = Date.now() - startTime;

    if (error) {
      await logger.logError('run_sql', new Error(error.message), { sql });
      return { success: false, error: error.message };
    }

    await logger.logSQL(sql, data, executionTime);

    return {
      success: true,
      data: data || [],
      rowCount: Array.isArray(data) ? data.length : 0,
      message: `Query executed successfully in ${executionTime}ms`,
      warnings: validation.warnings,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to execute SQL',
    };
  }
}

/**
 * Create storage bucket
 */
export async function handleCreateStorageBucket(
  params: CreateBucketParams,
  env: Env
): Promise<{ success: boolean; bucketName?: string; message?: string; error?: string }> {
  try {
    const { projectId, bucketName, isPublic = false } = params;

    const { client } = await getProjectSupabase(projectId, env);
    const logger = new ProjectLogger(client, projectId);

    // Prefix bucket name with project ID for isolation
    const fullBucketName = `${projectId}_${bucketName}`;

    const { data, error } = await client.storage.createBucket(fullBucketName, {
      public: isPublic,
      fileSizeLimit: 52428800, // 50MB
    });

    if (error) {
      await logger.logError('create_bucket', new Error(error.message), { bucketName: fullBucketName });
      return { success: false, error: error.message };
    }

    await logger.logStorageAction('create_bucket', fullBucketName, { isPublic });

    return {
      success: true,
      bucketName: data.name,
      message: `Storage bucket "${bucketName}" created successfully. ${isPublic ? 'Files will be publicly accessible.' : 'Files are private.'}`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create storage bucket',
    };
  }
}

/**
 * Create authentication user
 */
export async function handleCreateAuthUser(
  params: CreateUserParams,
  env: Env
): Promise<{ success: boolean; userId?: string; message?: string; error?: string }> {
  try {
    const { projectId, email, password, emailConfirm = false } = params;

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return { success: false, error: 'Invalid email format' };
    }

    // Validate password
    if (password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters' };
    }

    const { client } = await getProjectSupabase(projectId, env);
    const logger = new ProjectLogger(client, projectId);

    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: emailConfirm,
    });

    if (error) {
      await logger.logError('create_user', new Error(error.message), { email });
      return { success: false, error: error.message };
    }

    await logger.logAuthAction('create_user', data.user.id, { email });

    return {
      success: true,
      userId: data.user.id,
      message: `User "${email}" created successfully. ${emailConfirm ? 'Email is confirmed.' : 'User needs to confirm email.'}`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create user',
    };
  }
}

/**
 * List all tables in project
 */
export async function handleListTables(
  params: { projectId: string },
  env: Env
): Promise<{ success: boolean; tables?: string[]; message?: string; error?: string }> {
  try {
    const { projectId } = params;

    const { client, mode } = await getProjectSupabase(projectId, env);
    const { getProjectSchema } = await import('~/lib/.server/supabase/client');
    const schema = mode === 'default' ? getProjectSchema(projectId) : 'public';

    // Use query_sql RPC to query information_schema
    const sql = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = '${schema}'
        AND table_name NOT IN ('app_logs', 'migrations')
      ORDER BY table_name
    `;

    const { data, error } = await client.rpc('query_sql', { sql });

    if (error) {
      return { success: false, error: error.message };
    }

    const tables = Array.isArray(data) 
      ? data.map((row: any) => row.result?.table_name || row.table_name).filter(Boolean)
      : [];

    return {
      success: true,
      tables,
      message: tables.length > 0 ? `Found ${tables.length} tables: ${tables.join(', ')}` : 'No tables found in the database.',
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to list tables',
    };
  }
}

/**
 * Get current project from conversation context
 */
export async function handleGetCurrentProject(
  params: {},
  conversationState?: { lastProjectId?: string }
): Promise<{ success: boolean; projectId?: string; message?: string; error?: string }> {
  if (conversationState?.lastProjectId) {
    return {
      success: true,
      projectId: conversationState.lastProjectId,
      message: `Current project ID: ${conversationState.lastProjectId}`,
    };
  }
  
  return {
    success: false,
    error: 'No project found in conversation context. Create a project first using enable_cloud or enable_cloud_with_table.',
  };
}
/**
 * Get table schema (column structure)
 */
export async function handleGetTableSchema(
  params: { projectId: string; tableName: string },
  env: Env
): Promise<{ success: boolean; schema?: any; message?: string; error?: string }> {
  try {
    const { projectId, tableName } = params;

    const { client, mode } = await getProjectSupabase(projectId, env);
    const { getProjectSchema } = await import('~/lib/.server/supabase/client');
    const schema = mode === 'default' ? getProjectSchema(projectId) : 'public';

    // Get column information
    const { data, error } = await client.rpc('query_sql', {
      sql: `
        SELECT 
          column_name,
          data_type,
          is_nullable,
          column_default,
          ordinal_position
        FROM information_schema.columns 
        WHERE table_name = '${tableName}' 
          AND table_schema = '${schema}'
        ORDER BY ordinal_position
      `
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const columns = Array.isArray(data) 
      ? data.map((row: any) => row.result || row)
      : [];

    if (columns.length === 0) {
      return { success: false, error: `Table "${tableName}" not found or has no columns` };
    }

    return {
      success: true,
      schema: {
        tableName,
        columns: columns.map((col: any) => ({
          name: col.column_name,
          type: col.data_type,
          nullable: col.is_nullable === 'YES',
          default: col.column_default,
          position: col.ordinal_position,
        })),
      },
      message: `Table "${tableName}" has ${columns.length} columns: ${columns.map((c: any) => c.column_name).join(', ')}`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get table schema',
    };
  }
}

export async function handleGetTableData(
  params: { projectId: string; tableName: string; limit?: number },
  env: Env
): Promise<{ success: boolean; data?: any[]; rowCount?: number; message?: string; error?: string }> {
  try {
    const { projectId, tableName, limit = 50 } = params;

    const { client, mode } = await getProjectSupabase(projectId, env);
    const { getProjectSchema } = await import('~/lib/.server/supabase/client');
    const schema = mode === 'default' ? getProjectSchema(projectId) : 'public';

    const { data, error, count } = await client
      .from(`${schema}.${tableName}`)
      .select('*', { count: 'exact' })
      .limit(limit);

    if (error) {
      return { success: false, error: error.message };
    }

    return {
      success: true,
      data: data || [],
      rowCount: count || 0,
      message: `Retrieved ${data?.length || 0} rows from "${tableName}" (total: ${count || 0} rows)`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get table data',
    };
  }
}

/**
 * Clone a GitHub repository
 */
export async function handleCloneRepo(
  params: { repoUrl: string; branch?: string }
): Promise<{ success: boolean; message?: string; error?: string; command?: string }> {
  try {
    const { repoUrl, branch = 'main' } = params;

    // Validate GitHub URL
    if (!repoUrl.includes('github.com')) {
      return { success: false, error: 'Only GitHub repositories are supported' };
    }

    // Parse repo URL to extract owner and repo name
    const urlMatch = repoUrl.match(/github\.com[:/]([^/]+)\/([^/]+?)(\.git)?$/);
    if (!urlMatch) {
      return { success: false, error: 'Invalid GitHub repository URL format' };
    }

    const owner = urlMatch[1];
    const repo = urlMatch[2];

    console.log('[CLONE-REPO-HANDLER] Cloning', owner + '/' + repo, 'from branch', branch);

    // Return success with the command that should be executed
    // The client will execute this command in the terminal
    const command = `git clone --branch ${branch} ${repoUrl}`;
    
    return {
      success: true,
      command,
      message: `✅ Repository clone initiated for ${owner}/${repo} (branch: ${branch}). Files will be extracted directly into your project without any wrapper folder.`,
    };
  } catch (error) {
    console.error('[CLONE-REPO-HANDLER] Error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clone repository',
    };
  }
}

/**
 * Generate image from text prompt
 */
export async function handleGenerateImage(
  params: { prompt: string },
  env: Env,
  request: Request
): Promise<{ success: boolean; imageUrl?: string; error?: string; cost?: number }> {
  try {
    console.log('[GENERATE-IMAGE] Generating image for prompt:', params.prompt);

    // Get current user
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { user } = await getCurrentUser(request, env);
    
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    // Use OpenRouter to access Gemini 2.5 Flash Image
    const apiKey = env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return { success: false, error: 'OpenRouter API key not configured' };
    }

    // Call OpenRouter API
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:5173',
        'X-Title': 'Vive Code Image Generator',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-image',
        messages: [
          {
            role: 'user',
            content: params.prompt,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[GENERATE-IMAGE] OpenRouter error:', errorData);
      return { success: false, error: errorData.error?.message || 'Failed to generate image' };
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

    // Extract image
    if (!data.choices?.[0]?.message?.images?.length) {
      return { success: false, error: 'No images generated. Try a more descriptive prompt.' };
    }

    const imageDataUrl = data.choices[0].message.images[0].image_url.url;
    const mediaType = imageDataUrl.match(/data:([^;]+);/)?.[1] || 'image/png';

    console.log('[GENERATE-IMAGE] Image generated, uploading to Cloudinary...');

    // Upload to Cloudinary
    const cloudinaryUrl = await uploadImageToCloudinary(imageDataUrl, params.prompt, user.id, env);

    console.log('[GENERATE-IMAGE] ✅ Uploaded to Cloudinary:', cloudinaryUrl);

    // Save to database
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const db = createPlatformAdminClient(env);

    const assetName = params.prompt.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Generated image';

    const { error: dbError } = await db
      .from('user_assets')
      .insert({
        user_id: user.id,
        name: assetName,
        url: cloudinaryUrl,
        thumbnail_url: cloudinaryUrl,
        mime_type: mediaType,
        source: 'generated',
        prompt: params.prompt,
      });

    if (dbError) {
      console.error('[GENERATE-IMAGE] Database error:', dbError);
      // Non-fatal - image is still generated
    }

    console.log('[GENERATE-IMAGE] ✅ Complete');

    return {
      success: true,
      imageUrl: cloudinaryUrl,
      cost: data.usage?.cost,
    };
  } catch (error: any) {
    console.error('[GENERATE-IMAGE] Error:', error);
    return { success: false, error: error.message || 'Failed to generate image' };
  }
}

/**
 * Upload base64 image to Cloudinary
 */
async function uploadImageToCloudinary(
  dataUrl: string,
  prompt: string,
  userId: string,
  env: Env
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
  formData.append('file', dataUrl);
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

/**
 * Handle generate_video_frames tool
 * Generates a transition video between two keyframe images
 */
export async function handleGenerateVideoFrames(
  params: {
    startImageUrl: string;
    endImageUrl: string;
    prompt: string;
    duration?: number;
    resolution?: string;
  },
  env: Env,
  request: Request
): Promise<{ success: boolean; videoUrl?: string; error?: string; cost?: number }> {
  try {
    console.log('[GENERATE-VIDEO] Generating video from keyframes:', params.prompt);

    // Get current user
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { user } = await getCurrentUser(request, env);
    
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    // Parse duration to number (AI might pass string)
    const duration = typeof params.duration === 'string' ? parseInt(params.duration, 10) : (params.duration || 4);
    const resolution = params.resolution || '1280x720';

    // Validate duration
    if (isNaN(duration) || duration < 2 || duration > 8) {
      return { success: false, error: 'Duration must be between 2 and 8 seconds' };
    }

    // Download images and convert to base64
    console.log('[GENERATE-VIDEO] Downloading start frame from:', params.startImageUrl);
    const startResponse = await fetch(params.startImageUrl);
    if (!startResponse.ok) {
      return { success: false, error: 'Failed to download start frame' };
    }
    const startBuffer = await startResponse.arrayBuffer();
    const startBase64 = Buffer.from(startBuffer).toString('base64');
    const startDataUrl = `data:${startResponse.headers.get('content-type') || 'image/png'};base64,${startBase64}`;

    console.log('[GENERATE-VIDEO] Downloading end frame from:', params.endImageUrl);
    const endResponse = await fetch(params.endImageUrl);
    if (!endResponse.ok) {
      return { success: false, error: 'Failed to download end frame' };
    }
    const endBuffer = await endResponse.arrayBuffer();
    const endBase64 = Buffer.from(endBuffer).toString('base64');
    const endDataUrl = `data:${endResponse.headers.get('content-type') || 'image/png'};base64,${endBase64}`;

    console.log('[GENERATE-VIDEO] Images converted to base64');

    // Call OpenRouter video generation API
    const apiKey = env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return { success: false, error: 'OpenRouter API key not configured' };
    }

    const requestBody: any = {
      model: 'google/veo-3.1-lite',
      prompt: params.prompt,
      duration,
      size: resolution,
      start_image: startDataUrl,
      end_image: endDataUrl,
      generate_audio: false, // Disable audio to save costs
    };

    console.log('[GENERATE-VIDEO] Submitting video generation request...');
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
      console.error('[GENERATE-VIDEO] OpenRouter error:', errorData);
      return { success: false, error: errorData.error?.message || 'Failed to start video generation' };
    }

    const result = await response.json() as {
      id: string;
      polling_url: string;
    };

    const pollingUrl = result.polling_url;
    console.log('[GENERATE-VIDEO] Job submitted:', result.id);

    // Poll for completion (max 60 attempts = 5 minutes)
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
        console.error('[GENERATE-VIDEO] Polling error:', pollResponse.status);
        continue;
      }

      const statusData = await pollResponse.json() as {
        status: string;
        unsigned_urls?: string[];
        error?: string;
      };

      console.log('[GENERATE-VIDEO] Status:', statusData.status, `(attempt ${attempts}/${MAX_ATTEMPTS})`);

      if (statusData.status === 'completed') {
        const videoUrl = statusData.unsigned_urls?.[0];
        
        if (!videoUrl) {
          console.error('[GENERATE-VIDEO] No video URL in response');
          return { success: false, error: 'No video URL in response' };
        }

        console.log('[GENERATE-VIDEO] Video URL received:', videoUrl);
        console.log('[GENERATE-VIDEO] Uploading to Cloudinary...');

        // Upload to Cloudinary
        const cloudinaryUrl = await uploadVideoToCloudinaryFromUrl(videoUrl, params.prompt, user.id, env, apiKey);

        console.log('[GENERATE-VIDEO] ✅ Uploaded to Cloudinary:', cloudinaryUrl);

        // Save to database
        const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
        const db = createPlatformAdminClient(env);

        const assetName = params.prompt.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Generated video';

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
            prompt: params.prompt,
            width,
            height,
          })
          .select()
          .single();

        if (dbError) {
          console.error('[GENERATE-VIDEO] Database error:', dbError);
          return { success: false, error: 'Failed to save video' };
        }

        console.log('[GENERATE-VIDEO] ✅ Saved to database');

        return {
          success: true,
          videoUrl: cloudinaryUrl,
        };
      }

      if (statusData.status === 'failed') {
        console.error('[GENERATE-VIDEO] Generation failed:', statusData.error);
        return { success: false, error: statusData.error || 'Video generation failed' };
      }

      // Status is still 'processing' or 'pending', continue polling
    }

    // Timeout after max attempts
    return { success: false, error: 'Video generation timeout. Please try again.' };

  } catch (error: any) {
    console.error('[GENERATE-VIDEO] Error:', error);
    return { success: false, error: error.message || 'Failed to generate video' };
  }
}

/**
 * Handle extract_video_frames tool
 * Extracts frames from video for scroll-driven animations
 */
export async function handleExtractVideoFrames(
  params: {
    videoUrl: string;
    frameCount?: number;
  },
  env: Env,
  request: Request,
  projectId?: string
): Promise<{ success: boolean; frames?: string[]; assets?: any[]; frameCount?: number; error?: string }> {
  try {
    console.log('[EXTRACT-VIDEO-FRAMES] Extracting frames from:', params.videoUrl);

    // Call the extraction endpoint
    const response = await fetch(`${new URL(request.url).origin}/api/videos/extract-frames`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': request.headers.get('Cookie') || '',
      },
      body: JSON.stringify({
        videoUrl: params.videoUrl,
        frameCount: params.frameCount || 10,
        projectId, // Pass projectId to save frames to project files
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.error || 'Failed to extract frames' };
    }

    const result = await response.json() as {
      success: boolean;
      frames?: string[];
      assets?: any[];
      frameCount?: number;
      error?: string;
    };

    if (result.success && result.frames) {
      console.log('[EXTRACT-VIDEO-FRAMES] ✅ Extracted', result.frames.length, 'frames');
      return {
        success: true,
        frames: result.frames,
        assets: result.assets,
        frameCount: result.frames.length,
      };
    }

    return { success: false, error: result.error || 'Unknown error' };
  } catch (error: any) {
    console.error('[EXTRACT-VIDEO-FRAMES] Error:', error);
    return { success: false, error: error.message || 'Failed to extract frames' };
  }
}
async function uploadVideoToCloudinaryFromUrl(
  videoUrl: string,
  prompt: string,
  userId: string,
  env: Env,
  openRouterApiKey: string
): Promise<string> {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary not configured');
  }

  // Download video from OpenRouter
  console.log('[GENERATE-VIDEO] Downloading video from:', videoUrl);
  const videoResponse = await fetch(videoUrl, {
    headers: {
      'Authorization': `Bearer ${openRouterApiKey}`,
    },
  });
  
  if (!videoResponse.ok) {
    const errorText = await videoResponse.text();
    console.error('[GENERATE-VIDEO] Failed to download video. Status:', videoResponse.status);
    throw new Error(`Failed to download video from OpenRouter: ${videoResponse.status}`);
  }

  console.log('[GENERATE-VIDEO] Video downloaded successfully');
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
