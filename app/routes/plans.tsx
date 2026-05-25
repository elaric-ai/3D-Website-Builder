/**
 * Plans & Credits Page
 * Shows subscription plans and credit usage
 */

import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData } from '@remix-run/react';
import { requireAuth } from '~/lib/.server/auth.server';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import { AnimatedButton } from '~/components/ui/AnimatedButton';
import React from 'react';

export const meta: MetaFunction = () => {
  return [
    { title: 'Plans & Credits - Elaric AI' },
    { name: 'description', content: 'Manage your subscription and credits' }
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { user, headers } = await requireAuth(request, context.cloudflare.env);
  const { getCreditBalance } = await import('~/lib/.server/credits/balance');
  const { getPlanConfig } = await import('~/lib/.server/credits/plan-config');
  
  // Get real credit balance
  const balance = await getCreditBalance(user.id, context.cloudflare.env);
  
  // Load plan configuration from environment
  const plans = getPlanConfig(context.cloudflare.env);
  
  return json({
    user,
    currentPlan: balance?.plan || 'free',
    creditsUsed: balance?.usedCredits || 0,
    creditsTotal: balance?.totalCredits ?? 0,
    plans,
  }, { headers });
}

export default function PlansPage() {
  const { user, currentPlan, creditsUsed, creditsTotal, plans } = useLoaderData<typeof loader>();
  const creditsPercentage = (creditsUsed / creditsTotal) * 100;
  const [isUpgrading, setIsUpgrading] = React.useState(false);
  const [upgradeError, setUpgradeError] = React.useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);
  const [autoSyncAttempted, setAutoSyncAttempted] = React.useState(false);

  // DISABLED: Auto-sync for webhook testing
  // Webhooks are now the primary method
  // If plan doesn't update after payment, use "Sync Subscription Now" button
  React.useEffect(() => {
    // Just log that we're relying on webhooks
    if (typeof window === 'undefined') return;
    
    const urlParams = new URLSearchParams(window.location.search);
    const isSuccess = urlParams.get('success') === 'true';
    
    if (isSuccess) {
      console.log('[WEBHOOK-MODE] Payment successful! Waiting for webhook to update subscription...');
      console.log('[WEBHOOK-MODE] If plan doesn\'t update in 5 seconds, use "Sync Subscription Now" button');
    }
  }, []);

  const handlePlanChange = async (newPlan: string) => {
    // Prevent changing to current plan
    if (newPlan === currentPlan) {
      return;
    }

    setIsUpgrading(true);
    setUpgradeError(null);

    try {
      // All plans go through Stripe Checkout
      const response = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: newPlan }),
      });

      const data = await response.json();

      if (data.success && data.url) {
        // Redirect to Stripe Checkout
        window.location.href = data.url;
      } else {
        setUpgradeError(data.error || 'Failed to create checkout session');
        setIsUpgrading(false);
      }
    } catch (error) {
      console.error('Error upgrading plan:', error);
      setUpgradeError('An unexpected error occurred');
      setIsUpgrading(false);
    }
  };

  const handleManageSubscription = async () => {
    setIsUpgrading(true);
    setUpgradeError(null);

    try {
      const response = await fetch('/api/stripe/create-portal', {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success && data.url) {
        // Redirect to Stripe Customer Portal
        window.location.href = data.url;
      } else {
        setUpgradeError(data.error || 'Failed to open billing portal');
        setIsUpgrading(false);
      }
    } catch (error) {
      console.error('Error opening portal:', error);
      setUpgradeError('An unexpected error occurred');
      setIsUpgrading(false);
    }
  };

  const handleManualSync = async () => {
    setIsUpgrading(true);
    setUpgradeError(null);

    try {
      const response = await fetch('/api/stripe/manual-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      });

      const data = await response.json();

      if (data.success) {
        // Reload page to show updated subscription
        window.location.reload();
      } else {
        setUpgradeError(data.error || 'Failed to sync subscription');
        setIsUpgrading(false);
      }
    } catch (error) {
      console.error('Error syncing subscription:', error);
      setUpgradeError('An unexpected error occurred');
      setIsUpgrading(false);
    }
  };

  return (
    <div className="flex h-screen bg-bolt-elements-background-depth-1">
      {/* Desktop Sidebar - Always visible */}
      <div className="hidden md:block">
        <ClientOnly>{() => <Menu sticky={true} />}</ClientOnly>
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
          />
          {/* Sidebar */}
          <div className="fixed left-0 top-0 h-full w-[280px] z-50 md:hidden">
            <ClientOnly>{() => <Menu sticky={true} />}</ClientOnly>
          </div>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-bolt-elements-background-depth-2 border-b border-bolt-elements-borderColor flex-shrink-0">
          <div className="px-3 sm:px-6 py-2 sm:py-3">
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Mobile Hamburger */}
              <button
                onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                className="md:hidden p-1.5 sm:p-2 hover:bg-bolt-elements-background-depth-3 rounded-lg transition-colors bg-transparent"
                title="Toggle menu"
              >
                <div className="i-ph:list text-lg sm:text-xl text-bolt-elements-textPrimary" />
              </button>
              
              <h1 className="text-base sm:text-lg font-semibold text-bolt-elements-textPrimary">Plans & Credits</h1>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-6 py-8">
            {/* Error Message */}
            {upgradeError && (
              <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 mb-6">
                <div className="flex items-center gap-2 text-red-500">
                  <div className="i-ph:warning-circle text-xl" />
                  <span className="font-medium">{upgradeError}</span>
                </div>
              </div>
            )}

            {/* Loading Overlay */}
            {isUpgrading && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-bolt-elements-background-depth-2 rounded-lg p-8 border border-bolt-elements-borderColor">
                  <div className="flex items-center gap-3">
                    <div className="animate-spin i-ph:spinner text-2xl text-bolt-elements-textPrimary" />
                    <span className="text-bolt-elements-textPrimary">Updating your plan...</span>
                  </div>
                </div>
              </div>
            )}

            {/* Success/Cancel Messages */}
            {typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('success') === 'true' && (
              <div className="bg-green-500/10 border border-green-500/50 rounded-lg p-4 mb-6">
                <div className="flex items-center gap-2 text-green-500">
                  <div className="i-ph:check-circle text-xl" />
                  <span className="font-medium">Payment successful! Your subscription is now active.</span>
                </div>
                {/* COMMENTED OUT: Manual sync button - webhooks handle this automatically now */}
                {/* <div className="text-sm text-bolt-elements-textSecondary">
                  If your plan hasn't updated yet, click the button below to manually sync:
                </div>
                <AnimatedButton
                  text="Sync Subscription Now"
                  variant="primary"
                  onClick={handleManualSync}
                  className="w-full md:w-auto"
                /> */}
              </div>
            )}
            
            {typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('canceled') === 'true' && (
              <div className="bg-yellow-500/10 border border-yellow-500/50 rounded-lg p-4 mb-6">
                <div className="flex items-center gap-2 text-yellow-500">
                  <div className="i-ph:warning text-xl" />
                  <span className="font-medium">Payment was canceled. You can try again anytime.</span>
                </div>
              </div>
            )}

            {/* Manage Subscription Button (for all paid plans) */}
            {currentPlan !== 'free' && (
              <div className="mb-6">
                <AnimatedButton
                  text="Manage Subscription"
                  variant="secondary"
                  onClick={handleManageSubscription}
                  className="w-full md:w-65"
                  style={{ backgroundColor: '#1E3778' }}
                />
              </div>
            )}

            {/* Current Usage Card */}
            <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-semibold text-bolt-elements-textPrimary mb-1">Current Usage</h2>
                  {currentPlan === 'free' ? (
                    <p className="text-sm text-bolt-elements-textSecondary">
                      No active plan — purchase a plan to get credits
                    </p>
                  ) : (
                    <p className="text-sm text-bolt-elements-textSecondary">
                      {creditsUsed.toLocaleString()} of {creditsTotal.toLocaleString()} credits used this month
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-3xl font-bold text-bolt-elements-textPrimary">
                    {currentPlan === 'free' ? '—' : (creditsTotal - creditsUsed > 0 ? (creditsTotal - creditsUsed).toLocaleString() : 0)}
                  </div>
                  <div className="text-sm text-bolt-elements-textSecondary">credits remaining</div>
                </div>
              </div>
              
              {/* Progress Bar */}
              <div className="relative w-full h-3 bg-bolt-elements-background-depth-3 rounded-full overflow-hidden">
                <div 
                  className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-purple-600 transition-all duration-300"
                  style={{ width: currentPlan === 'free' ? '0%' : `${Math.min(creditsPercentage, 100)}%` }}
                />
              </div>
              
              <div className="flex items-center justify-between mt-2 text-xs text-bolt-elements-textSecondary">
                <span>0</span>
                <span>{currentPlan === 'free' ? '—' : creditsTotal.toLocaleString()}</span>
              </div>

              {/* Credit Policy Points */}
              {currentPlan !== 'free' && (
                <div className="mt-4 pt-4 border-t border-bolt-elements-borderColor space-y-2">
                  <div className="flex items-start gap-2 text-sm text-bolt-elements-textSecondary">
                    <div className="i-ph:check-circle text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>Monthly credits used first</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm text-bolt-elements-textSecondary">
                    <div className="i-ph:check-circle text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>No credits will rollover</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm text-bolt-elements-textSecondary">
                    <div className="i-ph:check-circle text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>Credits reset on 1st of each month</span>
                  </div>
                </div>
              )}
            </div>

            {/* Title */}
            <div className="text-center mb-12 mt-6">
              <h1 className="text-5xl font-bold mb-4 text-bolt-elements-textPrimary">What will it cost?</h1>
              <p className="text-xl text-bolt-elements-textSecondary">Choose a plan to get started</p>
            </div>

            {/* Pricing Cards - Responsive: stacked on mobile, side-by-side on desktop */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-center mb-8 pt-6 gap-4 md:gap-0">
              {/* Cruise Plan */}
              <div className={`w-full md:w-72 bg-gradient-to-br from-black via-gray-950 to-black md:rounded-l-2xl rounded-2xl md:rounded-r-none p-8 md:border-r-0 border transition-all relative group ${
                currentPlan === 'cruise' ? 'border-[#C8F5E8] border-2' : 'border-gray-800 hover:border-gray-700'
              }`}>
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-white/2 to-transparent opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none"></div>
                <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
                
                {/* Current Plan Badge */}
                {currentPlan === 'cruise' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <div className="px-3 py-1 bg-[#C8F5E8] text-black text-xs font-bold rounded-full">
                      CURRENT PLAN
                    </div>
                  </div>
                )}
                
                <div className="relative z-10">
                  <h2 className="text-2xl font-semibold mb-2 text-white">{plans.cruise.name}</h2>
                  <div className="mb-4">
                    <span className="text-5xl font-bold text-white">${plans.cruise.price}</span>
                    <span className="text-gray-400 ml-2">/{plans.cruise.period === 'month' ? 'mo' : 'day'}</span>
                  </div>
                  <p className="text-gray-400 mb-8">{plans.cruise.description}</p>
                  
                  <AnimatedButton 
                    text={currentPlan === 'cruise' ? 'Current Plan' : 'Get Started'}
                    variant="secondary"
                    className="w-full"
                    disabled={currentPlan === 'cruise'}
                    onClick={() => handlePlanChange('cruise')}
                  />
                </div>
              </div>

              {/* Accelerate Plan */}
              <div className={`w-full md:w-80 bg-gradient-to-br from-black via-gray-950 to-black p-10 transition-all md:transform md:scale-105 z-10 rounded-2xl shadow-2xl relative group ${
                currentPlan === 'accelerate' ? 'border-[#C8F5E8] border-2' : 'border-2 border-[#C8F5E8] hover:border-[#B0EDD9]'
              }`}>
                <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-white/5 to-transparent opacity-50 group-hover:opacity-70 transition-opacity pointer-events-none"></div>
                <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/10 to-transparent pointer-events-none"></div>
                <div className="absolute -top-20 -right-20 w-40 h-40 bg-[#C8F5E8]/20 rounded-full blur-3xl pointer-events-none"></div>
                
                <div className="relative z-10">
                  <div className="inline-block bg-[#C8F5E8] text-black text-xs font-bold px-3 py-1 rounded-full mb-3">
                    {currentPlan === 'accelerate' ? 'CURRENT PLAN' : 'POPULAR'}
                  </div>
                  <h2 className="text-2xl font-semibold mb-2 text-white">{plans.accelerate.name}</h2>
                  <div className="mb-4">
                    <span className="text-5xl font-bold text-white">${plans.accelerate.price}</span>
                    <span className="text-gray-400 ml-2">/{plans.accelerate.period === 'month' ? 'mo' : 'day'}</span>
                  </div>
                  <p className="text-gray-400 mb-8">{plans.accelerate.description}</p>
                  
                  <AnimatedButton 
                    text={currentPlan === 'accelerate' ? 'Current Plan' : 'Upgrade'}
                    variant="primary"
                    className="w-full"
                    disabled={currentPlan === 'accelerate'}
                    onClick={() => handlePlanChange('accelerate')}
                  />
                </div>
              </div>

              {/* Take Off Plan */}
              <div className={`w-full md:w-72 bg-gradient-to-br from-black via-gray-950 to-black md:rounded-r-2xl rounded-2xl md:rounded-l-none p-8 md:border-l-0 border transition-all relative group ${
                currentPlan === 'takeoff' ? 'border-[#C8F5E8] border-2' : 'border-gray-800 hover:border-gray-700'
              }`}>
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-white/2 to-transparent opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none"></div>
                <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
                
                {/* Current Plan Badge */}
                {currentPlan === 'takeoff' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <div className="px-3 py-1 bg-[#C8F5E8] text-black text-xs font-bold rounded-full">
                      CURRENT PLAN
                    </div>
                  </div>
                )}
                
                <div className="relative z-10">
                  <h2 className="text-2xl font-semibold mb-2 text-white">{plans.takeoff.name}</h2>
                  <div className="mb-4">
                    <span className="text-5xl font-bold text-white">${plans.takeoff.price}</span>
                    <span className="text-gray-400 ml-2">/{plans.takeoff.period === 'month' ? 'mo' : 'day'}</span>
                  </div>
                  <p className="text-gray-400 mb-8">{plans.takeoff.description}</p>
                  
                  <AnimatedButton 
                    text={currentPlan === 'takeoff' ? 'Current Plan' : 'Upgrade'}
                    variant="secondary"
                    className="w-full"
                    disabled={currentPlan === 'takeoff'}
                    onClick={() => handlePlanChange('takeoff')}
                  />
                </div>
              </div>
            </div>

            {/* Billing Disclaimer */}
            <div className="text-center mb-8">
              <p className="text-sm text-gray-400">
                Note: Upgrades are prorated. Downgrades take effect at the end of your current billing period. No refunds for downgrades.
              </p>
            </div>

            {/* Enterprise Card */}
            <div className="bg-gradient-to-br from-black via-gray-950 to-black rounded-2xl p-8 border border-gray-800 hover:border-gray-700 transition-all relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-white/2 to-transparent opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none"></div>
              <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
              
              <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <h2 className="text-2xl font-semibold mb-2 text-white">Enterprise</h2>
                  <p className="text-gray-400">
                    For teams that need custom limits, enterprise security,<br />
                    and dedicated support.
                  </p>
                </div>
                <AnimatedButton 
                  text="Contact sales" 
                  variant="static"
                  style={{ minWidth: '200px' }}
                  onClick={() => window.location.href = 'mailto:contact@elaric.ai?subject=Enterprise Plan Inquiry'}
                />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
