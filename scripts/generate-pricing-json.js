#!/usr/bin/env node

/**
 * Generate MODEL_PRICING_JSON for .env files
 * 
 * Usage:
 *   node scripts/generate-pricing-json.js
 * 
 * This script converts a readable pricing config into minified JSON
 * for use in environment variables.
 */

// Define your pricing here (easier to read and maintain)
const modelPricing = {
  // Anthropic Claude Models
  'anthropic/claude-3-haiku': {
    inputCostPerMillion: 0.25,
    outputCostPerMillion: 1.25,
  },
  'anthropic/claude-3.5-haiku': {
    inputCostPerMillion: 0.80,
    outputCostPerMillion: 4.00,
  },
  'anthropic/claude-3-sonnet': {
    inputCostPerMillion: 3.00,
    outputCostPerMillion: 15.00,
  },
  'anthropic/claude-3.5-sonnet': {
    inputCostPerMillion: 3.00,
    outputCostPerMillion: 15.00,
  },
  'anthropic/claude-3-opus': {
    inputCostPerMillion: 15.00,
    outputCostPerMillion: 75.00,
  },
  
  // OpenAI GPT Models
  'openai/gpt-4o': {
    inputCostPerMillion: 2.50,
    outputCostPerMillion: 10.00,
  },
  'openai/gpt-4o-mini': {
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.60,
  },
  'openai/gpt-4-turbo': {
    inputCostPerMillion: 10.00,
    outputCostPerMillion: 30.00,
  },
  'openai/gpt-3.5-turbo': {
    inputCostPerMillion: 0.50,
    outputCostPerMillion: 1.50,
  },
  
  // Google Gemini Models
  'google/gemini-pro': {
    inputCostPerMillion: 0.50,
    outputCostPerMillion: 1.50,
  },
  'google/gemini-pro-1.5': {
    inputCostPerMillion: 1.25,
    outputCostPerMillion: 5.00,
  },
  
  // Meta Llama Models
  'meta-llama/llama-3.1-70b-instruct': {
    inputCostPerMillion: 0.52,
    outputCostPerMillion: 0.75,
  },
  'meta-llama/llama-3.1-405b-instruct': {
    inputCostPerMillion: 2.70,
    outputCostPerMillion: 2.70,
  },
  
  // Moonshot AI Models
  'moonshotai/kimi-k2.5': {
    inputCostPerMillion: 0.45,
    outputCostPerMillion: 2.25,
  },
};

// Generate minified JSON
const minified = JSON.stringify(modelPricing);

// Generate pretty JSON for documentation
const pretty = JSON.stringify(modelPricing, null, 2);

console.log('='.repeat(80));
console.log('MODEL PRICING CONFIGURATION');
console.log('='.repeat(80));
console.log('');
console.log('Total models configured:', Object.keys(modelPricing).length);
console.log('');
console.log('='.repeat(80));
console.log('MINIFIED JSON (for .env files):');
console.log('='.repeat(80));
console.log('');
console.log('MODEL_PRICING_JSON=' + minified);
console.log('');
console.log('='.repeat(80));
console.log('PRETTY JSON (for documentation):');
console.log('='.repeat(80));
console.log('');
console.log(pretty);
console.log('');
console.log('='.repeat(80));
console.log('USAGE:');
console.log('='.repeat(80));
console.log('');
console.log('1. Copy the minified JSON above');
console.log('2. Add to .env.local or .dev.vars:');
console.log('   MODEL_PRICING_JSON=<paste here>');
console.log('');
console.log('3. For production (Cloudflare Workers):');
console.log('   - Go to Dashboard → Workers → Settings → Variables');
console.log('   - Add MODEL_PRICING_JSON with the minified value');
console.log('');
console.log('='.repeat(80));
