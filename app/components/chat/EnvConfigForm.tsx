import { useState } from 'react';
import { toast } from 'react-toastify';
import { classNames } from '~/utils/classNames';

interface EnvVar {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
  type: 'text' | 'password';
  category: 'essential' | 'recommended' | 'optional';
}

const ENV_VARS: EnvVar[] = [
  // Essential
  {
    key: 'NEXT_PUBLIC_SUPABASE_URL',
    label: 'Supabase URL',
    placeholder: 'https://your-project.supabase.co',
    required: true,
    type: 'text',
    category: 'essential',
  },
  {
    key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    label: 'Supabase Anon Key',
    placeholder: 'eyJhbGc...',
    required: true,
    type: 'password',
    category: 'essential',
  },
  {
    key: 'SUPABASE_SERVICE_ROLE_KEY',
    label: 'Supabase Service Role Key',
    placeholder: 'eyJhbGc...',
    required: true,
    type: 'password',
    category: 'essential',
  },
  // Recommended
  {
    key: 'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME',
    label: 'Cloudinary Cloud Name',
    placeholder: 'your-cloud-name',
    required: false,
    type: 'text',
    category: 'recommended',
  },
  {
    key: 'CLOUDINARY_API_KEY',
    label: 'Cloudinary API Key',
    placeholder: '123456789',
    required: false,
    type: 'password',
    category: 'recommended',
  },
  {
    key: 'CLOUDINARY_API_SECRET',
    label: 'Cloudinary API Secret',
    placeholder: 'abc123...',
    required: false,
    type: 'password',
    category: 'recommended',
  },
  {
    key: 'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET',
    label: 'Cloudinary Upload Preset',
    placeholder: 'your-preset',
    required: false,
    type: 'text',
    category: 'recommended',
  },
  // Optional
  {
    key: 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    label: 'Stripe Publishable Key',
    placeholder: 'pk_live_...',
    required: false,
    type: 'password',
    category: 'optional',
  },
  {
    key: 'STRIPE_SECRET_KEY',
    label: 'Stripe Secret Key',
    placeholder: 'sk_live_...',
    required: false,
    type: 'password',
    category: 'optional',
  },
  {
    key: 'NEXT_PUBLIC_PAYPAL_CLIENT_ID',
    label: 'PayPal Client ID',
    placeholder: 'AXx...',
    required: false,
    type: 'text',
    category: 'optional',
  },
  {
    key: 'PAYPAL_CLIENT_SECRET',
    label: 'PayPal Secret',
    placeholder: 'EBx...',
    required: false,
    type: 'password',
    category: 'optional',
  },
];

interface EnvConfigFormProps {
  onSubmit: (envVars: Record<string, string>) => Promise<void>;
  isLoading?: boolean;
}

