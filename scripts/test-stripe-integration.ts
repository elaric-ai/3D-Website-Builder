/**
 * Stripe Integration Test Script
 * 
 * Run this to verify Stripe configuration
 * Usage: tsx scripts/test-stripe-integration.ts
 */

import Stripe from 'stripe';

// Load environment variables
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_PRICE_ID_Cruise = process.env.STRIPE_PRICE_ID_Cruise || '';
const STRIPE_PRICE_ID_Accelerate = process.env.STRIPE_PRICE_ID_Accelerate || '';
const STRIPE_PRICE_ID_TakeOff = process.env.STRIPE_PRICE_ID_TakeOff || '';

console.log('🔍 Testing Stripe Integration...\n');

// Test 1: Verify API Key
console.log('1️⃣ Verifying Stripe API Key...');
if (!STRIPE_SECRET_KEY) {
  console.error('❌ STRIPE_SECRET_KEY not found in environment');
  process.exit(1);
}
console.log('✅ Stripe API Key found');

// Test 2: Initialize Stripe Client
console.log('\n2️⃣ Initializing Stripe Client...');
let stripe: Stripe;
try {
  stripe = new Stripe(STRIPE_SECRET_KEY, {
    apiVersion: '2024-12-18.acacia',
  });
  console.log('✅ Stripe Client initialized');
} catch (error) {
  console.error('❌ Failed to initialize Stripe:', error);
  process.exit(1);
}

// Test 3: Verify Price IDs
console.log('\n3️⃣ Verifying Price IDs...');
const priceIds = {
  cruise: STRIPE_PRICE_ID_Cruise,
  accelerate: STRIPE_PRICE_ID_Accelerate,
  takeoff: STRIPE_PRICE_ID_TakeOff,
};

for (const [plan, priceId] of Object.entries(priceIds)) {
  if (!priceId) {
    console.error(`❌ STRIPE_PRICE_ID_${plan.charAt(0).toUpperCase() + plan.slice(1)} not found`);
    continue;
  }

  try {
    const price = await stripe.prices.retrieve(priceId);
    const amount = price.unit_amount ? price.unit_amount / 100 : 0;
    const interval = price.recurring?.interval || 'one-time';
    console.log(`✅ ${plan.toUpperCase()}: $${amount}/${interval} (${priceId})`);
  } catch (error) {
    console.error(`❌ Failed to retrieve price for ${plan}:`, error);
  }
}

// Test 4: List Products
console.log('\n4️⃣ Listing Stripe Products...');
try {
  const products = await stripe.products.list({ limit: 10 });
  console.log(`✅ Found ${products.data.length} products:`);
  products.data.forEach(product => {
    console.log(`   - ${product.name} (${product.id})`);
  });
} catch (error) {
  console.error('❌ Failed to list products:', error);
}

// Test 5: Check Webhook Endpoints
console.log('\n5️⃣ Checking Webhook Endpoints...');
try {
  const endpoints = await stripe.webhookEndpoints.list({ limit: 10 });
  console.log(`✅ Found ${endpoints.data.length} webhook endpoints:`);
  endpoints.data.forEach(endpoint => {
    console.log(`   - ${endpoint.url}`);
    console.log(`     Events: ${endpoint.enabled_events.join(', ')}`);
    console.log(`     Status: ${endpoint.status}`);
  });
  
  if (endpoints.data.length === 0) {
    console.log('⚠️  No webhook endpoints configured. See docs/STRIPE_INTEGRATION.md for setup instructions.');
  }
} catch (error) {
  console.error('❌ Failed to list webhook endpoints:', error);
}

console.log('\n✨ Stripe Integration Test Complete!\n');
console.log('📚 For full setup instructions, see: docs/STRIPE_INTEGRATION.md');
console.log('📋 For setup checklist, see: scripts/setup-stripe.md\n');
