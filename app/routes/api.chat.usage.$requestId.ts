/**
 * API Route to Get Usage Data for a Request
 * GET /api/chat/usage/:requestId
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

// Import the usage data store from api.chat.ts
// Note: This is a workaround - in production, use KV storage or database
declare global {
  var usageDataStore: Map<string, any>;
}

export async function loader({ params }: LoaderFunctionArgs) {
  const { requestId } = params;
  
  console.log('[USAGE-API] Received request for usage data, requestId:', requestId);
  
  if (!requestId) {
    console.log('[USAGE-API] No request ID provided');
    return json({ error: 'Request ID required' }, { status: 400 });
  }
  
  // Access the global usage data store
  console.log('[USAGE-API] Checking global store...');
  console.log('[USAGE-API] Global store exists:', !!global.usageDataStore);
  console.log('[USAGE-API] Store size:', global.usageDataStore?.size);
  
  const usageData = global.usageDataStore?.get(requestId);
  
  console.log('[USAGE-API] Usage data found:', !!usageData);
  console.log('[USAGE-API] Usage data:', usageData);
  
  if (!usageData) {
    console.log('[USAGE-API] Usage data not found or expired for requestId:', requestId);
    return json({ error: 'Usage data not found or expired' }, { status: 404 });
  }
  
  console.log('[USAGE-API] Returning usage data');
  return json({ usageData });
}
