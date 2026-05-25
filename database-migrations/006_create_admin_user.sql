-- Create Admin User Record
-- This inserts your user into the public.users table with admin privileges

-- Insert user with admin status
INSERT INTO public.users (id, email, full_name, is_admin, created_at)
VALUES (
  'c3dcb532-b605-4e6c-96dc-aad4202fa706',
  'alokver19@gmail.com',
  'Alok Verma',
  true,
  NOW()
)
ON CONFLICT (id) 
DO UPDATE SET 
  is_admin = true;

-- Verify the user was created
SELECT 
  id, 
  email, 
  full_name,
  is_admin,
  subscription_tier,
  created_at
FROM public.users 
WHERE email = 'alokver19@gmail.com';
