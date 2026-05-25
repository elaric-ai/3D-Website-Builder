-- Domain Management Script
-- Use this to find, view, and delete domain records

-- ============================================
-- STEP 1: Find all instances of sumanksah.com.np
-- ============================================
SELECT 
  id,
  user_id,
  deployment_id,
  domain_name,
  status,
  verified,
  vercel_project_id,
  created_at,
  updated_at
FROM custom_domains
WHERE domain_name = 'sumanksah.com.np'
ORDER BY created_at DESC;

-- ============================================
-- STEP 2: View all domains for your user
-- (Replace 'your-user-id' with your actual user ID)
-- ============================================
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
-- STEP 3: Delete the domain record
-- (Uncomment and run when ready)
-- ============================================
-- DELETE FROM custom_domains 
-- WHERE domain_name = 'sumanksah.com.np';

-- ============================================
-- STEP 4: Verify deletion
-- ============================================
-- SELECT COUNT(*) as remaining_domains 
-- FROM custom_domains 
-- WHERE domain_name = 'sumanksah.com.np';

-- ============================================
-- STEP 5: View all your domains after deletion
-- ============================================
-- SELECT 
--   id,
--   domain_name,
--   status,
--   verified,
--   created_at
-- FROM custom_domains
-- WHERE user_id = 'your-user-id'
-- ORDER BY created_at DESC;
