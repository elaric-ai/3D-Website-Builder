/**
 * Tavily API Quick Test
 * Test Tavily performance only (fast!)
 * 
 * Usage: node scripts/test-tavily-only.js
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Simple .env parser
function loadEnv(path) {
  try {
    const content = readFileSync(path, 'utf-8');
    const env = {};
    content.split('\n').forEach(line => {
      const match = line.match(/^([^#=]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        const value = match[2].trim();
        env[key] = value;
      }
    });
    return env;
  } catch (error) {
    return {};
  }
}

// Load environment variables
const env = loadEnv(join(__dirname, '..', '.env.local'));
const TAVILY_API_KEY = env.TAVILY_API_KEY;

console.log('\n⚡ Tavily API Performance Test\n');
console.log('================================\n');

// Check API key
console.log('1. Checking API Key...');
if (!TAVILY_API_KEY || TAVILY_API_KEY === 'your_tavily_api_key_here') {
  console.log('   ❌ Tavily API key not configured');
  console.log('\n   💡 To get started:');
  console.log('      1. Visit: https://tavily.com');
  console.log('      2. Sign up (FREE - 1000 searches/month)');
  console.log('      3. Copy your API key');
  console.log('      4. Add to .env.local:');
  console.log('         TAVILY_API_KEY=tvly-your-key-here');
  console.log('      5. Run this test again\n');
  process.exit(1);
}

console.log('   ✅ API Key found:', TAVILY_API_KEY.substring(0, 15) + '...\n');

// Test query
const testQuery = 'What is the latest version of React?';

console.log('2. Testing Search Speed...');
console.log('   Query:', testQuery);
console.log('   🚀 Sending request...\n');

const startTime = Date.now();

async function test() {
  try {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: TAVILY_API_KEY,
        query: testQuery,
        search_depth: 'basic',
        max_results: 5,
        include_answer: true,
        include_raw_content: false,
      }),
    });

    const duration = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      console.log('   ❌ API Error:', response.status, response.statusText);
      console.log('   📄 Details:', errorText.substring(0, 300));
      
      if (response.status === 401) {
        console.log('\n   💡 API key might be invalid');
        console.log('      Check your key at: https://tavily.com');
      }
      
      process.exit(1);
    }

    const data = await response.json();

    console.log('   ✅ Success!\n');
    console.log('================================');
    console.log('⏱️  Response Time:', duration, 'ms', `(${(duration / 1000).toFixed(2)}s)`);
    console.log('================================\n');

    console.log('3. Results:\n');
    console.log('   📊 Found:', data.results?.length || 0, 'results');
    
    if (data.answer) {
      console.log('\n   💡 AI Answer:');
      console.log('   ─────────────────────────────────');
      console.log('   ' + data.answer);
      console.log('   ─────────────────────────────────');
    }

    if (data.results && data.results.length > 0) {
      console.log('\n   📚 Top Sources:\n');
      data.results.slice(0, 3).forEach((result, i) => {
        console.log(`   ${i + 1}. ${result.title}`);
        console.log(`      URL: ${result.url}`);
        console.log(`      Relevance: ${(result.score * 100).toFixed(0)}%`);
        console.log(`      Content: ${result.content.substring(0, 100)}...`);
        console.log('');
      });
    }

    console.log('================================');
    console.log('🎉 Tavily is working perfectly!');
    console.log('================================\n');

    console.log('💡 Performance Analysis:\n');
    
    if (duration < 3000) {
      console.log('   ⚡ EXCELLENT! Response in under 3 seconds');
      console.log('   ✅ Perfect for real-time chat responses');
    } else if (duration < 5000) {
      console.log('   ✅ GOOD! Response in under 5 seconds');
      console.log('   ✅ Acceptable for chat responses');
    } else {
      console.log('   ⚠️  Slower than expected (>5s)');
      console.log('   💡 This might be network latency');
    }

    console.log('\n   📊 Comparison:');
    console.log(`      Tavily: ${(duration / 1000).toFixed(1)}s ⚡`);
    console.log('      TinyFish: 60-120s 🐌');
    console.log(`      Speedup: ${(90000 / duration).toFixed(0)}x faster!`);

    console.log('\n================================');
    console.log('✅ Ready to use in your app!');
    console.log('================================\n');

    console.log('Next steps:');
    console.log('  1. Restart your dev server: npm run dev');
    console.log('  2. Enable Autonomous Mode toggle');
    console.log('  3. Ask: "What is the latest version of React?"');
    console.log('  4. Get response in 2-3 seconds! ⚡\n');

    process.exit(0);
  } catch (error) {
    console.log('   ❌ Error:', error.message);
    
    if (error.message.includes('fetch')) {
      console.log('\n   💡 Network error - check your internet connection');
    }
    
    process.exit(1);
  }
}

test();
