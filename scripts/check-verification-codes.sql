-- Check all verification codes in the database
SELECT 
  email,
  status,
  verification_code,
  code_expires_at,
  code_verified_at,
  invited_at,
  created_at,
  CASE 
    WHEN code_expires_at IS NULL THEN 'No expiry set'
    WHEN code_expires_at > NOW() THEN 'Valid'
    ELSE 'Expired'
  END as code_status
FROM waitlist_users
WHERE verification_code IS NOT NULL
ORDER BY invited_at DESC;
