#!/usr/bin/env node

/**
 * Test Credit Pricing Configuration
 * 
 * This script tests if environment variables are being read correctly
 */

// Load environment variables
require('dotenv').config({ path: '.env.local' });

console.log('='.repeat(80));
console.log('TESTING CREDIT PRICING CONFIGURATION');
console.log('='.repeat(80));
console.log('');

// Check if environment variables are set
console.log('1. Environment Variables:');
console.log('   PROFIT_MARGIN:', process.env.PROFIT_MARGIN || 'NOT SET');
console.log('   DEFAULT_INPUT_COST:', process.env.DEFAULT_INPUT_COST || 'NOT SET');
console.log('   DEFAULT_OUTPUT_COST:', process.env.DEFAULT_OUTPUT_COST || 'NOT SET');
console.log('   MODEL_PRICING_JSON:', process.env.MODEL_PRICING_JSON ? 'SET (' + process.env.MODEL_PRICING_JSON.length + ' chars)' : 'NOT SET');
console.log('');

// Try to parse MODEL_PRICING_JSON
if (process.env.MODEL_PRICING_JSON) {
  console.log('2. Parsing MODEL_PRICING_JSON:');
  try {
    const pricing = JSON.parse(process.env.MODEL_PRICING_JSON);
    console.log('   ✅ Valid JSON');
    console.log('   Models configured:', Object.keys(pricing).length);
    console.log('');
    console.log('   Models:');
    Object.keys(pricing).forEach(model => {
      console.log(`   - ${model}`);
      console.log(`     Input: $${pricing[model].inputCostPerMillion}/1M tokens`);
      console.log(`     Output: $${pricing[model].outputCostPerMillion}/1M tokens`);
    });
  } catch (error) {
    console.log('   ❌ Invalid JSON:', error.message);
  }
} else {
  console.log('2. MODEL_PRICING_JSON not set - will use fallback pricing');
}

console.log('');
console.log('='.repeat(80));
console.log('TEST COMPLETE');
console.log('='.repeat(80));
console.log('');
console.log('Next steps:');
console.log('1. If variables are NOT SET, check .env.local file');
console.log('2. If variables are SET, restart your dev server to apply changes');
console.log('3. Make a chat request and check logs for [CREDITS] messages');
console.log('');
