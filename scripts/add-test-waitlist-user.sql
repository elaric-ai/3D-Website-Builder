-- Add a test user to the waitlist table
-- Run this in Supabase SQL Editor

INSERT INTO waitlist_users (email, status, created_at)
VALUES ('soulful9819@gmail.com', 'pending', NOW())
ON CONFLICT (email) DO NOTHING;

-- Verify the user was added
SELECT * FROM waitlist_users WHERE email = 'soulful9819@gmail.com';
