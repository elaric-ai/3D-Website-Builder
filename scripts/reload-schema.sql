-- Quick Schema Cache Reload Script
-- Run this in Supabase SQL Editor if you see PGRST205 errors
-- 
-- Usage:
-- 1. Go to Supabase Dashboard → SQL Editor
-- 2. Create a new query
-- 3. Copy and paste this entire file
-- 4. Click "Run"
-- 5. Wait 2-3 seconds
-- 6. Retry your API request

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Verify the custom_domains table exists
SELECT EXISTS (
  SELECT 1 FROM information_schema.tables 
  WHERE table_schema = 'public' 
  AND table_name = 'custom_domains'
) as custom_domains_exists;

-- Show custom_domains table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'custom_domains'
ORDER BY ordinal_position;
