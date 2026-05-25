/**
 * Stripe Client Configuration
 * 
 * Handles Stripe SDK initialization and configuration
 */

import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

/**
 * Get Stripe client instance (singleton)
 */
export function getStripeClient(env?: Record<string, string>): Stripe {
  if (stripeInstance) {
    return stripeInstance;
  }

  const secretKey = env?.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }

  stripeInstance = new Stripe(secretKey, {
    apiVersion: '2024-12-18.acacia',
    typescript: true,
  });

  console.log('[STRIPE] Client initialized');
  return stripeInstance;
}

/**
 * Get Stripe publishable key for client-side
 */
export function getStripePublishableKey(env?: Record<string, string>): string {
  const key = env?.VITE_STRIPE_PUBLISHABLE_KEY || process.env.VITE_STRIPE_PUBLISHABLE_KEY;

  if (!key) {
    throw new Error('VITE_STRIPE_PUBLISHABLE_KEY is not configured');
  }

  return key;
}

/**
 * Get Stripe webhook secret
 */
export function getStripeWebhookSecret(env?: Record<string, string>): string {
  const secret = env?.STRIPE_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
  }

  return secret;
}

/**
 * Get Stripe Price IDs for subscription plans
 */
export function getStripePriceIds(env?: Record<string, string>): Record<string, string> {
  return {
    cruise: env?.STRIPE_PRICE_ID_Cruise || process.env.STRIPE_PRICE_ID_Cruise || '',
    accelerate: env?.STRIPE_PRICE_ID_Accelerate || process.env.STRIPE_PRICE_ID_Accelerate || '',
    takeoff: env?.STRIPE_PRICE_ID_TakeOff || process.env.STRIPE_PRICE_ID_TakeOff || '',
  };
}
