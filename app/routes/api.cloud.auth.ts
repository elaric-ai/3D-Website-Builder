import { type ActionFunctionArgs, type LoaderFunctionArgs, json } from '@remix-run/cloudflare';
import type { ApiResponse, AuthUser } from '~/types/cloud';

/**
 * GET /api/cloud/auth?projectId=xxx - List users
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);

    // List users using admin API
    const { data, error } = await client.auth.admin.listUsers();

    if (error) {
      return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
    }

    const users: AuthUser[] = (data.users || []).map((u) => ({
      id: u.id,
      email: u.email || '',
      emailConfirmed: u.email_confirmed_at !== null,
      createdAt: u.created_at,
      lastSignIn: u.last_sign_in_at || undefined,
    }));

    return json<ApiResponse<AuthUser[]>>({ success: true, data: users });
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
 * POST /api/cloud/auth - Create or delete user
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getProjectSupabase } = await import('~/lib/.server/supabase/client');
  const { ProjectLogger } = await import('~/lib/.server/supabase/logger');
  
  try {
    const body = await request.json();
    const { projectId, action: actionType } = body;

    if (!projectId) {
      return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const { client } = await getProjectSupabase(projectId, context.cloudflare.env as Env);
    const logger = new ProjectLogger(client, projectId);

    if (actionType === 'create_user') {
      const { email, password, emailConfirm = false } = body;

      if (!email || !password) {
        return json<ApiResponse>({ success: false, error: 'Email and password are required' }, { status: 400 });
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return json<ApiResponse>({ success: false, error: 'Invalid email format' }, { status: 400 });
      }

      // Validate password strength
      if (password.length < 6) {
        return json<ApiResponse>(
          { success: false, error: 'Password must be at least 6 characters' },
          { status: 400 }
        );
      }

      const { data, error } = await client.auth.admin.createUser({
        email,
        password,
        email_confirm: emailConfirm,
      });

      if (error) {
        await logger.logError('create_user', new Error(error.message), { email });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logAuthAction('create_user', data.user.id, { email });

      return json<ApiResponse<AuthUser>>({
        success: true,
        data: {
          id: data.user.id,
          email: data.user.email || '',
          emailConfirmed: data.user.email_confirmed_at !== null,
          createdAt: data.user.created_at,
        },
        message: 'User created successfully',
      });
    }

    if (actionType === 'delete_user') {
      const { userId } = body;

      if (!userId) {
        return json<ApiResponse>({ success: false, error: 'User ID is required' }, { status: 400 });
      }

      const { error } = await client.auth.admin.deleteUser(userId);

      if (error) {
        await logger.logError('delete_user', new Error(error.message), { userId });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logAuthAction('delete_user', userId);

      return json<ApiResponse>({
        success: true,
        message: 'User deleted successfully',
      });
    }

    if (actionType === 'update_user') {
      const { userId, email, password } = body;

      if (!userId) {
        return json<ApiResponse>({ success: false, error: 'User ID is required' }, { status: 400 });
      }

      const updates: any = {};
      if (email) updates.email = email;
      if (password) updates.password = password;

      const { data, error } = await client.auth.admin.updateUserById(userId, updates);

      if (error) {
        await logger.logError('update_user', new Error(error.message), { userId });
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      await logger.logAuthAction('update_user', userId, updates);

      return json<ApiResponse<AuthUser>>({
        success: true,
        data: {
          id: data.user.id,
          email: data.user.email || '',
          emailConfirmed: data.user.email_confirmed_at !== null,
          createdAt: data.user.created_at,
          lastSignIn: data.user.last_sign_in_at || undefined,
        },
        message: 'User updated successfully',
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
