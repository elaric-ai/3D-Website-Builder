/**
 * User Profile Page
 * Shows user details and settings
 */

import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData } from '@remix-run/react';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import React from 'react';

export const meta: MetaFunction = () => {
  return [
    { title: 'Profile - Elaric AI' },
    { name: 'description', content: 'Manage your profile and settings' }
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { user, headers } = await requireAuth(request, context.cloudflare.env);
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  // Get user's project count
  const { count: projectCount } = await supabase
    .from('projects')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id as string)
    .neq('status', 'deleted' as string);
  
  // Get user's subscription info and avatar
  const { data: userProfile } = await supabase
    .from('users')
    .select('subscription_tier, subscription_status, created_at, avatar_url')
    .eq('id', user.id as string)
    .single();
  
  // Get credit balance
  const { getCreditBalance } = await import('~/lib/.server/credits/balance');
  const balance = await getCreditBalance(user.id, context.cloudflare.env as Record<string, string>);
  
  const tier = (userProfile as any)?.subscription_tier || 'cruise';
  const subStatus = (userProfile as any)?.subscription_status || 'active';
  const avatarUrl = (userProfile as any)?.avatar_url;
  
  // Merge avatar_url into user metadata
  const userWithAvatar = {
    ...user,
    user_metadata: {
      ...user.user_metadata,
      picture: avatarUrl || user.user_metadata?.picture,
    }
  };
  
  return json({
    user: userWithAvatar,
    projectCount: projectCount || 0,
    subscriptionTier: tier,
    subscriptionStatus: subStatus,
    creditsUsed: balance?.usedCredits || 0,
    creditsTotal: balance?.totalCredits || 400,
  }, { headers });
}

export default function ProfilePage() {
  const { user, projectCount, subscriptionTier, subscriptionStatus, creditsUsed, creditsTotal } = useLoaderData<typeof loader>();
  const [isEditing, setIsEditing] = React.useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  // Map subscription tier to display name
  const tierNames: Record<string, string> = {
    cruise: 'Cruise',
    accelerate: 'Accelerate',
    takeoff: 'Take Off',
    free: 'Free',
    pro: 'Pro',
    enterprise: 'Enterprise',
  };

  // Map subscription status to display name and color
  const statusConfig: Record<string, { label: string; color: string }> = {
    active: { label: 'Active', color: 'green' },
    cancelled: { label: 'Cancelled', color: 'red' },
    past_due: { label: 'Past Due', color: 'yellow' },
    paused: { label: 'Paused', color: 'orange' },
  };

  const status = statusConfig[subscriptionStatus] || { label: 'Unknown', color: 'gray' };
  const creditsPercentage = (creditsUsed / creditsTotal) * 100;
  
  // Generate initials: first letter of first and last name, or first letter of email
  let initials = 'U';
  const fullName = user.user_metadata?.full_name;
  if (fullName) {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) {
      initials = (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    } else {
      initials = parts[0][0].toUpperCase();
    }
  } else if (user.email) {
    initials = user.email[0].toUpperCase();
  }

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
        <header className="flex-shrink-0" style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="px-3 sm:px-6 py-2 sm:py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                  className="md:hidden p-1.5 rounded-lg transition-colors"
                  style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)' }}
                  title="Toggle menu"
                >
                  <div className="i-ph:list text-lg" />
                </button>
                <h1 className="text-base font-semibold text-white">Profile</h1>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto" style={{ background: '#080808' }}>
          <div className="max-w-4xl mx-auto px-6 py-8">
            {/* Profile Header Card */}
            <div className="rounded-xl overflow-hidden mb-6" style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="h-28" style={{ background: 'linear-gradient(135deg, #1e3778 0%, #162d5a 100%)' }} />
              <div className="px-6 pb-6">
                <div className="flex items-end gap-4 -mt-14">
                  <div className="w-28 h-28 rounded-full flex items-center justify-center text-white text-3xl font-bold overflow-hidden flex-shrink-0" style={{ background: 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 100%)', border: '4px solid #0d0d0d' }}>
                    {user.user_metadata?.picture ? (
                      <img src={`/api/proxy-image?url=${encodeURIComponent(user.user_metadata.picture)}`} alt={user.email || 'User'} className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                    ) : (<span>{initials}</span>)}
                  </div>
                  <div className="flex-1 mt-14 mb-2">
                    <h2 className="text-2xl font-bold text-white">{user.email?.split('@')[0] || 'User'}</h2>
                    <p style={{ color: 'rgba(255,255,255,0.5)' }}>{user.email}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {[
                { icon: 'i-ph:folder', color: '#3b82f6', label: 'Projects', value: projectCount },
                { icon: 'i-ph:calendar', color: '#10b981', label: 'Member Since', value: new Date(user.created_at || Date.now()).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) },
                { icon: 'i-ph:crown', color: '#a855f7', label: 'Plan', value: tierNames[subscriptionTier] || subscriptionTier },
              ].map(({ icon, color, label, value }) => (
                <div key={label} className="rounded-xl p-5" style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: `${color}15` }}>
                      <div className={`${icon} text-lg`} style={{ color }} />
                    </div>
                    <div>
                      <div className="text-xl font-bold text-white">{value}</div>
                      <div className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>{label}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Credits Usage */}
            <div className="rounded-xl p-6 mb-6" style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 className="text-base font-semibold text-white mb-4">Credits Usage</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-white">Credits Used</div>
                    <div className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>{creditsUsed.toLocaleString()} of {creditsTotal.toLocaleString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-white">{creditsTotal - creditsUsed > 0 ? (creditsTotal - creditsUsed).toLocaleString() : 0}</div>
                    <div className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>remaining</div>
                  </div>
                </div>
                <div className="relative w-full h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-purple-600 transition-all duration-300" style={{ width: `${Math.min(creditsPercentage, 100)}%` }} />
                </div>
              </div>
            </div>

            {/* Account Details */}
            <div className="rounded-xl p-6 mb-6" style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 className="text-base font-semibold text-white mb-4">Account Details</h3>
              <div className="space-y-3">
                {[
                  { label: 'Email', value: user.email, badge: { text: 'Verified', color: '#10b981' } },
                  { label: 'Subscription Status', value: status.label, badge: { text: status.label, color: status.color === 'green' ? '#10b981' : '#ef4444' } },
                  { label: 'User ID', value: user.id, mono: true },
                  { label: 'Account Created', value: new Date(user.created_at || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) },
                ].map(({ label, value, badge, mono }) => (
                  <div key={label} className="flex items-center justify-between py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <div>
                      <div className="text-sm font-medium text-white">{label}</div>
                      <div className={`text-xs ${mono ? 'font-mono' : ''}`} style={{ color: 'rgba(255,255,255,0.45)' }}>{value}</div>
                    </div>
                    {badge && (
                      <div className="px-2.5 py-1 text-xs rounded-full font-medium" style={{ background: `${badge.color}15`, color: badge.color }}>
                        {badge.text}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-xl p-6" style={{ background: 'linear-gradient(135deg, #1a0a0a 0%, #0d0505 100%)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <h3 className="text-base font-semibold text-red-400 mb-4">Danger Zone</h3>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-white">Delete Account</div>
                  <div className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>Permanently delete your account and all data</div>
                </div>
                <button className="px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors" style={{ background: '#dc2626' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = '#b91c1c')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = '#dc2626')}
                >
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
