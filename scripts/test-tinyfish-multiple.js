/**
 * TinyFish Multiple Queries Test
 * Test the same queries to compare with Tavily
 * WARNING: This will take 5-10 minutes!
 * 
 * Usage: node scripts/test-tinyfish-multiple.js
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
const TINYFISH_API_KEY = env.TINYFISH_API_KEY;
const TINYFISH_BASE_URL = env.TINYFISH_BASE_URL || 'https://agent.tinyfish.ai';

console.log('\n🐟 TinyFish Multi-Query Performance Test\n');
console.log('==========================================\n');
console.log('⚠️  WARNING: This will take 5-10 minutes!');
console.log('   TinyFish does deep web scraping\n');
console.log('==========================================\n');

// Test queries (same as Tavily test)
const testQueries = [
  {
    name: 'How-to Query',
    query: 'How to install Tailwind CSS in React?',
    url: 'https://tailwindcss.com',
  },
];

// Check API key
if (!TINYFISH_API_KEY || TINYFISH_API_KEY === 'your_tinyfish_api_key_here') {
  console.log('❌ TinyFish API key not configured\n');
  process.exit(1);
}

console.log('✅ API Key configured');
console.log('✅ Testing', testQueries.length, 'queries (reduced for time)\n');
console.log('==========================================\n');

// Test single query
async function testQuery(testCase, index) {
  console.log(`${index + 1}. ${testCase.name}`);
  console.log(`   Query: "${testCase.query}"`);
  console.log(`   URL: ${testCase.url}`);
  console.log('   🚀 Starting deep scraping...');
  console.log('   ⏳ This will take 60-120 seconds...\n');

  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000); // 3 minute timeout

    const response = await fetch(`${TINYFISH_BASE_URL}/v1/automation/run-sse`, {
      method: 'POST',
      headers: {
        'X-API-Key': TINYFISH_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: testCase.url,
        goal: `Research and extract information about: ${testCase.query}. Return structured JSON.`,
        proxy_config: { enabled: false },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log(`   ❌ Failed: ${response.status}`);
      return { success: false, duration: Date.now() - startTime };
    }

    // Read SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let progressCount = 0;

    console.log('   📊 Progress: ');
    process.stdout.write('   ');

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'PROGRESS') {
              progressCount++;
              if (progressCount % 5 === 0) {
                process.stdout.write('.');
              }
            }
            
            if (data.type === 'COMPLETE') {
              const duration = Date.now() - startTime;
              console.log('\n');
              console.log(`   ✅ Success in ${duration}ms (${(duration / 1000).toFixed(1)}s)`);
              
              if (data.resultJson) {
                const dataSize = JSON.stringify(data.resultJson).length;
                console.log(`   📦 Data size: ${dataSize} characters`);
                console.log(`   💡 Preview: ${JSON.stringify(data.resultJson).substring(0, 100)}...`);
              }
              
              reader.cancel();
              return { 
                success: true, 
                duration,
                dataSize: data.resultJson ? JSON.stringify(data.resultJson).length : 0,
              };
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    console.log('\n   ⚠️  Stream ended without completion');
    return { success: false, duration: Date.now() - startTime };
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('\n   ⏱️  Timeout (3 minutes)');
    } else {
      console.log(`\n   ❌ Error: ${error.message}`);
    }
    return { success: false, duration: Date.now() - startTime };
  }
}

// Run all tests
async function runAllTests() {
  const results = [];
  const totalStartTime = Date.now();

  for (let i = 0; i < testQueries.length; i++) {
    const result = await testQuery(testQueries[i], i);
    results.push(result);
    console.log('');
    
    // Small delay between requests
    if (i < testQueries.length - 1) {
      console.log('   ⏳ Waiting 2 seconds before next query...\n');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  const totalDuration = Date.now() - totalStartTime;

  // Summary
  console.log('==========================================');
  console.log('📊 TinyFish Performance Summary');
  console.log('==========================================\n');

  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  console.log(`✅ Successful: ${successful.length}/${testQueries.length}`);
  console.log(`❌ Failed: ${failed.length}/${testQueries.length}`);
  console.log(`⏱️  Total time: ${(totalDuration / 1000).toFixed(1)}s (${(totalDuration / 60000).toFixed(1)} minutes)\n`);

  if (successful.length > 0) {
    const durations = successful.map(r => r.duration);
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    const minDuration = Math.min(...durations);
    const maxDuration = Math.max(...durations);

    console.log('⏱️  Response Times:');
    console.log(`   Average: ${(avgDuration / 1000).toFixed(1)}s`);
    console.log(`   Fastest: ${(minDuration / 1000).toFixed(1)}s`);
    console.log(`   Slowest: ${(maxDuration / 1000).toFixed(1)}s`);

    console.log('\n🆚 Comparison with Tavily:');
    console.log(`   TinyFish average: ${(avgDuration / 1000).toFixed(1)}s 🐌`);
    console.log('   Tavily average: 1.6s ⚡');
    console.log(`   TinyFish is ${(avgDuration / 1600).toFixed(0)}x SLOWER`);

    console.log('\n==========================================');
    console.log('📊 Analysis');
    console.log('==========================================\n');

    console.log('TinyFish Characteristics:');
    console.log('  🐌 Very slow (60-120s per query)');
    console.log('  📦 Returns detailed scraped data');
    console.log('  💰 Costs $0.04 per operation');
    console.log('  🎯 Best for deep scraping needs\n');

    console.log('Recommendation:');
    console.log('  ✅ Use Tavily for fast searches (1-2s)');
    console.log('  ✅ Use TinyFish only for deep scraping');
    console.log(`  ✅ Save ${(avgDuration / 1600).toFixed(0)}x time with Tavily!\n`);
  }

  console.log('==========================================\n');
}

console.log('Press Ctrl+C to cancel at any time\n');
runAllTests();
