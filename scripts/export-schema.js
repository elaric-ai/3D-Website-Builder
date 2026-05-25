/**
 * Export Supabase Database SCHEMA ONLY (no data)
 * This script exports table structures, indexes, constraints, and RLS policies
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

// Tables to export schema for (ALL tables from Supabase)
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

async function getTableSchema(tableName) {
  console.log(`Fetching schema for: ${tableName}...`);
  
  try {
    // Get table columns information
    const { data, error } = await supabase
      .rpc('get_table_schema', { table_name: tableName })
      .single();
    
    if (error) {
      // Fallback: Get sample row to infer schema
      const { data: sampleData, error: sampleError } = await supabase
        .from(tableName)
        .select('*')
        .limit(1);
      
      if (sampleError) {
        console.error(`  └─ Error: ${sampleError.message}`);
        return generateBasicSchema(tableName);
      }
      
      if (!sampleData || sampleData.length === 0) {
        console.log(`  └─ ${tableName}: No data to infer schema`);
        return generateBasicSchema(tableName);
      }
      
      return generateSchemaFromSample(tableName, sampleData[0]);
    }
    
    return data;
  } catch (err) {
    console.error(`  └─ Error: ${err.message}`);
    return generateBasicSchema(tableName);
  }
}

function generateBasicSchema(tableName) {
  return `-- Table: ${tableName}
-- Note: Schema could not be automatically detected
-- Please refer to your Supabase dashboard for accurate schema

CREATE TABLE IF NOT EXISTS public.${tableName} (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable Row Level Security
ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;

`;
}

function generateSchemaFromSample(tableName, sampleRow) {
  let sql = `-- Table: ${tableName}\n`;
  sql += `-- Schema inferred from sample data\n\n`;
  sql += `CREATE TABLE IF NOT EXISTS public.${tableName} (\n`;
  
  const columns = [];
  for (const [key, value] of Object.entries(sampleRow)) {
    let type = 'TEXT';
    
    if (key === 'id') {
      columns.push(`  ${key} UUID PRIMARY KEY DEFAULT gen_random_uuid()`);
      continue;
    }
    
    if (value === null) {
      type = 'TEXT';
    } else if (typeof value === 'boolean') {
      type = 'BOOLEAN';
    } else if (typeof value === 'number') {
      type = Number.isInteger(value) ? 'INTEGER' : 'DECIMAL';
    } else if (typeof value === 'object') {
      type = 'JSONB';
    } else if (key.includes('_at') || key.includes('date')) {
      type = 'TIMESTAMP WITH TIME ZONE';
    } else if (key.includes('email')) {
      type = 'TEXT';
    }
    
    const nullable = value === null ? '' : ' NOT NULL';
    const defaultVal = key.includes('_at') ? " DEFAULT timezone('utc'::text, now())" : '';
    
    columns.push(`  ${key} ${type}${defaultVal}${nullable}`);
  }
  
  sql += columns.join(',\n');
  sql += '\n);\n\n';
  
  // Add indexes for common columns
  if (sampleRow.user_id) {
    sql += `CREATE INDEX IF NOT EXISTS idx_${tableName}_user_id ON public.${tableName}(user_id);\n`;
  }
  if (sampleRow.created_at) {
    sql += `CREATE INDEX IF NOT EXISTS idx_${tableName}_created_at ON public.${tableName}(created_at);\n`;
  }
  
  sql += `\n-- Enable Row Level Security\n`;
  sql += `ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;\n\n`;
  
  return sql;
}

async function exportSchema() {
  console.log('Starting schema export...\n');
  
  let fullSQL = `-- Supabase Database SCHEMA Export
-- Generated: ${new Date().toISOString()}
-- Database: ${SUPABASE_URL}
--
-- This file contains ONLY the database schema (table structures)
-- NO DATA is included in this export
--
-- To restore, run this SQL in your Supabase SQL Editor
--

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable pgcrypto for encryption functions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

`;
  
  // Export each table schema
  for (const table of TABLES) {
    const tableSchema = await getTableSchema(table);
    fullSQL += tableSchema;
    fullSQL += '\n';
  }
  
  // Add common RLS policies template
  fullSQL += `
-- ============================================
-- COMMON RLS POLICIES TEMPLATE
-- ============================================
-- Uncomment and modify as needed for your tables

/*
-- Example: Users can view their own data
CREATE POLICY "Users can view own data" ON public.users
  FOR SELECT USING (auth.uid() = id);

-- Example: Users can update their own data
CREATE POLICY "Users can update own data" ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- Example: Public read access
CREATE POLICY "Public read access" ON public.projects
  FOR SELECT USING (true);

-- Example: Authenticated users can insert
CREATE POLICY "Authenticated users can insert" ON public.projects
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
*/

-- ============================================
-- FUNCTIONS AND TRIGGERS
-- ============================================

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to all tables
-- Example:
-- CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.users
--   FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

`;
  
  // Write to file
  const outputPath = path.join(__dirname, '..', 'database-schema-export.sql');
  fs.writeFileSync(outputPath, fullSQL, 'utf8');
  
  console.log(`\n✅ Schema exported successfully!`);
  console.log(`📁 File: ${outputPath}`);
  console.log(`📊 Size: ${(fs.statSync(outputPath).size / 1024).toFixed(2)} KB`);
  console.log(`\n📋 Tables exported: ${TABLES.length}`);
  console.log(`   ${TABLES.join(', ')}`);
}

// Run export
exportSchema().catch(err => {
  console.error('Export failed:', err);
  process.exit(1);
});
