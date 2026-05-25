-- Normalize subscription tier values to match UI names
-- Database should store: cruise, accelerate, takeoff

-- STEP 1: Remove old constraint if it exists
ALTER TABLE public.users
DROP CONSTRAINT IF EXISTS users_subscription_tier_check;

-- STEP 2: Update any old values to new standard names
UPDATE public.users
SET subscription_tier = CASE subscription_tier
  -- Normalize to 'cruise'
  WHEN 'free' THEN 'cruise'
  WHEN 'Free' THEN 'cruise'
  WHEN 'FREE' THEN 'cruise'
  WHEN 'Cruise' THEN 'cruise'
  
  -- Normalize to 'accelerate'
  WHEN 'pro' THEN 'accelerate'
  WHEN 'Pro' THEN 'accelerate'
  WHEN 'PRO' THEN 'accelerate'
  WHEN 'Accelerate' THEN 'accelerate'
  
  -- Normalize to 'takeoff'
  WHEN 'enterprise' THEN 'takeoff'
  WHEN 'Enterprise' THEN 'takeoff'
  WHEN 'ENTERPRISE' THEN 'takeoff'
  WHEN 'take-off' THEN 'takeoff'
  WHEN 'take_off' THEN 'takeoff'
  WHEN 'TakeOff' THEN 'takeoff'
  WHEN 'Take Off' THEN 'takeoff'
  WHEN 'Takeoff' THEN 'takeoff'
  
  -- Keep standard values as-is
  WHEN 'cruise' THEN 'cruise'
  WHEN 'accelerate' THEN 'accelerate'
  WHEN 'takeoff' THEN 'takeoff'
  
  -- Default to 'cruise' for any unknown values
  ELSE 'cruise'
END
WHERE subscription_tier IS NOT NULL;

-- STEP 3: Set NULL values to 'cruise' (default plan)
UPDATE public.users
SET subscription_tier = 'cruise'
WHERE subscription_tier IS NULL;

-- STEP 4: Add new constraint with correct values
ALTER TABLE public.users
ADD CONSTRAINT users_subscription_tier_check 
CHECK (subscription_tier IN ('cruise', 'accelerate', 'takeoff'));

-- STEP 5: Show summary of changes
DO $$
DECLARE
  cruise_count INTEGER;
  accelerate_count INTEGER;
  takeoff_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO cruise_count FROM public.users WHERE subscription_tier = 'cruise';
  SELECT COUNT(*) INTO accelerate_count FROM public.users WHERE subscription_tier = 'accelerate';
  SELECT COUNT(*) INTO takeoff_count FROM public.users WHERE subscription_tier = 'takeoff';
  
  RAISE NOTICE 'Subscription tier normalization complete:';
  RAISE NOTICE '  - Cruise: % users', cruise_count;
  RAISE NOTICE '  - Accelerate: % users', accelerate_count;
  RAISE NOTICE '  - Takeoff: % users', takeoff_count;
END $$;


