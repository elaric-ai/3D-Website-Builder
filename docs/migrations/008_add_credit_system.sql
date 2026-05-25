CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  amount numeric(10, 6) NOT NULL,
  type text NOT NULL CHECK (type IN ('deduction', 'allocation', 'refund')),
  description text NOT NULL,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_transactions_user ON public.credit_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_transactions_created ON public.credit_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_transactions_type ON public.credit_transactions(type);
CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_date ON public.credit_transactions(user_id, created_at DESC);

ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY credit_transactions_select_own ON public.credit_transactions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY credit_transactions_insert_system ON public.credit_transactions
  FOR INSERT WITH CHECK (true);

CREATE OR REPLACE FUNCTION get_daily_credit_balance(p_user_id uuid)
RETURNS jsonb AS $$
DECLARE
  v_plan text;
  v_total_credits numeric;
  v_used_credits numeric;
  v_remaining_credits numeric;
  v_reset_date timestamptz;
BEGIN
  SELECT subscription_tier INTO v_plan
  FROM users WHERE id = p_user_id;
  
  v_total_credits := CASE v_plan
    WHEN 'cruise' THEN 10
    WHEN 'accelerate' THEN 4000
    WHEN 'takeoff' THEN 20000
    WHEN 'enterprise_plus' THEN 100000
    ELSE 10
  END;
  
  IF v_plan = 'cruise' THEN
    SELECT COALESCE(SUM(ABS(amount)), 0) INTO v_used_credits
    FROM credit_transactions
    WHERE user_id = p_user_id
      AND type = 'deduction'
      AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC')
      AND created_at < date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day';
    
    v_reset_date := date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day';
  ELSE
    SELECT COALESCE(SUM(ABS(amount)), 0) INTO v_used_credits
    FROM credit_transactions
    WHERE user_id = p_user_id
      AND type = 'deduction'
      AND created_at >= date_trunc('month', now() AT TIME ZONE 'UTC')
      AND created_at < date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month';
    
    v_reset_date := date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month';
  END IF;
  
  v_remaining_credits := GREATEST(0, v_total_credits - v_used_credits);
  
  RETURN jsonb_build_object(
    'userId', p_user_id,
    'totalCredits', v_total_credits,
    'usedCredits', v_used_credits,
    'remainingCredits', v_remaining_credits,
    'resetDate', v_reset_date,
    'plan', v_plan
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_credit_usage_summary(
  p_user_id uuid,
  p_start_date timestamptz DEFAULT now() - interval '30 days',
  p_end_date timestamptz DEFAULT now()
)
RETURNS jsonb AS $$
DECLARE
  v_total_deductions numeric;
  v_total_allocations numeric;
  v_transaction_count int;
  v_daily_usage jsonb;
BEGIN
  SELECT 
    COALESCE(SUM(CASE WHEN type = 'deduction' THEN ABS(amount) ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'allocation' THEN amount ELSE 0 END), 0),
    COUNT(*)
  INTO v_total_deductions, v_total_allocations, v_transaction_count
  FROM credit_transactions
  WHERE user_id = p_user_id
    AND created_at >= p_start_date
    AND created_at <= p_end_date;
  
  SELECT jsonb_agg(
    jsonb_build_object(
      'date', date,
      'credits', credits
    ) ORDER BY date DESC
  ) INTO v_daily_usage
  FROM (
    SELECT 
      date_trunc('day', created_at)::date as date,
      SUM(ABS(amount)) as credits
    FROM credit_transactions
    WHERE user_id = p_user_id
      AND type = 'deduction'
      AND created_at >= p_start_date
      AND created_at <= p_end_date
    GROUP BY date_trunc('day', created_at)
  ) daily;
  
  RETURN jsonb_build_object(
    'totalDeductions', v_total_deductions,
    'totalAllocations', v_total_allocations,
    'transactionCount', v_transaction_count,
    'dailyUsage', COALESCE(v_daily_usage, '[]'::jsonb)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
