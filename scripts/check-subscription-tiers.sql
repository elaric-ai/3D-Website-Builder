-- Check current subscription tier values in database
-- Run this to see what needs to be fixed

-- Show all unique subscription tier values
SELECT 
  subscription_tier,
  COUNT(*) as user_count,
  CASE 
    WHEN subscription_tier IN ('free', 'pro', 'enterprise') THEN '✅ Valid'
    WHEN subscription_tier IS NULL THEN '⚠️ NULL (will be set to free)'
    ELSE '❌ Invalid (will be normalized)'
  END as status
FROM public.users
GROUP BY subscription_tier
ORDER BY user_count DESC;

-- Show sample users with invalid tiers
SELECT 
  id,
  email,
  subscription_tier,
  created_at
FROM public.users
WHERE subscription_tier NOT IN ('free', 'pro', 'enterprise')
   OR subscription_tier IS NULL
LIMIT 10;
