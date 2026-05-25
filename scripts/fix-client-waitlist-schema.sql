-- ============================================
-- FIX CLIENT'S WAITLIST SCHEMA AND POLICIES
-- ============================================
-- This script fixes mismatches between dev and production databases

-- ISSUE 1: Missing default value for 'status' column
-- Client has: status text not null (NO DEFAULT - will cause INSERT errors!)
-- Should be: status text not null default 'pending'::text
ALTER TABLE public.waitlist_users 
ALTER COLUMN status SET DEFAULT 'pending'::text;

-- ISSUE 2: Wrong default values for timestamp columns
-- Client has: default timezone('utc'::text, now()) for invited_at, code_expires_at, code_verified_at
-- These should be NULL by default, not current timestamp!

-- Fix invited_at - should be NULL until invitation is sent
ALTER TABLE public.waitlist_users 
ALTER COLUMN invited_at DROP DEFAULT;

-- Fix code_expires_at - should be NULL until code is generated
ALTER TABLE public.waitlist_users 
ALTER COLUMN code_expires_at DROP DEFAULT;

-- Fix code_verified_at - should be NULL until user verifies
ALTER TABLE public.waitlist_users 
ALTER COLUMN code_verified_at DROP DEFAULT;

-- ISSUE 3: Missing indexes for performance
-- Client only has idx_waitlist_users_created_at
-- Missing critical indexes for email, status, and verification_code lookups

-- Add email index (for fast email lookups during invitation)
CREATE INDEX IF NOT EXISTS idx_waitlist_users_email 
ON public.waitlist_users USING btree (email);

-- Add status index (for filtering by pending/verified status)
CREATE INDEX IF NOT EXISTS idx_waitlist_users_status 
ON public.waitlist_users USING btree (status);

-- Fix created_at index to use DESC for recent-first queries
DROP INDEX IF EXISTS idx_waitlist_users_created_at;
CREATE INDEX idx_waitlist_users_created_at 
ON public.waitlist_users USING btree (created_at DESC);

-- Add verification_code index (for fast code verification lookups)
CREATE INDEX IF NOT EXISTS idx_waitlist_verification_code 
ON public.waitlist_users USING btree (verification_code)
WHERE (verification_code IS NOT NULL);

-- ISSUE 4: Missing unique constraint on email
-- Client schema doesn't show unique constraint on email column
-- This is CRITICAL to prevent duplicate email entries
ALTER TABLE public.waitlist_users 
ADD CONSTRAINT waitlist_users_email_key UNIQUE (email);

-- ISSUE 5: Missing RLS policy for public verification
-- Client has policies but missing "Anyone can verify code" SELECT policy
-- This is needed for the verification page to work for anonymous users

-- Drop existing policy if it exists (to avoid conflicts)
DROP POLICY IF EXISTS "Anyone can verify code" ON public.waitlist_users;

-- Create the missing policy
CREATE POLICY "Anyone can verify code"
ON public.waitlist_users
FOR SELECT
TO public
USING (true);

-- ============================================
-- VERIFICATION: Check if all fixes were applied
-- ============================================

-- Check column defaults
SELECT 
    column_name,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
    AND table_name = 'waitlist_users'
ORDER BY ordinal_position;

-- Check indexes
SELECT 
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public' 
    AND tablename = 'waitlist_users'
ORDER BY indexname;

-- Check RLS policies
SELECT 
    policyname,
    cmd,
    roles,
    qual
FROM pg_policies
WHERE schemaname = 'public' 
    AND tablename = 'waitlist_users'
ORDER BY policyname;

-- Check constraints
SELECT 
    conname,
    contype,
    pg_get_constraintdef(oid) as definition
FROM pg_constraint
WHERE conrelid = 'public.waitlist_users'::regclass
ORDER BY conname;
