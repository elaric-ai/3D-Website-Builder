CREATE TABLE IF NOT EXISTS public.subscription_changes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  from_plan text NOT NULL,
  to_plan text NOT NULL,
  change_type text NOT NULL CHECK (change_type IN ('upgrade', 'downgrade')),
  changed_at timestamptz DEFAULT now(),
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_changes_user ON public.subscription_changes(user_id);
CREATE INDEX IF NOT EXISTS idx_subscription_changes_date ON public.subscription_changes(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_changes_type ON public.subscription_changes(change_type);

ALTER TABLE public.subscription_changes ENABLE ROW LEVEL SECURITY;

CREATE POLICY subscription_changes_select_own ON public.subscription_changes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY subscription_changes_insert_system ON public.subscription_changes
  FOR INSERT WITH CHECK (true);
