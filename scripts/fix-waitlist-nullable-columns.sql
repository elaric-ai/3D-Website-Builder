-- Fix NOT NULL constraints on waitlist_users table
-- These columns should be nullable since users start as 'pending' without invitations

-- Make invited_at nullable (if it has NOT NULL constraint)
ALTER TABLE waitlist_users 
ALTER COLUMN invited_at DROP NOT NULL;

-- Make verification_code nullable
ALTER TABLE waitlist_users 
ALTER COLUMN verification_code DROP NOT NULL;

-- Make code_expires_at nullable
ALTER TABLE waitlist_users 
ALTER COLUMN code_expires_at DROP NOT NULL;

-- Make code_verified_at nullable
ALTER TABLE waitlist_users 
ALTER COLUMN code_verified_at DROP NOT NULL;

-- Verify the changes
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'waitlist_users'
ORDER BY ordinal_position;
