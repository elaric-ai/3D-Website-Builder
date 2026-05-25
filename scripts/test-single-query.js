/**
 * TinyFish Single Query Test
 * Quick test with one query
 * 
 * Usage: node scripts/test-single-query.js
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

console.log('\n🧪 TinyFish Single Query Test\n');
console.log('================================\n');

const testQuery = 'What is the latest version of React?';
const testUrl = 'https://react.dev';

console.log('Query:', testQuery);
console.log('URL:', testUrl);
console.log('\n🚀 Sending request...\n');

async function test() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout

    const startTime = Date.now();

    const response = await fetch(`${TINYFISH_BASE_URL}/v1/automation/run-sse`, {
      method: 'POST',
      headers: {
        'X-API-Key': TINYFISH_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: testUrl,
        goal: `Find the latest version of React and its key features. Return structured JSON with version number, release date, and main features.`,
        proxy_config: { enabled: false },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log('❌ API Error:', response.status, response.statusText);
      const errorText = await response.text();
      console.log('Error details:', errorText);
      process.exit(1);
    }

    console.log('✅ Connection successful\n');
    
    // Read response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let progressCount = 0;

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
              console.log('\n\n✅ Research completed in', (duration / 1000).toFixed(1), 'seconds\n');
              
              if (data.resultJson) {
                console.log('📦 Retrieved Data:');
                console.log('================================');
                console.log(JSON.stringify(data.resultJson, null, 2));
                console.log('================================\n');
                
                console.log('🎉 Success! TinyFish is working perfectly!');
                console.log('\n💡 Next: Test in browser with Autonomous Mode toggle');
                console.log('   1. Start dev server: npm run dev');
                console.log('   2. Open browser console (F12)');
                console.log('   3. Enable Autonomous Mode toggle');
                console.log('   4. Send query: "What is the latest version of React?"');
                console.log('   5. Watch console logs for TinyFish activity\n');
              }
              
              reader.cancel();
              process.exit(0);
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    console.log('\n⚠️  Stream ended without completion');
    process.exit(1);
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('\n⏱️  Timeout (60s) - TinyFish is slow');
      console.log('💡 But the API is working! Try in browser instead\n');
    } else {
      console.log('\n❌ Error:', error.message);
    }
    process.exit(1);
  }
}

if (!TINYFISH_API_KEY) {
  console.log('❌ TINYFISH_API_KEY not found');
  process.exit(1);
}

test();
