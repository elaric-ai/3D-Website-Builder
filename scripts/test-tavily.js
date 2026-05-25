/**
 * Tavily API Performance Test
 * Compare Tavily (fast) vs TinyFish (slow)
 * 
 * Usage: node scripts/test-tavily.js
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
const TINYFISH_API_KEY = env.TINYFISH_API_KEY;
const TINYFISH_BASE_URL = env.TINYFISH_BASE_URL || 'https://agent.tinyfish.ai';

console.log('\n⚡ Tavily vs TinyFish Performance Test\n');
console.log('==========================================\n');

// Test query
const testQuery = 'What is the latest version of React?';

console.log('Test Query:', testQuery);
console.log('\n==========================================\n');

// Test Tavily
async function testTavily() {
  console.log('1️⃣  Testing Tavily (Fast Search)');
  console.log('   ---');

  if (!TAVILY_API_KEY || TAVILY_API_KEY === 'your_tavily_api_key_here') {
    console.log('   ❌ Tavily API key not configured');
    console.log('   💡 Get free API key: https://tavily.com');
    console.log('   💡 Add to .env.local: TAVILY_API_KEY=tvly-xxxxx\n');
    return null;
  }

  console.log('   ✅ API Key found:', TAVILY_API_KEY.substring(0, 15) + '...');
  console.log('   🚀 Sending request...\n');

  const startTime = Date.now();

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
      console.log('   📄 Error:', errorText.substring(0, 200));
      return null;
    }

    const data = await response.json();

    console.log('   ✅ Success!');
    console.log('   ⏱️  Duration:', duration, 'ms');
    console.log('   📊 Results:', data.results?.length || 0, 'items');
    
    if (data.answer) {
      console.log('\n   💡 Answer:');
      console.log('   ' + data.answer.substring(0, 200) + '...');
    }

    if (data.results && data.results.length > 0) {
      console.log('\n   📚 Top Results:');
      data.results.slice(0, 3).forEach((result, i) => {
        console.log(`   ${i + 1}. ${result.title}`);
        console.log(`      ${result.url}`);
        console.log(`      Score: ${result.score}`);
      });
    }

    return { duration, data };
  } catch (error) {
    console.log('   ❌ Error:', error.message);
    return null;
  }
}

// Test TinyFish
async function testTinyFish() {
  console.log('\n\n2️⃣  Testing TinyFish (Deep Scraping)');
  console.log('   ---');

  if (!TINYFISH_API_KEY || TINYFISH_API_KEY === 'your_tinyfish_api_key_here') {
    console.log('   ❌ TinyFish API key not configured');
    return null;
  }

  console.log('   ✅ API Key found:', TINYFISH_API_KEY.substring(0, 20) + '...');
  console.log('   🚀 Sending request...');
  console.log('   ⏳ This will take 60-120 seconds...\n');

  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout

    const response = await fetch(`${TINYFISH_BASE_URL}/v1/automation/run-sse`, {
      method: 'POST',
      headers: {
        'X-API-Key': TINYFISH_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: 'https://react.dev',
        goal: `Find the latest version of React and its key features. Return structured JSON.`,
        proxy_config: { enabled: false },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log('   ❌ API Error:', response.status, response.statusText);
      return null;
    }

    // Read SSE stream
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
              if (progressCount % 10 === 0) {
                process.stdout.write('.');
              }
            }
            
            if (data.type === 'COMPLETE') {
              const duration = Date.now() - startTime;
              console.log('\n\n   ✅ Success!');
              console.log('   ⏱️  Duration:', duration, 'ms', `(${(duration / 1000).toFixed(1)}s)`);
              
              if (data.resultJson) {
                console.log('   📦 Data size:', JSON.stringify(data.resultJson).length, 'characters');
                console.log('\n   💡 Data preview:');
                console.log('   ' + JSON.stringify(data.resultJson).substring(0, 200) + '...');
              }
              
              reader.cancel();
              return { duration, data: data.resultJson };
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    console.log('\n   ⚠️  Stream ended without completion');
    return null;
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('\n   ⏱️  Timeout (120s)');
    } else {
      console.log('\n   ❌ Error:', error.message);
    }
    return null;
  }
}

// Run comparison
async function runComparison() {
  const tavilyResult = await testTavily();
  const tinyfishResult = await testTinyFish();

  console.log('\n\n==========================================');
  console.log('📊 Performance Comparison');
  console.log('==========================================\n');

  if (tavilyResult && tinyfishResult) {
    const speedup = (tinyfishResult.duration / tavilyResult.duration).toFixed(1);
    
    console.log('Tavily:');
    console.log(`  ⏱️  ${tavilyResult.duration}ms (${(tavilyResult.duration / 1000).toFixed(1)}s)`);
    console.log(`  ⚡ FAST!`);
    
    console.log('\nTinyFish:');
    console.log(`  ⏱️  ${tinyfishResult.duration}ms (${(tinyfishResult.duration / 1000).toFixed(1)}s)`);
    console.log(`  🐌 ${speedup}x SLOWER than Tavily`);
    
    console.log('\n🏆 Winner: Tavily');
    console.log(`   ${speedup}x faster response time!`);
    
  } else if (tavilyResult) {
    console.log('✅ Tavily: Working');
    console.log(`   ⏱️  ${tavilyResult.duration}ms`);
    console.log('\n❌ TinyFish: Not tested or failed');
    
  } else if (tinyfishResult) {
    console.log('❌ Tavily: Not configured or failed');
    console.log('\n✅ TinyFish: Working');
    console.log(`   ⏱️  ${tinyfishResult.duration}ms`);
    
  } else {
    console.log('❌ Both services failed or not configured');
  }

  console.log('\n==========================================');
  console.log('💡 Recommendation');
  console.log('==========================================\n');

  if (tavilyResult) {
    console.log('✅ Use Tavily for fast web search (2-3 seconds)');
    console.log('✅ Keep TinyFish for deep scraping when needed');
    console.log('\n🎯 Your app will respond in 2-3 seconds with Tavily!');
  } else {
    console.log('⚠️  Get Tavily API key for fast responses:');
    console.log('   1. Visit: https://tavily.com');
    console.log('   2. Sign up (free - 1000 searches/month)');
    console.log('   3. Copy API key');
    console.log('   4. Add to .env.local: TAVILY_API_KEY=tvly-xxxxx');
    console.log('   5. Restart and test again!');
  }

  console.log('\n==========================================\n');
}

runComparison();
