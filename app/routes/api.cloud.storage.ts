import { type ActionFunctionArgs, type LoaderFunctionArgs, json } from '@remix-run/cloudflare';
import type { ApiResponse, StorageBucket, StorageFile } from '~/types/cloud';

/**
 * GET /api/cloud/storage?projectId=xxx - List buckets
 * GET /api/cloud/storage?projectId=xxx&bucket=yyy - List files in bucket
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    const bucketName = url.searchParams.get('bucket');

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);

    if (bucketName) {
      // List files in bucket
      const { data, error } = await client.storage.from(bucketName).list();

      if (error) {
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      const files: StorageFile[] = (data || []).map((f) => ({
        name: f.name,
        id: f.id || f.name,
        size: f.metadata?.size || 0,
        mimeType: f.metadata?.mimetype || 'application/octet-stream',
        createdAt: f.created_at || new Date().toISOString(),
        updatedAt: f.updated_at || new Date().toISOString(),
      }));

      return json<ApiResponse<StorageFile[]>>({ success: true, data: files });
    }

    // List buckets
    const { data, error } = await client.storage.listBuckets();

    if (error) {
      return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
    }

    const buckets: StorageBucket[] = (data || []).map((b) => ({
      id: b.id,
      name: b.name,
      public: b.public || false,
      createdAt: b.created_at || new Date().toISOString(),
      updatedAt: b.updated_at || new Date().toISOString(),
    }));

    return json<ApiResponse<StorageBucket[]>>({ success: true, data: buckets });
  } catch (error) {
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/cloud/storage - Create bucket, upload file, or delete
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  try {
    const contentType = request.headers.get('content-type');

    if (contentType?.includes('multipart/form-data')) {
      // File upload
      const formData = await request.formData();
      const projectId = formData.get('projectId') as string;
      const bucketName = formData.get('bucket') as string;
      const file = formData.get('file') as File;

      if (!projectId || !bucketName || !file) {
        return json<ApiResponse>(
          { success: false, error: 'Project ID, bucket name, and file are required' },
          { status: 400 }
        );
      }

      const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);
      const logger = new ProjectLogger(client, projectId);

      const { data, error } = await client.storage.from(bucketName).upload(file.name, file, {
        cacheControl: '3600',
        upsert: false,
      });

      if (error) {
        await logger.logError('upload_file', new Error(error.message), { bucketName, fileName: file.name });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logStorageAction('upload_file', bucketName, {
        fileName: file.name,
        fileSize: file.size,
        path: data.path,
      });

      return json<ApiResponse>({
        success: true,
        data: { path: data.path },
        message: 'File uploaded successfully',
      });
    }

    // JSON actions
    const body = await request.json();
    const { projectId, action: actionType } = body;

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);
    const logger = new ProjectLogger(client, projectId);

    if (actionType === 'create_bucket') {
      const { bucketName, isPublic = false } = body;

      if (!bucketName) {
        return json<ApiResponse>({ success: false, error: 'Bucket name is required' }, { status: 400 });
      }

      // Prefix bucket name with project ID for isolation
      const fullBucketName = `${projectId}_${bucketName}`;

      const { data, error } = await client.storage.createBucket(fullBucketName, {
        public: isPublic,
        fileSizeLimit: 52428800, // 50MB
      });

      if (error) {
        await logger.logError('create_bucket', new Error(error.message), { bucketName: fullBucketName });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logStorageAction('create_bucket', fullBucketName, { isPublic });

      return json<ApiResponse>({
        success: true,
        data: { name: data.name },
        message: 'Bucket created successfully',
      });
    }

    if (actionType === 'delete_bucket') {
      const { bucketName } = body;

      if (!bucketName) {
        return json<ApiResponse>({ success: false, error: 'Bucket name is required' }, { status: 400 });
      }

      const { error } = await client.storage.deleteBucket(bucketName);

      if (error) {
        await logger.logError('delete_bucket', new Error(error.message), { bucketName });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logStorageAction('delete_bucket', bucketName);

      return json<ApiResponse>({
        success: true,
        message: 'Bucket deleted successfully',
      });
    }

    if (actionType === 'delete_file') {
      const { bucketName, fileName } = body;

      if (!bucketName || !fileName) {
        return json<ApiResponse>(
          { success: false, error: 'Bucket name and file name are required' },
          { status: 400 }
        );
      }

      const { error } = await client.storage.from(bucketName).remove([fileName]);

      if (error) {
        await logger.logError('delete_file', new Error(error.message), { bucketName, fileName });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logStorageAction('delete_file', bucketName, { fileName });

      return json<ApiResponse>({
        success: true,
        message: 'File deleted successfully',
      });
    }

    return json<ApiResponse>({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
