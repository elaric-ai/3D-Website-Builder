/**
 * API Route: Increment Template View Count
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { templateId } = await request.json();
    
    if (!templateId) {
      return json({ error: 'Template ID is required' }, { status: 400 });
    }
    
    const supabase = createPlatformAdminClient(context.cloudflare.env);
    
    // Increment view count
    const { error } = await supabase.rpc('increment_template_view', {
      template_id: templateId,
    });
    
    if (error) {
      // Fallback to manual increment if RPC doesn't exist
      const { data: template } = await supabase
        .from('templates')
        .select('view_count')
        .eq('id', templateId)
        .single();
      
      if (template) {
        await supabase
          .from('templates')
          .update({ view_count: (template.view_count || 0) + 1 })
          .eq('id', templateId);
      }
    }
    
    return json({ success: true });
    
  } catch (error) {
    console.error('[TEMPLATES] View increment error:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
}
