/**
 * Analyze each column size in projects table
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

async function analyzeProjectsColumns() {
  console.log('🔍 Analyzing projects table columns...\n');
  
  const { data: projects, error } = await supabase
    .from('projects')
    .select('*');
  
  if (error) {
    console.error('Error:', error);
    return;
  }
  
  if (!projects || projects.length === 0) {
    console.log('No projects found');
    return;
  }
  
  console.log(`📊 Total projects: ${projects.length}\n`);
  
  // Analyze each column
  const columnStats = {};
  
  projects.forEach(project => {
    Object.entries(project).forEach(([column, value]) => {
      if (!columnStats[column]) {
        columnStats[column] = {
          totalSize: 0,
          maxSize: 0,
          minSize: Infinity,
          nullCount: 0,
          samples: []
        };
      }
      
      const size = value ? JSON.stringify(value).length : 0;
      columnStats[column].totalSize += size;
      columnStats[column].maxSize = Math.max(columnStats[column].maxSize, size);
      columnStats[column].minSize = Math.min(columnStats[column].minSize, size);
      
      if (value === null) {
        columnStats[column].nullCount++;
      }
      
      // Store sample for large values
      if (size > 1000 && columnStats[column].samples.length < 3) {
        columnStats[column].samples.push({
          projectName: project.name,
          size: size,
          preview: String(value).substring(0, 100)
        });
      }
    });
  });
  
  // Calculate averages and sort by total size
  const columnArray = Object.entries(columnStats).map(([column, stats]) => ({
    column,
    totalSizeMB: (stats.totalSize / 1024 / 1024).toFixed(2),
    avgSizeKB: (stats.totalSize / projects.length / 1024).toFixed(2),
    maxSizeKB: (stats.maxSize / 1024).toFixed(2),
    minSizeKB: stats.minSize === Infinity ? 0 : (stats.minSize / 1024).toFixed(2),
    nullCount: stats.nullCount,
    samples: stats.samples
  })).sort((a, b) => parseFloat(b.totalSizeMB) - parseFloat(a.totalSizeMB));
  
  console.log('┌─────────────────────┬──────────────┬─────────────┬─────────────┬──────────┐');
  console.log('│ Column              │ Total (MB)   │ Avg (KB)    │ Max (KB)    │ Nulls    │');
  console.log('├─────────────────────┼──────────────┼─────────────┼─────────────┼──────────┤');
  
  columnArray.forEach(col => {
    const column = col.column.padEnd(19);
    const total = String(col.totalSizeMB).padStart(12);
    const avg = String(col.avgSizeKB).padStart(11);
    const max = String(col.maxSizeKB).padStart(11);
    const nulls = String(col.nullCount).padStart(8);
    console.log(`│ ${column} │ ${total} │ ${avg} │ ${max} │ ${nulls} │`);
  });
  
  console.log('└─────────────────────┴──────────────┴─────────────┴─────────────┴──────────┘');
  
  // Show details for large columns
  console.log('\n🔥 Large Columns Details:\n');
  
  columnArray.filter(col => parseFloat(col.totalSizeMB) > 0.1).forEach(col => {
    console.log(`📌 ${col.column}:`);
    console.log(`   Total: ${col.totalSizeMB} MB`);
    console.log(`   Average per row: ${col.avgSizeKB} KB`);
    console.log(`   Max size: ${col.maxSizeKB} KB`);
    
    if (col.samples.length > 0) {
      console.log(`   Sample large values:`);
      col.samples.forEach((sample, i) => {
        console.log(`      ${i + 1}. ${sample.projectName}: ${(sample.size / 1024).toFixed(2)} KB`);
        console.log(`         Preview: ${sample.preview}...`);
      });
    }
    console.log('');
  });
  
  // Calculate percentage
  const totalSize = columnArray.reduce((sum, col) => sum + parseFloat(col.totalSizeMB), 0);
  console.log('\n📊 Size Distribution:\n');
  columnArray.filter(col => parseFloat(col.totalSizeMB) > 0.01).forEach(col => {
    const percent = ((parseFloat(col.totalSizeMB) / totalSize) * 100).toFixed(1);
    console.log(`   ${col.column}: ${col.totalSizeMB} MB (${percent}%)`);
  });
}

analyzeProjectsColumns().catch(err => {
  console.error('Analysis failed:', err);
  process.exit(1);
});
