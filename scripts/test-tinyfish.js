/**
 * TinyFish Configuration Test Script
 * Run this to verify your TinyFish setup
 * 
 * Usage: node scripts/test-tinyfish.js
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

console.log('\n🔍 TinyFish Configuration Test\n');
console.log('================================\n');

// Check 1: API Key
console.log('1. Checking API Key...');
if (!TINYFISH_API_KEY) {
  console.log('   ❌ TINYFISH_API_KEY not found in .env.local');
  console.log('   💡 Add: TINYFISH_API_KEY=your_key_here');
  process.exit(1);
}

if (TINYFISH_API_KEY === 'your_tinyfish_api_key_here') {
  console.log('   ❌ TINYFISH_API_KEY is placeholder value');
  console.log('   💡 Replace with your actual API key');
  process.exit(1);
}

console.log('   ✅ API Key found:', TINYFISH_API_KEY.substring(0, 20) + '...');

// Check 2: Base URL
console.log('\n2. Checking Base URL...');
console.log('   ✅ Base URL:', TINYFISH_BASE_URL);

// Check 3: Test API Connection
console.log('\n3. Testing API Connection...');
console.log('   🚀 Sending test request to TinyFish...');

const testRequest = async () => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const response = await fetch(`${TINYFISH_BASE_URL}/v1/automation/run-sse`, {
      method: 'POST',
      headers: {
        'X-API-Key': TINYFISH_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: 'https://www.npmjs.com', // TinyFish requires a URL
        goal: 'Test connection - return a simple JSON with status: ok',
        proxy_config: { enabled: false },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log('   ❌ API Error:', response.status, response.statusText);
      
      // Try to read error details
      try {
        const errorText = await response.text();
        console.log('   📄 Error details:', errorText.substring(0, 500));
      } catch (e) {
        console.log('   📄 Could not read error details');
      }
      
      console.log('\n   💡 Possible issues:');
      console.log('      - API key might be invalid or expired');
      console.log('      - TinyFish service might be down');
      console.log('      - Request format might have changed');
      console.log('\n   🔍 Try testing in the browser instead:');
      console.log('      1. Start dev server: npm run dev');
      console.log('      2. Open browser console (F12)');
      console.log('      3. Enable Autonomous Mode toggle');
      console.log('      4. Send a test query');
      process.exit(1);
    }

    console.log('   ✅ Connection successful!');
    console.log('   ✅ Status:', response.status);
    
    // Try to read a bit of the response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let foundData = false;

    console.log('\n4. Reading response...');
    
    for (let i = 0; i < 10; i++) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (!foundData) {
              console.log('   ✅ Receiving data from TinyFish');
              foundData = true;
            }
            if (data.type === 'COMPLETE') {
              console.log('   ✅ Research completed successfully!');
              console.log('\n================================');
              console.log('✅ All tests passed!');
              console.log('🎉 TinyFish is configured correctly');
              console.log('================================\n');
              reader.cancel();
              process.exit(0);
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    reader.cancel();
    
    if (foundData) {
      console.log('\n================================');
      console.log('✅ Connection test passed!');
      console.log('🎉 TinyFish is working');
      console.log('================================\n');
    } else {
      console.log('\n⚠️  No data received (but connection works)');
      console.log('💡 This might be normal - try the full app\n');
    }
    
    process.exit(0);
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('   ⏱️  Request timeout (30s)');
      console.log('   💡 TinyFish might be slow - try in the app');
    } else {
      console.log('   ❌ Error:', error.message);
    }
    process.exit(1);
  }
};

testRequest();
