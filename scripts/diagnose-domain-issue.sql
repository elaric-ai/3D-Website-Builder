-- Diagnose Domain Issue Script
-- Run this to understand where your domain is stored

-- ============================================
-- STEP 1: Check if domain exists in database
-- ============================================
SELECT 
  'DATABASE' as location,
  COUNT(*) as count,
  STRING_AGG(id::text, ', ') as ids
FROM custom_domains
WHERE domain_name = 'sumanksah.com.np';

-- ============================================
-- STEP 2: View all your deployments
-- ============================================
SELECT 
  id,
  vercel_project_name,
  platform,
  url,
  created_at
FROM deployments
WHERE platform = 'vercel'
ORDER BY created_at DESC
LIMIT 10;

-- ============================================
-- STEP 3: Check all domains in database
-- ============================================
SELECT 
  id,
  domain_name,
  status,
  verified,
  deployment_id,
  created_at
FROM custom_domains
ORDER BY created_at DESC
LIMIT 20;

-- ============================================
-- STEP 4: Check for any domain with similar name
-- ============================================
SELECT 
  id,
  domain_name,
  status,
  verified,
  created_at
FROM custom_domains
WHERE domain_name ILIKE '%sumanksah%'
   OR domain_name ILIKE '%com.np%'
ORDER BY created_at DESC;

-- ============================================
-- STEP 5: Count total domains
-- ============================================
SELECT 
  COUNT(*) as total_domains,
  COUNT(DISTINCT deployment_id) as deployments_with_domains,
  COUNT(DISTINCT user_id) as users_with_domains
FROM custom_domains;

-- ============================================
-- STEP 6: Check your user ID
-- ============================================
SELECT 
  id,
  email,
  created_at
FROM auth.users
ORDER BY created_at DESC
LIMIT 1;

-- ============================================
-- STEP 7: Check all your domains
-- ============================================
-- Replace 'your-user-id' with your actual user ID from Step 6
-- SELECT 
--   id,
--   domain_name,
--   status,
--   verified,
--   deployment_id,
--   created_at
-- FROM custom_domains
-- WHERE user_id = 'your-user-id'
-- ORDER BY created_at DESC;

-- ============================================
-- INTERPRETATION
-- ============================================
-- If Step 1 returns 0: Domain is NOT in database
--   → Domain is in Vercel only
--   → Solution: Remove from Vercel dashboard
--
-- If Step 1 returns > 0: Domain IS in database
--   → Solution: Delete from database
--   → Query: DELETE FROM custom_domains WHERE domain_name = 'sumanksah.com.np';
--
-- If you see the domain in Step 4 with different name:
--   → Domain might be stored with different format
--   → Check the exact domain_name value
--   → Delete using the exact name
