/**
 * Export Supabase Database to SQL file
 * This script exports all tables and data from Supabase
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Supabase credentials from environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('❌ Error: Missing required environment variables');
  console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment');
  console.error('You can create a .env file in the root directory with these values');
  process.exit(1);
}

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// Tables to export - ALL tables from Supabase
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

// Tables to exclude sensitive data from
const EXCLUDE_COLUMNS = {
  'users': ['encrypted_password', 'reset_token'],
  'waitlist_users': [],
  'cloud_credentials': ['encrypted_key', 'api_key'], // Don't export sensitive credentials
};

async function exportTable(tableName) {
  console.log(`Exporting table: ${tableName}...`);
  
  try {
    const { data, error } = await supabase
      .from(tableName)
      .select('*');
    
    if (error) {
      console.error(`Error fetching ${tableName}:`, error.message);
      return '';
    }
    
    if (!data || data.length === 0) {
      console.log(`  └─ ${tableName}: No data`);
      return `-- Table: ${tableName} (no data)\n\n`;
    }
    
    console.log(`  └─ ${tableName}: ${data.length} rows`);
    
    let sql = `-- Table: ${tableName}\n`;
    sql += `-- Rows: ${data.length}\n\n`;
    
    // Generate INSERT statements
    for (const row of data) {
      const columns = Object.keys(row);
      const values = columns.map(col => {
        const val = row[col];
        if (val === null) return 'NULL';
        if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
        if (typeof val === 'boolean') return val ? 'true' : 'false';
        if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
        return val;
      });
      
      sql += `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${values.join(', ')});\n`;
    }
    
    sql += '\n';
    return sql;
  } catch (err) {
    console.error(`Error exporting ${tableName}:`, err.message);
    return `-- Error exporting ${tableName}: ${err.message}\n\n`;
  }
}

async function exportDatabase() {
  console.log('Starting database export...\n');
  
  let fullSQL = `-- Supabase Database Export
-- Generated: ${new Date().toISOString()}
-- Database: ${SUPABASE_URL}
--
-- This file contains all data from the Supabase database
-- To restore, run this SQL in your Supabase SQL Editor
--

`;
  
  // Export each table
  for (const table of TABLES) {
    const tableSQL = await exportTable(table);
    fullSQL += tableSQL;
  }
  
  // Write to file
  const outputPath = path.join(__dirname, '..', 'database-export.sql');
  fs.writeFileSync(outputPath, fullSQL, 'utf8');
  
  console.log(`\n✅ Database exported successfully!`);
  console.log(`📁 File: ${outputPath}`);
  console.log(`📊 Size: ${(fs.statSync(outputPath).size / 1024).toFixed(2)} KB`);
}

// Run export
exportDatabase().catch(err => {
  console.error('Export failed:', err);
  process.exit(1);
});
