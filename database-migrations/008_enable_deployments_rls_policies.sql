-- Enable RLS and add policies for deployments table
-- Users can only access their own deployments

-- Enable RLS if not already enabled
ALTER TABLE public.deployments ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Users can view their own deployments" ON public.deployments;
DROP POLICY IF EXISTS "Users can create their own deployments" ON public.deployments;
DROP POLICY IF EXISTS "Users can update their own deployments" ON public.deployments;
DROP POLICY IF EXISTS "Users can delete their own deployments" ON public.deployments;

-- Create RLS policies for deployments
-- Note: user_id in deployments table is TEXT, auth.uid() returns UUID
-- We need to cast for comparison

CREATE POLICY "Users can view their own deployments"
  ON public.deployments
  FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own deployments"
  ON public.deployments
  FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own deployments"
  ON public.deployments
  FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete their own deployments"
  ON public.deployments
  FOR DELETE
  USING (auth.uid()::text = user_id);

