-- Find and Delete Domain Record
-- This script finds the sumanksah.com.np domain and shows you the record
-- Then you can delete it if needed

-- Step 1: Find the domain record
SELECT 
  id,
  user_id,
  deployment_id,
  domain_name,
  status,
  verified,
  created_at,
  updated_at
FROM custom_domains
WHERE domain_name = 'sumanksah.com.np'
ORDER BY created_at DESC;

-- Step 2: If you want to delete it, run this query:
-- DELETE FROM custom_domains WHERE domain_name = 'sumanksah.com.np';

-- Step 3: Verify it's deleted
-- SELECT COUNT(*) as remaining_domains FROM custom_domains WHERE domain_name = 'sumanksah.com.np';
