/**
 * API Route to Get Usage Analytics
 * GET /api/usage/analytics
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
  
  try {
    // Get current user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    const days = parseInt(url.searchParams.get('days') || '30', 10);
    
    const supabase = createPlatformAdminClient();
    
    // Get usage analytics from the view
    let query = supabase
      .from('chat_usage_analytics')
      .select('*')
      .eq('user_id', user.id)
      .gte('date', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
      .order('date', { ascending: false });
    
    if (projectId) {
      query = query.eq('project_id', projectId);
    }
    
    const { data: analytics, error: analyticsError } = await query;
    
    if (analyticsError) {
      console.error('[USAGE-ANALYTICS] Error fetching analytics:', analyticsError);
      return json({ error: 'Failed to fetch analytics' }, { status: 500 });
    }
    
    // Get total usage summary
    const { data: summary, error: summaryError } = await supabase
      .from('chat_messages')
      .select('total_tokens, cost_usd, model_used')
      .eq('user_id', user.id)
      .eq('role', 'assistant')
      .not('total_tokens', 'is', null);
    
    if (summaryError) {
      console.error('[USAGE-ANALYTICS] Error fetching summary:', summaryError);
    }
    
    // Calculate totals
    const totals = (summary || []).reduce((acc, msg) => {
      acc.totalTokens += msg.total_tokens || 0;
      acc.totalCost += msg.cost_usd || 0;
      acc.messageCount += 1;
      
      if (msg.model_used) {
        acc.modelUsage[msg.model_used] = (acc.modelUsage[msg.model_used] || 0) + 1;
      }
      
      return acc;
    }, {
      totalTokens: 0,
      totalCost: 0,
      messageCount: 0,
      modelUsage: {} as Record<string, number>,
    });
    
    return json({
      analytics: analytics || [],
      summary: totals,
    });
  } catch (error) {
    console.error('[USAGE-ANALYTICS] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}
