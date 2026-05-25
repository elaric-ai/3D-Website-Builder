import { json, type MetaFunction, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { useLoaderData } from '@remix-run/react';
import { useState } from 'react';
import { ClientOnly } from 'remix-utils/client-only';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { Footer } from '~/components/shared/Footer';
import { Header } from '~/components/header/Header.client';
import type { Template } from '~/types/template';

export const meta: MetaFunction = () => {
  return [
    { title: 'Templates - Elaric AI' },
    { name: 'description', content: 'Browse our collection of AI-powered website templates' },
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  // Get current user and subscription status
  const { data: { user } } = await supabase.auth.getUser();
  let userSubscription = 'free';
  
  if (user) {
    const { data: userData } = await supabase
      .from('users')
      .select('subscription_tier')
      .eq('id', user.id)
      .single();
    
    userSubscription = userData?.subscription_tier || 'free';
  }
  
  // Fetch active templates from database (exclude community assets)
  const { data: templates, error } = await supabase
    .from('templates')
    .select('*')
    .eq('is_active', true)
    .eq('is_community_asset', false)
    .order('created_at', { ascending: false });
  
  if (error) {
    console.error('[TEMPLATES] Failed to fetch templates:', error);
    return json({ templates: [], userSubscription }, { headers });
  }
  
  return json({ templates: templates || [], userSubscription }, { headers });
}

export default function Templates() {
  const { templates, userSubscription } = useLoaderData<typeof loader>();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [showCopyToast, setShowCopyToast] = useState(false);
  
  const categories = ['All', ...Array.from(new Set(templates.map((t: Template) => t.category)))];
  
  const filteredTemplates = selectedCategory === 'All' 
    ? templates 
    : templates.filter((t: Template) => t.category === selectedCategory);

  const isPremiumUser = userSubscription !== 'free' && userSubscription !== 'cruise';
  
  // Debug logging
  console.log('[TEMPLATES] User subscription:', userSubscription);
  console.log('[TEMPLATES] Is premium user:', isPremiumUser);
  console.log('[TEMPLATES] Templates:', templates.map(t => ({ title: t.title, is_premium: t.is_premium })));

  const handleCopyPrompt = async (template: Template) => {
    if (template.prompt) {
      await navigator.clipboard.writeText(template.prompt);
      
      // Increment copy count
      fetch('/api/templates/increment-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.id }),
      });
      
      setShowCopyToast(true);
      setTimeout(() => setShowCopyToast(false), 3000);
    }
  };

  const handleTemplateView = async (template: Template) => {
    setSelectedTemplate(template);
    
    // Increment view count
    fetch('/api/templates/increment-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: template.id }),
    });
  };

  return (
    <div className="min-h-screen bg-bolt-elements-background-depth-1">
      {/* Global Header */}
      <ClientOnly fallback={
        <div className="h-[var(--header-height)] bg-bolt-elements-background-depth-1 border-b border-bolt-elements-borderColor" />
      }>
        {() => <Header />}
      </ClientOnly>
      
      {/* Hero Section */}
      <div className="pt-32 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-bolt-elements-textPrimary mb-6">
            Website Templates
          </h1>
          <p className="text-lg sm:text-xl text-bolt-elements-textSecondary max-w-3xl mx-auto">
            Choose from our collection of professionally designed templates. 
            Customize them with AI in seconds.
          </p>
        </div>
      </div>

      {/* Category Filter */}
      <div className="px-4 sm:px-6 lg:px-8 mb-12">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap gap-3 justify-center">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={`px-6 py-2 rounded-full font-medium transition-all ${
                  selectedCategory === category
                    ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text'
                    : 'bg-bolt-elements-background-depth-2 text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="px-4 sm:px-6 lg:px-8 pb-20">
        <div className="max-w-7xl mx-auto">
          <div className="columns-1 md:columns-2 lg:columns-4 gap-6">
            {filteredTemplates.map((template) => (
              <div
                key={template.id}
                className="group relative bg-bolt-elements-background-depth-2 rounded-2xl overflow-hidden border border-bolt-elements-borderColor hover:border-bolt-elements-button-primary-background transition-all duration-300 hover:shadow-xl flex flex-col mb-6 break-inside-avoid cursor-pointer"
                onClick={() => handleTemplateView(template)}
              >
                {/* Template Image */}
                <div className="relative overflow-hidden bg-bolt-elements-background-depth-1 flex-shrink-0">
                  <img 
                    src={template.thumbnail_url} 
                    alt={template.title}
                    className="w-full h-auto object-cover object-top block"
                    loading="lazy"
                    style={{ display: 'block' }}
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                      const parent = target.parentElement;
                      if (parent) {
                        parent.innerHTML = '<div class="w-full h-64 flex items-center justify-center text-bolt-elements-textSecondary">Image not available</div>';
                      }
                    }}
                  />
                </div>

                {/* Template Info Row - title left, button right */}
                <div className="px-4 py-3 bg-bolt-elements-background-depth-3 flex items-center justify-between gap-3 flex-shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-bolt-elements-textPrimary truncate">
                      {template.title}
                    </h3>
                    <p className="text-xs text-bolt-elements-textSecondary truncate">
                      {template.category}
                    </p>
                  </div>

                  {/* Action button */}
                  {template.is_premium && !isPremiumUser ? (
                    <a
                      href="/pricing"
                      onClick={(e) => e.stopPropagation()}
                      className="premium-btn flex-shrink-0"
                      title="Upgrade to access premium templates"
                    >
                      <svg viewBox="0 0 576 512" height="0.85em" className="logoIcon flex-shrink-0">
                        <path d="M309 106c11.4-7 19-19.7 19-34c0-22.1-17.9-40-40-40s-40 17.9-40 40c0 14.4 7.6 27 19 34L209.7 220.6c-9.1 18.2-32.7 23.4-48.6 10.7L72 160c5-6.7 8-15 8-24c0-22.1-17.9-40-40-40S0 113.9 0 136s17.9 40 40 40c.2 0 .5 0 .7 0L86.4 427.4c5.5 30.4 32 52.6 63 52.6H426.6c30.9 0 57.4-22.1 63-52.6L535.3 176c.2 0 .5 0 .7 0c22.1 0 40-17.9 40-40s-17.9-40-40-40s-40 17.9-40 40c0 9 3 17.3 8 24l-89.1 71.3c-15.9 12.7-39.5 7.5-48.6-10.7L309 106z"></path>
                      </svg>
                      Premium
                    </a>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyPrompt(template);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-bolt-elements-background-depth-1 text-bolt-elements-textSecondary rounded-lg hover:text-bolt-elements-textPrimary transition-all text-xs font-medium flex-shrink-0 border border-bolt-elements-borderColor"
                      title="Copy template prompt"
                    >
                      <div className="i-ph:copy text-sm" />
                      Copy
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <Footer />

      {/* Template Preview Modal */}
      {selectedTemplate && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setSelectedTemplate(null)}
        >
          <div 
            className="relative bg-bolt-elements-background-depth-2 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-bolt-elements-borderColor">
              <div>
                <h3 className="text-xl font-bold text-bolt-elements-textPrimary">
                  {selectedTemplate.title}
                </h3>
                <p className="text-sm text-bolt-elements-textSecondary">
                  {selectedTemplate.category}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedTemplate.is_premium && !isPremiumUser ? (
                  <a
                    href="/pricing"
                    className="premium-btn"
                    title="Upgrade to access premium templates"
                  >
                    <svg viewBox="0 0 576 512" height="1em" className="logoIcon">
                      <path d="M309 106c11.4-7 19-19.7 19-34c0-22.1-17.9-40-40-40s-40 17.9-40 40c0 14.4 7.6 27 19 34L209.7 220.6c-9.1 18.2-32.7 23.4-48.6 10.7L72 160c5-6.7 8-15 8-24c0-22.1-17.9-40-40-40S0 113.9 0 136s17.9 40 40 40c.2 0 .5 0 .7 0L86.4 427.4c5.5 30.4 32 52.6 63 52.6H426.6c30.9 0 57.4-22.1 63-52.6L535.3 176c.2 0 .5 0 .7 0c22.1 0 40-17.9 40-40s-17.9-40-40-40s-40 17.9-40 40c0 9 3 17.3 8 24l-89.1 71.3c-15.9 12.7-39.5 7.5-48.6-10.7L309 106z"></path>
                    </svg>
                    GO PREMIUM
                  </a>
                ) : (
                  <button
                    onClick={() => handleCopyPrompt(selectedTemplate)}
                    className="flex items-center gap-2 px-4 py-2 bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary rounded-lg hover:bg-bolt-elements-background-depth-1 transition-all"
                    title="Copy full prompt"
                  >
                    <div className="i-ph:copy text-lg" />
                    <span className="text-sm font-medium">Copy Prompt</span>
                  </button>
                )}
                <button
                  onClick={() => setSelectedTemplate(null)}
                  className="p-2 bg-black/20 rounded-lg text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-black/30 transition-all"
                  title="Close"
                >
                  <div className="i-ph:x text-2xl" />
                </button>
              </div>
            </div>

            {/* Modal Content - Scrollable */}
            <div className="overflow-y-auto flex-1">
              <img 
                src={selectedTemplate.thumbnail_url} 
                alt={selectedTemplate.title}
                className="w-full h-auto"
                loading="lazy"
              />
              
              {/* Prompt Preview Section */}
              {selectedTemplate.prompt && (
                <div className="p-6 border-t border-bolt-elements-borderColor bg-bolt-elements-background-depth-3">
                  <h4 className="text-sm font-semibold text-bolt-elements-textPrimary mb-3 flex items-center gap-2">
                    <div className="i-ph:code text-lg" />
                    Prompt Preview
                  </h4>
                  <div className="bg-bolt-elements-background-depth-1 rounded-lg p-4 max-h-48 overflow-y-auto">
                    <pre className="text-xs text-bolt-elements-textSecondary font-mono whitespace-pre-wrap leading-relaxed">
                      {selectedTemplate.prompt.slice(0, 500)}...
                    </pre>
                  </div>
                  <p className="text-xs text-bolt-elements-textSecondary mt-2">
                    Click "Copy Prompt" to get the full specification
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {showCopyToast && (
        <div className="fixed bottom-8 right-8 z-50 bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg shadow-2xl p-4 flex items-center gap-3 animate-in slide-in-from-bottom-5">
          <div className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center">
            <div className="i-ph:check text-green-500 text-xl" />
          </div>
          <div>
            <p className="text-sm font-medium text-bolt-elements-textPrimary">
              Prompt copied!
            </p>
            <p className="text-xs text-bolt-elements-textSecondary">
              Paste it into your AI chat to get started
            </p>
          </div>
        </div>
      )}

      {/* Premium Button Styles */}
      <style>{`
        .premium-btn {
          width: auto;
          height: 30px;
          padding: 0 12px;
          border: none;
          border-radius: 40px;
          background: linear-gradient(to right, #bf953f, #fcf6ba, #b38728, #fbf5b7, #aa771c);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          font-size: 0.72em;
          color: rgb(121, 103, 3);
          font-weight: 700;
          cursor: pointer;
          position: relative;
          z-index: 2;
          transition: all 0.3s ease;
          box-shadow: 3px 3px 8px rgba(0, 0, 0, 0.2);
          background-size: 200% 200%;
          text-decoration: none;
          white-space: nowrap;
          letter-spacing: 0.03em;
        }

        .logoIcon {
          width: 0.85em;
          height: 0.85em;
          flex-shrink: 0;
        }

        .logoIcon path {
          fill: rgb(121, 103, 3);
        }

        .premium-btn:hover {
          transform: scale(0.95);
          animation: gradient 5s ease infinite;
          background-position: right;
        }

        @keyframes gradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>
    </div>
  );
}
