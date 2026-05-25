-- Verify and Set Admin Status
-- Run this script to check and set your admin status

-- Step 1: Check current admin status
SELECT 
  id, 
  email, 
  is_admin,
  created_at
FROM public.users 
WHERE id = 'c3dcb532-b605-4e6c-96dc-aad4202fa706';

-- Step 2: Set admin status to true
UPDATE public.users 
SET is_admin = true 
WHERE id = 'c3dcb532-b605-4e6c-96dc-aad4202fa706';

-- Step 3: Verify the update
SELECT 
  id, 
  email, 
  is_admin,
  updated_at
FROM public.users 
WHERE id = 'c3dcb532-b605-4e6c-96dc-aad4202fa706';
