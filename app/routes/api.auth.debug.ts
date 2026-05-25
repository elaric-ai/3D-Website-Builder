/**
 * Debug endpoint to log auth attempts
 */
import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request }: ActionFunctionArgs) {
  try {
    const body = await request.json();
    const { step, data } = body;
    
    console.log('='.repeat(60));
    console.log(`[AUTH-DEBUG] ${step}`);
    console.log('[AUTH-DEBUG] Data:', JSON.stringify(data, null, 2));
    console.log('='.repeat(60));
    
    return json({ success: true });
  } catch (error) {
    console.error('[AUTH-DEBUG] Error:', error);
    return json({ success: false });
  }
}
