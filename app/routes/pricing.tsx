import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData, useNavigate } from '@remix-run/react';
import { useStore } from '@nanostores/react';
import { ClientOnly } from 'remix-utils/client-only';
import { Header } from '~/components/header/Header.client';
import { Menu } from '~/components/sidebar/Menu.client';
import { AnimatedButton } from '~/components/ui/AnimatedButton';
import { themeStore } from '~/lib/stores/theme';
import { useState } from 'react';

export const meta: MetaFunction = () => {
  return [{ title: 'Pricing - Elaric AI' }, { name: 'description', content: 'Choose the perfect plan for your needs' }];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Load plan configuration from environment
  const { getPlanConfig } = await import('~/lib/.server/credits/plan-config');
  const plans = getPlanConfig(context.cloudflare.env);
  
  // Try to get user auth, but don't require it (pricing page is public)
  try {
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (user) {
      const { getCreditBalance } = await import('~/lib/.server/credits/balance');
      const balance = await getCreditBalance(user.id, context.cloudflare.env as any);
      
      return json({
        isLoggedIn: true,
        currentPlan: balance?.plan || 'cruise',
        plans,
      });
    }
  } catch (error) {
    // User not logged in, that's fine for pricing page
  }
  
  return json({
    isLoggedIn: false,
    currentPlan: null,
    plans,
  });
}

