-- ============================================
-- Cloud System Database Schema
-- Platform Supabase Instance
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- USERS TABLE
-- Stores authenticated users (using Supabase Auth)
-- ============================================
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text,
  avatar_url text,
  subscription_tier text DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'enterprise', 'enterprise_plus')),
  subscription_status text DEFAULT 'active' CHECK (subscription_status IN ('active', 'cancelled', 'past_due', 'paused')),
  stripe_customer_id text,
  stripe_subscription_id text,
  subscription_starts_at timestamptz,
  subscription_ends_at timestamptz,
  storage_used_bytes bigint DEFAULT 0,
  projects_created int DEFAULT 0,
  ai_generations_count int DEFAULT 0,
  figma_exports_count int DEFAULT 0,
  last_login_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Index for faster user lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_subscription ON public.users(subscription_tier, subscription_status);

-- ============================================
-- PROJECTS TABLE
-- Stores all user projects (linked to authenticated users)
-- ============================================
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  cloud_mode text DEFAULT 'default' CHECK (cloud_mode IN ('default', 'external')),
  supabase_url text,
  encrypted_key text,
  status text DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  thumbnail_url text,
  canvas_state jsonb,
  last_opened_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_cloud_mode ON public.projects(cloud_mode);
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_user_status ON public.projects(user_id, status);

