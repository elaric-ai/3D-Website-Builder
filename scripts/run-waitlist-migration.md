# Run Waitlist Migration

## Instructions

1. Open your Supabase Dashboard
2. Navigate to: **SQL Editor**
3. Click: **New Query**
4. Copy and paste the SQL below
5. Click: **Run** (or press Ctrl+Enter)

## SQL Migration

```sql
-- ============================================
-- Waitlist Verification System Migration
-- ============================================
-- This adds verification code functionality
-- to the existing waitlist_users table
-- ============================================

-- Add verification columns
ALTER TABLE waitlist_users
ADD COLUMN IF NOT EXISTS verification_code TEXT,
ADD COLUMN IF NOT EXISTS code_expires_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS code_verified_at TIMESTAMPTZ;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_waitlist_verification_code 
ON waitlist_users(verification_code) 
WHERE verification_code IS NOT NULL;

-- Add helpful comments
COMMENT ON COLUMN waitlist_users.verification_code IS 
  'Unique verification code sent via email for platform access';

COMMENT ON COLUMN waitlist_users.code_expires_at IS 
  'Expiration timestamp for the verification code (24 hours from generation)';

COMMENT ON COLUMN waitlist_users.code_verified_at IS 
  'Timestamp when user successfully verified their code';

-- Verify migration
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns
WHERE table_name = 'waitlist_users'
  AND column_name IN ('verification_code', 'code_expires_at', 'code_verified_at');
```

## Expected Output

After running, you should see:

| column_name | data_type | is_nullable |
|-------------|-----------|-------------|
| verification_code | text | YES |
| code_expires_at | timestamp with time zone | YES |
| code_verified_at | timestamp with time zone | YES |

## Verification

To verify the migration worked, run:

```sql
-- Check table structure
\d waitlist_users

-- Or use this query
SELECT 
  column_name,
  data_type,
  column_default,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'waitlist_users'
ORDER BY ordinal_position;
```

## Rollback (if needed)

If you need to undo this migration:

```sql
-- Remove columns
ALTER TABLE waitlist_users
DROP COLUMN IF EXISTS verification_code,
DROP COLUMN IF EXISTS code_expires_at,
DROP COLUMN IF EXISTS code_verified_at;

-- Remove index
DROP INDEX IF EXISTS idx_waitlist_verification_code;
```

## Next Steps

After successful migration:

1. ✅ Test email configuration: `npx tsx scripts/test-email.ts`
2. ✅ Access admin panel: `http://localhost:3000/admin/waitlist`
3. ✅ Send test invitation to yourself
4. ✅ Verify the complete flow works

## Troubleshooting

### Error: "relation waitlist_users does not exist"
- Run the waitlist table creation script first
- File: `scripts/create-waitlist-table.sql`

### Error: "permission denied"
- Ensure you're logged in as a superuser
- Or use the Supabase dashboard SQL editor

### Error: "column already exists"
- Migration already ran successfully
- No action needed

## Support

For issues, check:
- `docs/WAITLIST_SYSTEM.md` - Full documentation
- `docs/WAITLIST_ADMIN_GUIDE.md` - Admin guide
- Server logs for errors