export default function Pricing() {
  const { isLoggedIn, currentPlan, plans } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const theme = useStore(themeStore);
  const isDarkTheme = theme === 'dark';

  const handleUpgrade = (plan: string) => {
    if (!isLoggedIn) {
      navigate('/auth/sign-in');
    } else if (plan === 'cruise') {
      // Free plan - go to plans page
      navigate('/plans');
    } else {
      // Paid plans - redirect to Stripe Checkout
      fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      })
        .then(res => res.json())
        .then(data => {
          if (data.success && data.url) {
            window.location.href = data.url;
          } else {
            navigate('/plans');
          }
        })
        .catch(() => {
          navigate('/plans');
        });
    }
  };
  
  return (
    <div className="flex flex-col min-h-screen w-full bg-bolt-elements-background-depth-1">
      <ClientOnly fallback={
        <div className="h-[var(--header-height)] bg-bolt-elements-background-depth-1 border-b border-bolt-elements-borderColor" />
      }>
        {() => <Header />}
      </ClientOnly>
      
      {isLoggedIn && <ClientOnly>{() => <Menu />}</ClientOnly>}
      
      {/* Pricing Content */}
      <div className="flex-1">
        <div className="max-w-6xl mx-auto px-6 py-20">
          {/* Title */}
          <div className="text-center mb-16">
            <h1 className="text-5xl font-bold mb-4 text-bolt-elements-textPrimary">What will it cost?</h1>
            <p className="text-xl text-bolt-elements-textSecondary">Start free, accelerate as you grow</p>
          </div>

          {/* Pricing Cards - Touching each other with middle card bigger */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-center mb-8 max-w-5xl mx-auto gap-4 md:gap-0 pt-4">
            {/* Cruise Plan */}
            <div className={`w-full md:w-72 bg-gradient-to-br from-black via-gray-950 to-black rounded-2xl md:rounded-l-2xl md:rounded-r-none p-8 border md:border-r-0 transition-all relative group ${
              currentPlan === 'cruise' ? 'border-[#C8F5E8] border-2' : 'border-gray-800 hover:border-gray-700'
            }`} style={{ overflow: currentPlan === 'cruise' ? 'visible' : 'hidden' }}>
              {/* Glossy shine effect */}
              <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-white/2 to-transparent opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none"></div>
              <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
              
              {/* Current Plan Badge */}
              {currentPlan === 'cruise' && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <div className="px-3 py-1 bg-[#C8F5E8] text-black text-xs font-bold rounded-full whitespace-nowrap">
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
                  text={currentPlan === 'cruise' ? 'Current Plan' : 'Try for free'}
                  variant="secondary"
                  className="w-full"
                  disabled={currentPlan === 'cruise'}
                  onClick={() => {
                    if (!isLoggedIn) {
                      navigate('/auth/sign-in');
                    } else {
                      navigate('/plans');
                    }
                  }}
                />
              </div>
            </div>

            {/* Accelerate Plan - Bigger and prominent */}
            <div className={`w-full md:w-80 bg-gradient-to-br from-black via-gray-950 to-black p-10 transition-all md:transform md:scale-105 z-10 rounded-2xl shadow-2xl relative overflow-hidden group ${
              currentPlan === 'accelerate' ? 'border-[#C8F5E8] border-2' : 'border-2 border-[#C8F5E8] hover:border-[#B0EDD9]'
            }`}>
              {/* Enhanced glossy shine effect */}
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
                  onClick={() => handleUpgrade('accelerate')}
                />
              </div>
            </div>

            {/* Take Off Plan */}
            <div className={`w-full md:w-72 bg-gradient-to-br from-black via-gray-950 to-black rounded-2xl md:rounded-r-2xl md:rounded-l-none p-8 border md:border-l-0 transition-all relative group ${
              currentPlan === 'takeoff' ? 'border-[#C8F5E8] border-2' : 'border-gray-800 hover:border-gray-700'
            }`} style={{ overflow: currentPlan === 'takeoff' ? 'visible' : 'hidden' }}>
              {/* Glossy shine effect */}
              <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-white/2 to-transparent opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none"></div>
              <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
              
              {/* Current Plan Badge */}
              {currentPlan === 'takeoff' && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <div className="px-3 py-1 bg-[#C8F5E8] text-black text-xs font-bold rounded-full whitespace-nowrap">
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
                  onClick={() => handleUpgrade('takeoff')}
                />
              </div>
            </div>
          </div>

          {/* Enterprise Card */}
          <div className="bg-gradient-to-br from-black via-gray-950 to-black rounded-2xl p-8 border border-gray-800 hover:border-gray-700 transition-all max-w-5xl mx-auto relative overflow-hidden group">
            {/* Glossy shine effect */}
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
      </div>

      {/* Footer */}
      <footer className="w-full bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary py-12 px-6 border-t border-bolt-elements-borderColor">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8 mb-8">
            {/* Logo Section */}
            <div className="flex flex-col items-start">
              <img 
                src={isDarkTheme ? "/elariclogo.png?v=dark" : "/elaric-light.png?v=light"} 
                alt="Elaric Logo" 
                className="h-34 w-auto mb-4 transition-opacity duration-300"
              />
            </div>
            
            {/* Company Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Company</h3>
              <ul className="space-y-2">
                <li>
                  <a href="/#faq-section" className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>
            
            {/* Product Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Product</h3>
              <ul className="space-y-2">
                <li>
                  <a href="/pricing" className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors">
                    Pricing
                  </a>
                </li>
              </ul>
            </div>
            
            {/* Follow Us Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Follow Us</h3>
              <div className="flex gap-4">
                <a 
                  href="https://www.linkedin.com/company/elaric/" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                >
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                  </svg>
                </a>
                <a 
                  href="https://www.facebook.com/profile.php?id=61577974927503" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                >
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/>
                  </svg>
                </a>
                <a 
                  href="https://www.instagram.com/elaricai" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                >
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                  </svg>
                </a>
              </div>
            </div>
            
            {/* Contact Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Contact</h3>
              <div className="flex flex-col gap-0.5">
                <a href="mailto:alokver19@gmail.com" className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors text-sm">
                  contact@elaric.ai
                </a>
              </div>
            </div>
          </div>
          
          {/* Bottom Section */}
          <div className="border-t border-bolt-elements-borderColor pt-6 flex flex-col md:flex-row justify-between items-center text-sm text-bolt-elements-textSecondary">
            <div className="flex gap-6 mb-4 md:mb-0">
              <a href="/terms" className="hover:text-bolt-elements-textPrimary transition-colors">
                Terms of Service
              </a>
              <a href="/privacy" className="hover:text-bolt-elements-textPrimary transition-colors">
                Privacy Policy
              </a>
            </div>
            <div>
              © 2026 Elaric AI Pvt.Ltd.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