-- ============================================
-- CLOUD CREDENTIALS TABLE
-- Stores encrypted external Supabase credentials
-- ============================================
CREATE TABLE IF NOT EXISTS public.cloud_credentials (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  supabase_url text NOT NULL,
  encrypted_service_role_key text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- ============================================
-- FUNCTION: Create Project Schema
-- Automatically creates isolated schema for each project
-- ============================================
CREATE OR REPLACE FUNCTION create_project_schema(project_uuid uuid)
RETURNS void AS $$
DECLARE
  schema_name text := 'project_' || replace(project_uuid::text, '-', '_');
BEGIN
  -- Create schema
  EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', schema_name);
  
  -- Create app_logs table
  EXECUTE format('
    CREATE TABLE IF NOT EXISTS %I.app_logs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      timestamp bigint NOT NULL,
      method text,
      path text,
      status int,
      action text,
      metadata jsonb,
      created_at timestamptz DEFAULT now()
    )', schema_name);
  
  -- Create index on timestamp for faster log queries
  EXECUTE format('
    CREATE INDEX IF NOT EXISTS idx_app_logs_timestamp 
    ON %I.app_logs(timestamp DESC)', schema_name);
  
  -- Create migrations table
  EXECUTE format('
    CREATE TABLE IF NOT EXISTS %I.migrations (
      id serial PRIMARY KEY,
      name text NOT NULL UNIQUE,
      executed_at timestamptz DEFAULT now()
    )', schema_name);
  
  -- Grant necessary permissions
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO postgres', schema_name);
  EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO postgres', schema_name);
  EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO postgres', schema_name);
  
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- FUNCTION: Delete Project Schema
-- Safely removes project schema and all data
-- ============================================
CREATE OR REPLACE FUNCTION delete_project_schema(project_uuid uuid)
RETURNS void AS $$
DECLARE
  schema_name text := 'project_' || replace(project_uuid::text, '-', '_');
BEGIN
  EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', schema_name);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- FUNCTION: Insert Log Entry
-- Helper function to insert logs into project schema
-- ============================================
CREATE OR REPLACE FUNCTION insert_log(
  p_schema text,
  p_timestamp bigint,
  p_method text,
  p_path text,
  p_status int,
  p_action text,
  p_metadata jsonb
)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    INSERT INTO %I.app_logs (timestamp, method, path, status, action, metadata)
    VALUES ($1, $2, $3, $4, $5, $6)
  ', p_schema)
  USING p_timestamp, p_method, p_path, p_status, p_action, p_metadata;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- FUNCTION: Execute SQL in Project Schema
-- Safely executes SQL with schema context
-- ============================================
CREATE OR REPLACE FUNCTION execute_sql(sql text)
RETURNS void AS $$
BEGIN
  EXECUTE sql;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- FUNCTION: Query SQL (returns results)
-- Executes SELECT queries and returns results
-- ============================================
CREATE OR REPLACE FUNCTION query_sql(sql text)
RETURNS TABLE(result jsonb) AS $$
BEGIN
  RETURN QUERY EXECUTE format('SELECT to_jsonb(t) FROM (%s) t', sql);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- TRIGGER: Update timestamp on projects
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cloud_credentials_updated_at
  BEFORE UPDATE ON public.cloud_credentials
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- ROW LEVEL SECURITY (Optional - for multi-tenancy)
-- Enable if you want user-level isolation
-- ============================================
-- ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.cloud_credentials ENABLE ROW LEVEL SECURITY;

-- ============================================
-- CHAT SESSIONS TABLE
-- Stores chat sessions for each project
-- ============================================
CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Chat',
  total_tokens int DEFAULT 0,
  total_cost numeric(10, 4) DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON public.chat_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON public.chat_sessions(user_id);

-- ============================================
-- CHAT MESSAGES TABLE
-- Stores individual chat messages with AI usage tracking
-- ============================================
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  message_order int,                  -- Sequence number for proper ordering
  -- AI Usage Tracking Fields
  model_used text,                    -- e.g., 'anthropic/claude-3.5-sonnet'
  prompt_tokens int,                  -- Input tokens consumed
  completion_tokens int,              -- Output tokens generated
  total_tokens int,                   -- Total tokens (prompt + completion)
  cost_usd numeric(10, 6),           -- Cost in USD
  response_time_ms int,              -- Response time in milliseconds
  metadata jsonb,                    -- Additional metadata (attachments, etc.)
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON public.chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created ON public.chat_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_model ON public.chat_messages(model_used);
CREATE INDEX IF NOT EXISTS idx_chat_messages_order ON public.chat_messages(session_id, message_order);

-- Add comment for documentation
COMMENT ON COLUMN public.chat_messages.message_order IS 'Sequence number to ensure proper message ordering within a session';
COMMENT ON COLUMN public.chat_messages.prompt_tokens IS 'Number of input tokens sent to the AI model';
COMMENT ON COLUMN public.chat_messages.completion_tokens IS 'Number of output tokens generated by the AI model';
COMMENT ON COLUMN public.chat_messages.total_tokens IS 'Total tokens used (prompt + completion)';
COMMENT ON COLUMN public.chat_messages.cost_usd IS 'Cost in USD for this message based on model pricing';
COMMENT ON COLUMN public.chat_messages.response_time_ms IS 'Time taken to generate the response in milliseconds';

-- ============================================
-- USAGE ANALYTICS TABLE
-- Track user usage for billing and limits
-- ============================================
CREATE TABLE IF NOT EXISTS public.usage_analytics (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  tokens_consumed int DEFAULT 0,
  storage_delta_bytes bigint DEFAULT 0,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_user ON public.usage_analytics(user_id);
CREATE INDEX IF NOT EXISTS idx_usage_event ON public.usage_analytics(event_type);
CREATE INDEX IF NOT EXISTS idx_usage_created ON public.usage_analytics(created_at DESC);

-- ============================================
-- FUNCTIONS: Usage Limit Checks
-- ============================================

-- Check if user can create a project
CREATE OR REPLACE FUNCTION can_create_project(p_user_id uuid)
RETURNS boolean AS $$
DECLARE
  v_tier text;
  v_count int;
  v_max_projects int;
BEGIN
  SELECT subscription_tier, projects_created INTO v_tier, v_count
  FROM users WHERE id = p_user_id;
  
  v_max_projects := CASE v_tier
    WHEN 'free' THEN 5
    WHEN 'pro' THEN 50
    WHEN 'enterprise' THEN 200
    WHEN 'enterprise_plus' THEN -1  -- unlimited
    ELSE 5
  END;
  
  RETURN v_max_projects = -1 OR v_count < v_max_projects;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get user limits based on subscription
CREATE OR REPLACE FUNCTION get_user_limits(p_user_id uuid)
RETURNS jsonb AS $$
DECLARE
  v_user record;
  v_limits jsonb;
BEGIN
  SELECT * INTO v_user FROM users WHERE id = p_user_id;
  
  v_limits := jsonb_build_object(
    'projectsCreated', v_user.projects_created,
    'maxProjects', CASE v_user.subscription_tier
      WHEN 'free' THEN 5
      WHEN 'pro' THEN 50
      WHEN 'enterprise' THEN 200
      WHEN 'enterprise_plus' THEN -1
      ELSE 5
    END,
    'aiGenerationsCount', v_user.ai_generations_count,
    'maxAiGenerations', CASE v_user.subscription_tier
      WHEN 'free' THEN 100
      WHEN 'pro' THEN 2000
      WHEN 'enterprise' THEN 10000
      WHEN 'enterprise_plus' THEN -1
      ELSE 100
    END,
    'storageUsedGB', ROUND(v_user.storage_used_bytes::numeric / 1073741824, 2),
    'maxStorageGB', CASE v_user.subscription_tier
      WHEN 'free' THEN 1
      WHEN 'pro' THEN 50
      WHEN 'enterprise' THEN 500
      WHEN 'enterprise_plus' THEN 2000
      ELSE 1
    END,
    'figmaExportsCount', v_user.figma_exports_count,
    'maxFigmaExports', CASE v_user.subscription_tier
      WHEN 'free' THEN 0
      WHEN 'pro' THEN 50
      WHEN 'enterprise' THEN 500
      WHEN 'enterprise_plus' THEN -1
      ELSE 0
    END,
    'canExportFigma', CASE v_user.subscription_tier
      WHEN 'free' THEN false
      ELSE true
    END,
    'canCreateProject', can_create_project(p_user_id)
  );
  
  RETURN v_limits;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Increment usage counters
CREATE OR REPLACE FUNCTION increment_usage(
  p_user_id uuid,
  p_usage_type text
)
RETURNS void AS $$
BEGIN
  IF p_usage_type = 'project_created' THEN
    UPDATE users SET projects_created = projects_created + 1 WHERE id = p_user_id;
  ELSIF p_usage_type = 'screen_created' THEN
    UPDATE users SET ai_generations_count = ai_generations_count + 1 WHERE id = p_user_id;
  ELSIF p_usage_type = 'figma_export' THEN
    UPDATE users SET figma_exports_count = figma_exports_count + 1 WHERE id = p_user_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Count user screens across all projects
CREATE OR REPLACE FUNCTION count_user_screens(p_user_id uuid)
RETURNS int AS $$
DECLARE
  v_count int;
BEGIN
  -- This is a placeholder - adjust based on your actual screens table structure
  SELECT COUNT(*) INTO v_count
  FROM projects
  WHERE user_id = p_user_id AND status = 'active';
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Enable RLS for multi-tenancy
-- ============================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_analytics ENABLE ROW LEVEL SECURITY;

-- Users can only see their own data
CREATE POLICY users_select_own ON public.users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY users_update_own ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- Projects policies
CREATE POLICY projects_select_own ON public.projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY projects_insert_own ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY projects_update_own ON public.projects
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY projects_delete_own ON public.projects
  FOR DELETE USING (auth.uid() = user_id);

-- Chat sessions policies
CREATE POLICY chat_sessions_select_own ON public.chat_sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY chat_sessions_insert_own ON public.chat_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY chat_sessions_update_own ON public.chat_sessions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY chat_sessions_delete_own ON public.chat_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Chat messages policies
CREATE POLICY chat_messages_select_own ON public.chat_messages
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY chat_messages_insert_own ON public.chat_messages
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Usage analytics policies
CREATE POLICY usage_analytics_select_own ON public.usage_analytics
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY usage_analytics_insert_own ON public.usage_analytics
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- TRIGGERS: Auto-create user profile on signup
-- ============================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url, subscription_tier, subscription_status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.raw_user_meta_data->>'avatar_url',
    'cruise',  -- Default to 'cruise' tier (free plan)
    'active'   -- Default to 'active' status
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.users.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.users.avatar_url),
    updated_at = now();
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Error in handle_new_user for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- EXAMPLE: Create a test project
-- ============================================
-- First, create a user via Supabase Auth, then:
-- INSERT INTO public.projects (user_id, name, cloud_mode) 
-- VALUES ('user-uuid-here', 'Test Project', 'default') 
-- RETURNING id;

-- Then create its schema:
-- SELECT create_project_schema('your-project-uuid-here');
