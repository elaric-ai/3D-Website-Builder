/**
 * Subscription Plan Configuration (Environment-Variable Driven)
 * 
 * Update plan credits and pricing via environment variables
 * without modifying code.
 */

export interface PlanConfig {
  id: string;
  name: string;
  price: number;
  credits: number;
  period: 'day' | 'month';
  description: string;
}

/**
 * Get plan configuration from environment variables
 */
export function getPlanConfig(env?: Record<string, string>): Record<string, PlanConfig> {
  // Helper to get env value with fallback
  const getEnv = (key: string, fallback: string): string => {
    const value = env?.[key] || process.env[key] || fallback;
    console.log(`[PLAN-CONFIG] ${key}:`, value, `(from ${env?.[key] ? 'env param' : process.env[key] ? 'process.env' : 'fallback'})`);
    return value;
  };

  console.log('[PLAN-CONFIG] Loading plan configuration...');
  console.log('[PLAN-CONFIG] env object keys:', env ? Object.keys(env).filter(k => k.startsWith('PLAN_')).join(', ') : 'none');

  const cruiseCredits = parseInt(getEnv('PLAN_CRUISE_CREDITS', '300'));
  const cruisePeriod = getEnv('PLAN_CRUISE_PERIOD', 'month') as 'day' | 'month';
  const cruisePrice = parseInt(getEnv('PLAN_CRUISE_PRICE', '9'));

  const accelerateCredits = parseInt(getEnv('PLAN_ACCELERATE_CREDITS', '4000'));
  const acceleratePeriod = getEnv('PLAN_ACCELERATE_PERIOD', 'month') as 'day' | 'month';
  const acceleratePrice = parseInt(getEnv('PLAN_ACCELERATE_PRICE', '40'));

  const takeoffCredits = parseInt(getEnv('PLAN_TAKEOFF_CREDITS', '20000'));
  const takeoffPeriod = getEnv('PLAN_TAKEOFF_PERIOD', 'month') as 'day' | 'month';
  const takeoffPrice = parseInt(getEnv('PLAN_TAKEOFF_PRICE', '200'));

  console.log('[PLAN-CONFIG] ✅ Configuration loaded:', {
    cruise: { credits: cruiseCredits, period: cruisePeriod, price: cruisePrice },
    accelerate: { credits: accelerateCredits, period: acceleratePeriod, price: acceleratePrice },
    takeoff: { credits: takeoffCredits, period: takeoffPeriod, price: takeoffPrice },
  });

  return {
    cruise: {
      id: 'cruise',
      name: 'Cruise',
      price: cruisePrice,
      credits: cruiseCredits,
      period: cruisePeriod,
      description: `${cruiseCredits} credits/ ${cruisePeriod}`,
    },
    accelerate: {
      id: 'accelerate',
      name: 'Accelerate',
      price: acceleratePrice,
      credits: accelerateCredits,
      period: acceleratePeriod,
      description: `${accelerateCredits.toLocaleString()} credits/ ${acceleratePeriod === 'month' ? 'mo' : 'day'}`,
    },
    takeoff: {
      id: 'takeoff',
      name: 'Take Off',
      price: takeoffPrice,
      credits: takeoffCredits,
      period: takeoffPeriod,
      description: `${takeoffCredits.toLocaleString()} credits/ ${takeoffPeriod === 'month' ? 'mo' : 'day'}`,
    },
  };
}

/**
 * Get a specific plan configuration
 */
export function getPlan(planId: string, env?: Record<string, string>): PlanConfig | null {
  const plans = getPlanConfig(env);
  return plans[planId] || null;
}
