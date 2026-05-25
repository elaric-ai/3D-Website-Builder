import { type LoaderFunctionArgs, json } from '@remix-run/cloudflare';
import type { ApiResponse, LogsResponse } from '~/types/cloud';

/**
 * GET /api/cloud/logs?projectId=xxx - Get project logs
 * Query params:
 * - limit: number of logs (default 100)
 * - offset: pagination offset (default 0)
 * - action: filter by action
 * - method: filter by method (API, SQL, STORAGE, AUTH)
 * - startTime: filter by start timestamp
 * - endTime: filter by end timestamp
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  const { getProjectLogs } = await import('~/lib/.server/supabase/logger');
  
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const limit = parseInt(url.searchParams.get('limit') || '100');
    const offset = parseInt(url.searchParams.get('offset') || '0');
    const action = url.searchParams.get('action') || undefined;
    const method = url.searchParams.get('method') || undefined;
    const startTime = url.searchParams.get('startTime') ? parseInt(url.searchParams.get('startTime')!) : undefined;
    const endTime = url.searchParams.get('endTime') ? parseInt(url.searchParams.get('endTime')!) : undefined;

    const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);

    const { logs, total } = await getProjectLogs(client, projectId, {
      limit,
      offset,
      action,
      method,
      startTime,
      endTime,
    });

    const response: LogsResponse = {
      logs,
      total,
      page: Math.floor(offset / limit) + 1,
      pageSize: limit,
    };

    return json<ApiResponse<LogsResponse>>({ success: true, data: response });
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
