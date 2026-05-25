/**
 * Sign Up Route
 * Supabase authentication sign-up page
 */

'use client';

import { json, redirect, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { Form, useActionData, useNavigation } from '@remix-run/react';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { useStore } from '@nanostores/react';
import { themeStore } from '~/lib/stores/theme';
import { useState }from 'react';

export const meta: MetaFunction = () => {
  return [
    { title: 'Sign Up - Elaric AI' },
    { name: 'description', content: 'Create your Elaric AI account' }
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  const { data: { user } } = await supabase.auth.getUser();
  
  if (user) {
    return redirect('/', { headers });
  }
  
  return json({}, { headers });
}

export async function action({ request, context }: ActionFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  const formData = await request.formData();
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  const fullName = formData.get('fullName') as string;
  
  if (!email || !password) {
    return json(
      { error: 'Email and password are required' },
      { status: 400, headers }
    );
  }
  
  if (password.length < 8) {
    return json(
      { error: 'Password must be at least 8 characters long' },
      { status: 400, headers }
    );
  }
  
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName || null,
      },
      emailRedirectTo: undefined, // Disable email confirmation redirect
    },
  });
  
  if (error) {
    return json(
      { error: error.message },
      { status: 400, headers }
    );
  }
  
  // Check if email confirmation is required
  if (data.user && !data.session) {
    return json(
      { 
        success: true,
        message: 'Please check your email to confirm your account'
      },
      { headers }
    );
  }
  
  return redirect('/', { headers });
}

export default function SignUpPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const theme = useStore(themeStore);
  const isDarkTheme = theme === 'dark';
  const isSubmitting = navigation.state === 'submitting';
  const [showPassword, setShowPassword] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const hasError = actionData && 'error' in actionData;
  const hasSuccess = actionData && 'success' in actionData;

  const handleGoogleSignUp = async () => {
    setIsGoogleLoading(true);
    try {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
      });
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error) {
      console.error('Google sign-up error:', error);
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full" style={{ background: 'var(--bolt-elements-bg-depth-1)' }}>
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="w-full max-w-md">
          <div className="rounded-2xl shadow-2xl p-8" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #111111 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
            {/* Logo */}
            <div className="text-center mb-8">
              <a href="/" className="inline-block mb-5 hover:opacity-80 transition-opacity">
                <img src="/elariclogo.png" alt="Elaric Logo" className="h-12 w-auto object-contain mx-auto" />
              </a>
              <h1 className="text-2xl font-bold text-white mb-1">Create Account</h1>
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.45)' }}>Start building with Elaric AI today</p>
            </div>

            {/* Google */}
            <button
              type="button" onClick={handleGoogleSignUp} disabled={isGoogleLoading || isSubmitting}
              className="w-full mb-5 px-4 py-2.5 font-medium text-sm rounded-lg flex items-center justify-center gap-3 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.85)' }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
            >
              {isGoogleLoading ? (
                <><div className="i-svg-spinners:90-ring-with-bg" /> Connecting...</>
              ) : (
                <>
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Continue with Google
                </>
              )}
            </button>

            <div className="relative mb-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }} />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3" style={{ background: '#0d0d0d', color: 'rgba(255,255,255,0.35)' }}>Or continue with email</span>
              </div>
            </div>

            <Form method="post" className="space-y-4">
              {hasError && (
                <div className="rounded-lg p-3 text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
                  {actionData.error}
                </div>
              )}
              {hasSuccess && (
                <div className="rounded-lg p-3 text-sm" style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#4ade80' }}>
                  {actionData.message}
                </div>
              )}

              <div>
                <label htmlFor="fullName" className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Full Name (Optional)</label>
                <input id="fullName" name="fullName" type="text" autoComplete="name"
                  className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
                  placeholder="John Doe"
                  onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
                  onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Email</label>
                <input id="email" name="email" type="email" autoComplete="email" required
                  className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
                  placeholder="you@example.com"
                  onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
                  onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Password</label>
                <div className="relative">
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required
                    className="w-full px-3 py-2.5 pr-10 text-sm rounded-lg focus:outline-none transition-colors"
                    style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
                    placeholder="••••••••"
                    onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
                    onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                    style={{ color: 'rgba(255,255,255,0.4)', background: 'none', border: 'none', padding: '4px' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.8)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.4)')}
                  >
                    {showPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 256 256">
                        <path d="M53.92,34.62A8,8,0,1,0,42.08,45.38L61.32,66.55C25,88.84,9.38,123.2,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208a127.11,127.11,0,0,0,52.07-10.83l22,24.21a8,8,0,1,0,11.84-10.76Zm47.33,75.84,41.67,45.85a32,32,0,0,1-41.67-45.85ZM128,192c-30.78,0-57.67-11.19-80-33.22a133.47,133.47,0,0,1-23.09-30A145.15,145.15,0,0,1,43,105.36L70.35,136A48,48,0,0,0,136,206.38l-1.88-2.07A48.09,48.09,0,0,1,128,192Z"/>
                        <path d="M247.31,124.76c-.35-.79-8.82-19.57-27.65-38.4C194.57,61.26,162.88,48,128,48a127.11,127.11,0,0,0-52.07,10.83l22,24.21A48,48,0,0,1,176,128a47.46,47.46,0,0,1-1.33,11.17l22,24.21A133.47,133.47,0,0,0,219,150.64a145.15,145.15,0,0,0,28.27-19.38A8,8,0,0,0,247.31,124.76Z"/>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 256 256">
                        <path d="M247.31,124.76c-.35-.79-8.82-19.57-27.65-38.4C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.36C17.51,105.19,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-80-33.22a133.47,133.47,0,0,1-23.09-30,133.33,133.33,0,0,1,23.09-30C70.33,75.19,97.22,64,128,64s57.67,11.19,80,33.22a133.46,133.46,0,0,1,23.09,30,133.33,133.33,0,0,1-23.09,30C185.67,180.81,158.78,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,112Z"/>
                      </svg>
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>Must be at least 8 characters</p>
              </div>

              <button
                type="submit" disabled={isSubmitting}
                className="w-full py-2.5 px-4 font-semibold text-sm text-white rounded-lg transition-colors flex items-center justify-center gap-2 mt-2"
                style={{ backgroundColor: '#1A1A1A' }}
                onMouseEnter={(e) => !isSubmitting && (e.currentTarget.style.backgroundColor = '#2A2A2A')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
              >
                {isSubmitting ? <><div className="i-svg-spinners:90-ring-with-bg" /> Creating account...</> : 'Get started'}
              </button>
            </Form>

            <div className="mt-5 text-center text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
              Already have an account?{' '}
              <a href="/auth/sign-in" className="font-medium transition-colors" style={{ color: 'rgba(255,255,255,0.7)' }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'white')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}
              >
                Sign in
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
