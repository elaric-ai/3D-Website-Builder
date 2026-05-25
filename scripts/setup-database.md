# Database Setup Instructions

## Quick Setup (Copy & Paste)

### 1. Go to Supabase SQL Editor
Visit: https://supabase.com/dashboard/project/tbdfifaiudeqjsasnbet/sql/new

### 2. Run This SQL

Copy the entire content from `docs/database-schema.sql` and paste it into the SQL editor, then click **Run**.

### 3. Verify Tables Created

After running the migration, verify these tables exist:
- `public.users`
- `public.projects`
- `public.chat_sessions`
- `public.chat_messages`
- `public.usage_analytics`
- `public.cloud_credentials`

### 4. Check RLS Policies

Go to **Authentication** → **Policies** and verify RLS is enabled for:
- users
- projects
- chat_sessions
- chat_messages
- usage_analytics

### 5. Test the Trigger

The `handle_new_user()` trigger should automatically create a user profile when someone signs up.

To test:
1. Sign up with a test account
2. Check `auth.users` table - should have the user
3. Check `public.users` table - should also have the user profile

## Manual Verification Queries

Run these in SQL Editor to verify setup:

```sql
-- Check if users table exists
SELECT * FROM public.users LIMIT 1;

-- Check if trigger exists
SELECT * FROM pg_trigger WHERE tgname = 'on_auth_user_created';

-- Check RLS policies
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE schemaname = 'public';

-- Test user limits function
SELECT get_user_limits('00000000-0000-0000-0000-000000000000');
```

## Common Issues

### Issue: "relation public.users does not exist"
**Solution**: Run the migration SQL again

### Issue: "function handle_new_user() does not exist"
**Solution**: The trigger creation failed. Run just the trigger part:

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

### Issue: "RLS policy blocking access"
**Solution**: Make sure you're signed in and the user ID matches

## Next Steps

After database setup:
1. Enable Email auth in Supabase Dashboard
2. (Optional) Disable email confirmation for development
3. Test sign up/sign in
4. Check user profile is created automatically
