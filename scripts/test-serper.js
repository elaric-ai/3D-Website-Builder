/**
 * Serper.dev API Test
 * Test image and web search functionality
 * 
 * Usage: node scripts/test-serper.js
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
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

const env = loadEnv(join(__dirname, '..', '.env.local'));
const SERPER_API_KEY = env.SERPER_API_KEY;

console.log('\n🔍 Serper.dev API Test\n');
console.log('==========================================\n');

if (!SERPER_API_KEY || SERPER_API_KEY === 'your_serper_api_key_here') {
  console.log('❌ SERPER_API_KEY not configured in .env.local\n');
  process.exit(1);
}

console.log('✅ API Key configured\n');

// Test 1: Image Search
async function testImageSearch() {
  console.log('📸 Test 1: Image Search');
  console.log('Query: "sunset beach"\n');

  const startTime = Date.now();

  try {
    const response = await fetch('https://google.serper.dev/images', {
      method: 'POST',
      headers: {
        'X-API-KEY': SERPER_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: 'sunset beach',
        num: 10,
      }),
    });

    const duration = Date.now() - startTime;

    if (!response.ok) {
      console.log(`❌ Failed: ${response.status} ${response.statusText}\n`);
      return;
    }

    const data = await response.json();

    console.log(`✅ Success in ${duration}ms`);
    console.log(`📊 Found ${data.images?.length || 0} images\n`);

    if (data.images && data.images.length > 0) {
      console.log('Sample images:');
      data.images.slice(0, 3).forEach((img, i) => {
        console.log(`  ${i + 1}. ${img.title}`);
        console.log(`     URL: ${img.imageUrl}`);
        console.log(`     Size: ${img.imageWidth}x${img.imageHeight}`);
        console.log(`     Source: ${img.domain}\n`);
      });
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}\n`);
  }
}

// Test 2: Web Search
async function testWebSearch() {
  console.log('==========================================\n');
  console.log('🌐 Test 2: Web Search');
  console.log('Query: "React hooks tutorial"\n');

  const startTime = Date.now();

  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': SERPER_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: 'React hooks tutorial',
        num: 5,
      }),
    });

    const duration = Date.now() - startTime;

    if (!response.ok) {
      console.log(`❌ Failed: ${response.status} ${response.statusText}\n`);
      return;
    }

    const data = await response.json();

    console.log(`✅ Success in ${duration}ms`);
    console.log(`📊 Found ${data.organic?.length || 0} results\n`);

    if (data.answerBox) {
      console.log('💡 Answer Box:');
      console.log(`   ${data.answerBox.answer || data.answerBox.snippet}\n`);
    }

    if (data.organic && data.organic.length > 0) {
      console.log('Top results:');
      data.organic.slice(0, 3).forEach((result, i) => {
        console.log(`  ${i + 1}. ${result.title}`);
        console.log(`     ${result.link}`);
        console.log(`     ${result.snippet.substring(0, 100)}...\n`);
      });
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}\n`);
  }
}

// Test 3: News Search
async function testNewsSearch() {
  console.log('==========================================\n');
  console.log('📰 Test 3: News Search');
  console.log('Query: "AI technology"\n');

  const startTime = Date.now();

  try {
    const response = await fetch('https://google.serper.dev/news', {
      method: 'POST',
      headers: {
        'X-API-KEY': SERPER_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: 'AI technology',
        num: 5,
      }),
    });

    const duration = Date.now() - startTime;

    if (!response.ok) {
      console.log(`❌ Failed: ${response.status} ${response.statusText}\n`);
      return;
    }

    const data = await response.json();

    console.log(`✅ Success in ${duration}ms`);
    console.log(`📊 Found ${data.news?.length || 0} news articles\n`);

    if (data.news && data.news.length > 0) {
      console.log('Latest news:');
      data.news.slice(0, 3).forEach((article, i) => {
        console.log(`  ${i + 1}. ${article.title}`);
        console.log(`     ${article.link}`);
        console.log(`     Date: ${article.date || 'N/A'}\n`);
      });
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}\n`);
  }
}

// Run all tests
async function runTests() {
  await testImageSearch();
  await testWebSearch();
  await testNewsSearch();
  
  console.log('==========================================');
  console.log('✅ All tests complete!\n');
  console.log('Serper.dev Features:');
  console.log('  • Image search (Google Images)');
  console.log('  • Web search (Google Search)');
  console.log('  • News search (Google News)');
  console.log('  • Answer boxes (featured snippets)');
  console.log('  • Fast (100-300ms average)');
  console.log('  • Cheap ($1 = 1000 searches)\n');
}

runTests();
