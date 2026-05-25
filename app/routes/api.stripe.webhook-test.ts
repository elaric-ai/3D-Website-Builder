/**
 * Stripe Webhook Test Endpoint
 * GET /api/stripe/webhook-test
 * 
 * Simple endpoint to verify webhook URL is reachable
 */

import type { LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request }: LoaderFunctionArgs) {
  console.log('[STRIPE-WEBHOOK-TEST] Test endpoint hit!');
  console.log('[STRIPE-WEBHOOK-TEST] Request URL:', request.url);
  console.log('[STRIPE-WEBHOOK-TEST] Request method:', request.method);
  
  return new Response(
    JSON.stringify({
      status: 'ok',
      message: 'Stripe webhook endpoint is reachable',
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );
}

export async function action({ request }: LoaderFunctionArgs) {
  console.log('[STRIPE-WEBHOOK-TEST] POST request received!');
  console.log('[STRIPE-WEBHOOK-TEST] Headers:', Object.fromEntries(request.headers.entries()));
  
  const body = await request.text();
  console.log('[STRIPE-WEBHOOK-TEST] Body length:', body.length);
  console.log('[STRIPE-WEBHOOK-TEST] Body preview:', body.substring(0, 200));
  
  return new Response(
    JSON.stringify({
      status: 'ok',
      message: 'Webhook test POST received',
      bodyLength: body.length,
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );
}
