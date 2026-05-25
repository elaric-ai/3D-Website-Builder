/**
 * TinyFish Query Testing Script
 * Tests real queries to verify web research functionality
 * 
 * Usage: node scripts/test-tinyfish-queries.js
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

console.log('\n🧪 TinyFish Query Testing\n');
console.log('================================\n');

// Test queries
const testQueries = [
  {
    name: 'Latest Version Query',
    query: 'What is the latest version of Next.js?',
    url: 'https://nextjs.org',
    shouldTrigger: true,
  },
  {
    name: 'Pricing Query',
    query: 'Show me current pricing for Vercel Pro',
    url: 'https://vercel.com/pricing',
    shouldTrigger: true,
  },
  {
    name: 'How-to Query',
    query: 'How to install Tailwind CSS in React?',
    url: 'https://tailwindcss.com',
    shouldTrigger: true,
  },
  {
    name: 'Documentation Query',
    query: 'Find documentation for Supabase authentication',
    url: 'https://supabase.com/docs',
    shouldTrigger: true,
  },
];

async function testQuery(testCase, index) {
  console.log(`\n${index + 1}. Testing: ${testCase.name}`);
  console.log(`   Query: "${testCase.query}"`);
  console.log(`   Target URL: ${testCase.url}`);
  console.log(`   Should trigger research: ${testCase.shouldTrigger ? 'YES' : 'NO'}`);
  console.log('   ---');

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const startTime = Date.now();

    const response = await fetch(`${TINYFISH_BASE_URL}/v1/automation/run-sse`, {
      method: 'POST',
      headers: {
        'X-API-Key': TINYFISH_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: testCase.url,
        goal: `Research and extract up-to-date structured information about: ${testCase.query}. Return comprehensive JSON with relevant data, links, and key findings.`,
        proxy_config: { enabled: false },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log(`   ❌ API Error: ${response.status} ${response.statusText}`);
      return false;
    }

    console.log('   ✅ Request sent successfully');
    
    // Read response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let foundData = false;
    let resultData = null;

    for (let i = 0; i < 50; i++) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'PROGRESS' && !foundData) {
              console.log('   📊 Receiving data...');
              foundData = true;
            }
            
            if (data.type === 'COMPLETE') {
              const duration = Date.now() - startTime;
              console.log(`   ✅ Research completed in ${duration}ms`);
              
              if (data.resultJson) {
                resultData = data.resultJson;
                const dataSize = JSON.stringify(resultData).length;
                console.log(`   📦 Data size: ${dataSize} characters`);
                console.log(`   📝 Data preview: ${JSON.stringify(resultData).substring(0, 150)}...`);
              }
              
              reader.cancel();
              return true;
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    reader.cancel();
    
    if (foundData) {
      console.log('   ✅ Test passed - received data');
      return true;
    } else {
      console.log('   ⚠️  No data received');
      return false;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('   ⏱️  Timeout (30s)');
    } else {
      console.log('   ❌ Error:', error.message);
    }
    return false;
  }
}

async function runTests() {
  console.log('Running tests on real queries...\n');
  
  let passed = 0;
  let failed = 0;

  for (let i = 0; i < testQueries.length; i++) {
    const result = await testQuery(testQueries[i], i);
    if (result) {
      passed++;
    } else {
      failed++;
    }
    
    // Wait a bit between requests
    if (i < testQueries.length - 1) {
      console.log('\n   ⏳ Waiting 2 seconds before next test...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  console.log('\n================================');
  console.log('📊 Test Results:');
  console.log(`   ✅ Passed: ${passed}/${testQueries.length}`);
  console.log(`   ❌ Failed: ${failed}/${testQueries.length}`);
  console.log('================================\n');

  if (passed === testQueries.length) {
    console.log('🎉 All tests passed!');
    console.log('✅ TinyFish is working perfectly with real queries');
    console.log('\n💡 Next step: Test in the browser with Autonomous Mode toggle\n');
    process.exit(0);
  } else {
    console.log('⚠️  Some tests failed');
    console.log('💡 This might be normal - TinyFish can be slow or rate-limited');
    console.log('💡 Try testing in the browser instead\n');
    process.exit(1);
  }
}

// Check API key first
if (!TINYFISH_API_KEY) {
  console.log('❌ TINYFISH_API_KEY not found in .env.local');
  process.exit(1);
}

console.log('✅ API Key found');
console.log('✅ Base URL:', TINYFISH_BASE_URL);
console.log('\n🚀 Starting query tests...');

runTests();
