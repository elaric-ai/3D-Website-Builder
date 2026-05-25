/**
 * Analyze which tables are taking up the most space
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('❌ Error: Missing required environment variables');
  console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment');
  console.error('You can create a .env file in the root directory with these values');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const TABLES = [
  'users',
  'projects',
  'deployments',
  'attachments',
  'waitlist_users',
  'custom_domains',
  'chat_messages',
  'chat_sessions',
  'chat_usage_analytics',
  'cloud_credentials',
  'credit_transactions',
  'deployment_history',
  'subscription_changes',
  'usage_analytics',
];

function estimateSize(data) {
  return JSON.stringify(data).length;
}

async function analyzeTable(tableName) {
  try {
    const { data, error } = await supabase
      .from(tableName)
      .select('*');
    
    if (error) {
      return { tableName, rows: 0, sizeBytes: 0, error: error.message };
    }
    
    if (!data || data.length === 0) {
      return { tableName, rows: 0, sizeBytes: 0 };
    }
    
    const totalSize = estimateSize(data);
    const avgRowSize = totalSize / data.length;
    
    // Check for large columns
    const largeColumns = [];
    if (data.length > 0) {
      const sampleRow = data[0];
      for (const [key, value] of Object.entries(sampleRow)) {
        const colSize = estimateSize(value);
        if (colSize > 10000) { // Larger than 10KB
          largeColumns.push({
            column: key,
            sizeKB: (colSize / 1024).toFixed(2),
            type: typeof value
          });
        }
      }
    }
    
    return {
      tableName,
      rows: data.length,
      sizeBytes: totalSize,
      sizeMB: (totalSize / 1024 / 1024).toFixed(2),
      avgRowKB: (avgRowSize / 1024).toFixed(2),
      largeColumns
    };
  } catch (err) {
    return { tableName, rows: 0, sizeBytes: 0, error: err.message };
  }
}

async function analyzeDatabase() {
  console.log('🔍 Analyzing database size...\n');
  
  const results = [];
  let totalSize = 0;
  
  for (const table of TABLES) {
    const result = await analyzeTable(table);
    results.push(result);
    totalSize += result.sizeBytes || 0;
    
    console.log(`📊 ${result.tableName}`);
    console.log(`   Rows: ${result.rows}`);
    console.log(`   Size: ${result.sizeMB || 0} MB`);
    console.log(`   Avg row: ${result.avgRowKB || 0} KB`);
    
    if (result.largeColumns && result.largeColumns.length > 0) {
      console.log(`   ⚠️  Large columns:`);
      result.largeColumns.forEach(col => {
        console.log(`      - ${col.column}: ${col.sizeKB} KB (${col.type})`);
      });
    }
    
    if (result.error) {
      console.log(`   ❌ Error: ${result.error}`);
    }
    console.log('');
  }
  
  // Sort by size
  results.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
  
  console.log('\n📈 SUMMARY (sorted by size):\n');
  console.log('┌─────────────────────────┬──────────┬──────────────┬─────────────┐');
  console.log('│ Table                   │ Rows     │ Size (MB)    │ Avg Row (KB)│');
  console.log('├─────────────────────────┼──────────┼──────────────┼─────────────┤');
  
  results.forEach(r => {
    const table = r.tableName.padEnd(23);
    const rows = String(r.rows).padStart(8);
    const size = String(r.sizeMB || 0).padStart(12);
    const avg = String(r.avgRowKB || 0).padStart(11);
    console.log(`│ ${table} │ ${rows} │ ${size} │ ${avg} │`);
  });
  
  console.log('└─────────────────────────┴──────────┴──────────────┴─────────────┘');
  console.log(`\n💾 Total estimated size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
  
  // Find the biggest culprits
  const top3 = results.slice(0, 3);
  console.log('\n🔥 Top 3 largest tables:');
  top3.forEach((r, i) => {
    const percent = ((r.sizeBytes / totalSize) * 100).toFixed(1);
    console.log(`   ${i + 1}. ${r.tableName}: ${r.sizeMB} MB (${percent}%)`);
  });
}

analyzeDatabase().catch(err => {
  console.error('Analysis failed:', err);
  process.exit(1);
});