export function EnvConfigForm({ onSubmit, isLoading = false }: EnvConfigFormProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [showOptional, setShowOptional] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const essentialVars = ENV_VARS.filter((v) => v.category === 'essential');
  const recommendedVars = ENV_VARS.filter((v) => v.category === 'recommended');
  const optionalVars = ENV_VARS.filter((v) => v.category === 'optional');

  const handleChange = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const validateRequired = (): boolean => {
    const missingVars = essentialVars.filter((v) => !values[v.key]?.trim());
    if (missingVars.length > 0) {
      toast.error(`Missing required fields: ${missingVars.map((v) => v.label).join(', ')}`);
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateRequired()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(values);
      toast.success('Environment variables saved successfully!');
    } catch (error) {
      console.error('[ENV-CONFIG] Error:', error);
      toast.error('Failed to save environment variables');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-6 bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-bolt-elements-textPrimary mb-2">
          🔧 Environment Configuration
        </h2>
        <p className="text-bolt-elements-textSecondary">
          Enter your API credentials to set up your ecommerce store. We'll securely store these in your project.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Essential Section */}
        <div>
          <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-4 flex items-center">
            <span className="text-red-500 mr-2">*</span>
            Essential Configuration
          </h3>
          <div className="space-y-4">
            {essentialVars.map((envVar) => (
              <div key={envVar.key}>
                <label className="block text-sm font-medium text-bolt-elements-textPrimary mb-2">
                  {envVar.label}
                  {envVar.required && <span className="text-red-500 ml-1">*</span>}
                </label>
                <input
                  type={envVar.type}
                  placeholder={envVar.placeholder}
                  value={values[envVar.key] || ''}
                  onChange={(e) => handleChange(envVar.key, e.target.value)}
                  disabled={isLoading || isSubmitting}
                  className={classNames(
                    'w-full px-4 py-2 rounded-lg border transition-colors',
                    'bg-bolt-elements-background-depth-1 border-bolt-elements-borderColor',
                    'text-bolt-elements-textPrimary placeholder-bolt-elements-textSecondary',
                    'focus:outline-none focus:border-bolt-elements-focus',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Recommended Section */}
        <div>
          <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-4">
            📋 Recommended Configuration
          </h3>
          <div className="space-y-4">
            {recommendedVars.map((envVar) => (
              <div key={envVar.key}>
                <label className="block text-sm font-medium text-bolt-elements-textPrimary mb-2">
                  {envVar.label}
                </label>
                <input
                  type={envVar.type}
                  placeholder={envVar.placeholder}
                  value={values[envVar.key] || ''}
                  onChange={(e) => handleChange(envVar.key, e.target.value)}
                  disabled={isLoading || isSubmitting}
                  className={classNames(
                    'w-full px-4 py-2 rounded-lg border transition-colors',
                    'bg-bolt-elements-background-depth-1 border-bolt-elements-borderColor',
                    'text-bolt-elements-textPrimary placeholder-bolt-elements-textSecondary',
                    'focus:outline-none focus:border-bolt-elements-focus',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Optional Section */}
        <div>
          <button
            type="button"
            onClick={() => setShowOptional(!showOptional)}
            className={classNames(
              'text-sm font-medium transition-colors mb-4 flex items-center gap-2',
              'bg-transparent text-bolt-elements-textPrimary hover:text-bolt-elements-focus',
              'hover:bg-bolt-elements-background-depth-1 px-2 py-1 rounded'
            )}
          >
            <span>{showOptional ? '▼' : '▶'}</span>
            <span>Optional Configuration (Payments, etc.)</span>
          </button>

          {showOptional && (
            <div className="space-y-4 pl-4 border-l-2 border-bolt-elements-borderColor">
              {optionalVars.map((envVar) => (
                <div key={envVar.key}>
                  <label className="block text-sm font-medium text-bolt-elements-textPrimary mb-2">
                    {envVar.label}
                  </label>
                  <input
                    type={envVar.type}
                    placeholder={envVar.placeholder}
                    value={values[envVar.key] || ''}
                    onChange={(e) => handleChange(envVar.key, e.target.value)}
                    disabled={isLoading || isSubmitting}
                    className={classNames(
                      'w-full px-4 py-2 rounded-lg border transition-colors',
                      'bg-bolt-elements-background-depth-1 border-bolt-elements-borderColor',
                      'text-bolt-elements-textPrimary placeholder-bolt-elements-textSecondary',
                      'focus:outline-none focus:border-bolt-elements-focus',
                      'disabled:opacity-50 disabled:cursor-not-allowed'
                    )}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="flex gap-4 pt-4">
          <button
            type="submit"
            disabled={isLoading || isSubmitting}
            className={classNames(
              'flex-1 px-6 py-3 rounded-lg font-medium transition-all',
              'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text',
              'hover:bg-bolt-elements-button-primary-backgroundHover disabled:opacity-50 disabled:cursor-not-allowed',
              'flex items-center justify-center gap-2'
            )}
          >
            {isSubmitting ? (
              <>
                <div className="i-svg-spinners:90-ring-with-bg text-lg" />
                Saving...
              </>
            ) : (
              <>
                <span>✓</span>
                Save & Continue
              </>
            )}
          </button>
        </div>

        <p className="text-xs text-bolt-elements-textSecondary text-center">
          Your credentials are securely stored in your project's .env.local file
        </p>
      </form>
    </div>
  );
}
