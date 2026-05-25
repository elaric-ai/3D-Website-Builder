import React from 'react';

interface AuthRequiredModalProps {
  isOpen: boolean;
  onClose?: () => void;
}

export function AuthRequiredModal({ isOpen, onClose }: AuthRequiredModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div
        className="relative rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #111111 100%)', border: '1px solid rgba(255,255,255,0.08)' }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-lg transition-colors"
          style={{ color: 'rgba(255,255,255,0.6)', background: 'rgba(255,255,255,0.08)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.15)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.08)')}
          aria-label="Close modal"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Elaric Logo */}
        <div className="flex justify-center mb-5">
          <img
            src="/elariclogo.png"
            alt="Elaric"
            className="h-12 w-auto object-contain"
          />
        </div>

        <h2 className="text-xl font-bold text-white text-center mb-2">
          Sign in to continue
        </h2>
        <p className="text-sm text-center mb-7" style={{ color: 'rgba(255,255,255,0.45)' }}>
          You need to be logged in to use Elaric AI
        </p>

        <div className="flex flex-col gap-3">
          {/* Get Started - primary */}
          <a
            href="/auth/sign-up"
            className="w-full px-5 py-2.5 font-semibold text-white text-sm rounded-lg text-center transition-colors"
            style={{ backgroundColor: '#1A1A1A' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
          >
            Get started
          </a>

          {/* Sign In - ghost */}
          <a
            href="/auth/sign-in"
            className="w-full px-5 py-2.5 font-medium text-sm rounded-lg text-center transition-colors"
            style={{ color: 'rgba(255,255,255,0.6)' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.9)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}
          >
            Sign In
          </a>
        </div>
      </div>
    </div>
  );
}
