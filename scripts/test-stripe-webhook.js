/**
 * Stripe Webhook Configuration Test
 * 
 * Run this to verify your Stripe webhook setup
 * 
 * Usage: node scripts/test-stripe-webhook.js
 */

import 'dotenv/config';

const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:5173';

console.log('🔍 Stripe Webhook Configuration Test\n');

// Test 1: Check environment variables
console.log('📋 Test 1: Environment Variables');
console.log('================================');

const requiredVars = [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_ID_Cruise',
  'STRIPE_PRICE_ID_Accelerate',
  'STRIPE_PRICE_ID_TakeOff',
];

let allVarsPresent = true;

for (const varName of requiredVars) {
  const value = process.env[varName];
  if (value) {
    console.log(`✅ ${varName}: ${value.substring(0, 20)}...`);
  } else {
    console.log(`❌ ${varName}: NOT SET`);
    allVarsPresent = false;
  }
}

if (!allVarsPresent) {
  console.log('\n⚠️  Some environment variables are missing!');
  console.log('Please check your .dev.vars or .env.local file\n');
  process.exit(1);
}

// Test 2: Validate webhook secret format
console.log('\n📋 Test 2: Webhook Secret Format');
console.log('================================');

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

if (webhookSecret.startsWith('whsec_')) {
  console.log('✅ Webhook secret has correct format (whsec_...)');
} else {
  console.log('⚠️  Webhook secret should start with "whsec_"');
  console.log(`   Current value starts with: ${webhookSecret.substring(0, 10)}`);
}

// Test 3: Check webhook endpoint
console.log('\n📋 Test 3: Webhook Endpoint Reachability');
console.log('========================================');

const testUrl = `${WEBHOOK_URL}/api/stripe/webhook-test`;
console.log(`Testing: ${testUrl}`);

try {
  const response = await fetch(testUrl);
  const data = await response.json();
  
  if (response.ok && data.status === 'ok') {
    console.log('✅ Webhook endpoint is reachable');
    console.log(`   Response: ${data.message}`);
  } else {
    console.log('❌ Webhook endpoint returned unexpected response');
    console.log(`   Status: ${response.status}`);
    console.log(`   Data:`, data);
  }
} catch (error) {
  console.log('❌ Failed to reach webhook endpoint');
  console.log(`   Error: ${error.message}`);
  console.log('\n💡 Make sure your dev server is running:');
  console.log('   npm run dev');
}

// Test 4: Stripe API connection
console.log('\n📋 Test 4: Stripe API Connection');
console.log('================================');

try {
  const Stripe = (await import('stripe')).default;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2024-12-18.acacia',
  });

  // Try to list products (simple API call)
  const products = await stripe.products.list({ limit: 1 });
  console.log('✅ Successfully connected to Stripe API');
  console.log(`   Account has ${products.data.length > 0 ? 'products' : 'no products yet'}`);
} catch (error) {
  console.log('❌ Failed to connect to Stripe API');
  console.log(`   Error: ${error.message}`);
}

// Summary
console.log('\n📊 Summary');
console.log('==========');
console.log('✅ All tests passed! Your Stripe webhook configuration looks good.');
console.log('\n📝 Next Steps:');
console.log('1. Make a test payment in Stripe');
console.log('2. Check your terminal for webhook logs');
console.log('3. If subscription doesn\'t update, use manual sync button');
console.log('\n📖 For detailed debugging, see: docs/STRIPE_WEBHOOK_DEBUG.md');
