/**
 * Admin Templates Management Page
 * Only accessible to users with is_admin = true
 */

import { json, redirect, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData, useFetcher, Form } from '@remix-run/react';
import { useState, useEffect } from 'react';
import { ClientOnly } from 'remix-utils/client-only';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { Header } from '~/components/header/Header.client';
import type { Template } from '~/types/template';

export const meta: MetaFunction = () => {
  return [
    { title: 'Admin - Template Management' },
    { name: 'description', content: 'Manage website templates' },
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
  
  try {
    // Check authentication
    const { user } = await requireAuth(request, context.cloudflare.env);
    console.log('[ADMIN] User authenticated:', user.id, user.email);
    
    // Check if user is admin
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('is_admin')
      .eq('id', user.id)
      .single();
    
    console.log('[ADMIN] User data from DB:', userData);
    console.log('[ADMIN] User error:', userError);
    console.log('[ADMIN] Is admin?', userData?.is_admin);
    
    if (userError || !userData?.is_admin) {
      console.log('[ADMIN] Access denied - redirecting to home');
      throw redirect('/');
    }
    
    console.log('[ADMIN] Access granted - loading templates');
    
    // Fetch all templates (including inactive ones for admin)
    const { data: templates, error: templatesError } = await supabase
      .from('templates')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (templatesError) {
      console.error('[ADMIN] Failed to fetch templates:', templatesError);
      return json({ templates: [], error: 'Failed to load templates' }, { headers });
    }
    
    return json({ templates: templates || [], error: null }, { headers });
    
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error('[ADMIN] Loader error:', error);
    throw redirect('/');
  }
}

export default function AdminTemplates() {
  const { templates } = useLoaderData<typeof loader>();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'templates' | 'community-assets'>('all');
  const [activeTab, setActiveTab] = useState<'templates' | 'frames'>('templates');
  const deleteFetcher = useFetcher();

  // Filter templates based on selected filter
  const filteredTemplates = templates.filter((template) => {
    if (filterType === 'all') return true;
    if (filterType === 'templates') return !template.is_community_asset;
    if (filterType === 'community-assets') return template.is_community_asset;
    return true;
  });

  const handleDelete = (templateId: string) => {
    if (confirm('Are you sure you want to delete this template?')) {
      deleteFetcher.submit(
        JSON.stringify({ templateId }),
        { 
          method: 'post', 
          action: '/api/admin/templates/delete',
          encType: 'application/json'
        }
      );
    }
  };

  // Handle delete response
  useEffect(() => {
    if (deleteFetcher.data) {
      if (deleteFetcher.data.error) {
        showToast('error', deleteFetcher.data.error);
      } else if (deleteFetcher.data.success) {
        showToast('success', 'Template deleted successfully!');
        // Reload the page to refresh the template list
        setTimeout(() => window.location.reload(), 1000);
      }
    }
  }, [deleteFetcher.data]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToastMessage({ type, message });
    setTimeout(() => setToastMessage(null), 5000);
  };

  return (
    <div className="min-h-screen" style={{ background: '#0a0a0a' }}>
      <ClientOnly fallback={
        <div className="h-[var(--header-height)]" style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.07)' }} />
      }>
        {() => <Header />}
      </ClientOnly>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        {/* Page Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
            <p className="mt-1.5 text-sm" style={{ color: 'rgba(255,255,255,0.45)' }}>
              Manage templates and extract video frames
            </p>
          </div>
          {activeTab === 'templates' && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 font-semibold text-sm text-white rounded-lg transition-colors"
              style={{ backgroundColor: '#1A1A1A', border: '1px solid rgba(255,255,255,0.1)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
            >
              <span className="i-ph:plus text-base" />
              Create Template
            </button>
          )}
        </div>

        {/* Tab Bar */}
        <div className="flex gap-2 mb-8 border-b" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          {[
            { id: 'templates' as const, label: 'Templates', icon: 'i-ph:layout' },
            { id: 'frames' as const, label: 'Frame Extractor', icon: 'i-ph:film-strip' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all -mb-px rounded-none"
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid rgba(139,92,246,0.8)' : '2px solid transparent',
                color: activeTab === tab.id ? 'white' : 'rgba(255,255,255,0.45)',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <span className={tab.icon} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── Templates Tab ── */}
        {activeTab === 'templates' && (<>

        {/* Filter Buttons */}
        <div className="flex gap-3 mb-8">
          {[
            { id: 'all' as const, label: 'All', icon: 'i-ph:list' },
            { id: 'templates' as const, label: 'Templates', icon: 'i-ph:layout' },
            { id: 'community-assets' as const, label: 'Community Assets', icon: 'i-ph:puzzle-piece' },
          ].map((filter) => (
            <button
              key={filter.id}
              onClick={() => setFilterType(filter.id)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all"
              style={{
                backgroundColor: filterType === filter.id ? 'rgba(139,92,246,0.2)' : 'rgba(255,255,255,0.05)',
                border: filterType === filter.id ? '1px solid rgba(139,92,246,0.5)' : '1px solid rgba(255,255,255,0.1)',
                color: filterType === filter.id ? 'rgba(139,92,246,0.9)' : 'rgba(255,255,255,0.6)',
              }}
              onMouseEnter={(e) => {
                if (filterType !== filter.id) {
                  e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)';
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)';
                }
              }}
              onMouseLeave={(e) => {
                if (filterType !== filter.id) {
                  e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)';
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';
                }
              }}
            >
              <span className={`${filter.icon} text-base`} />
              {filter.label}
              <span className="ml-1 text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                ({filterType === filter.id ? filteredTemplates.length : templates.filter((t) => {
                  if (filter.id === 'all') return true;
                  if (filter.id === 'templates') return !t.is_community_asset;
                  if (filter.id === 'community-assets') return t.is_community_asset;
                  return true;
                }).length})
              </span>
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredTemplates.map((template) => (
            <div
              key={template.id}
              className="group flex flex-col rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-2xl"
              style={{ background: 'linear-gradient(135deg, #0f0f0f 0%, #141414 100%)', border: '1px solid rgba(255,255,255,0.08)' }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)')}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)')}
            >
              {/* Thumbnail */}
              <div className="relative h-52 overflow-hidden" style={{ background: '#0a0a0a' }}>
                {template.thumbnail_url ? (
                  <img
                    src={template.thumbnail_url}
                    alt={template.title}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    loading="eager"
                    crossOrigin="anonymous"
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.style.display = 'none';
                      const parent = target.parentElement;
                      if (parent) {
                        parent.innerHTML = '<div class="w-full h-full flex flex-col items-center justify-center" style="color:rgba(255,255,255,0.25)"><div class="i-ph:image-broken text-4xl mb-2"></div><span class="text-xs">Failed to load</span></div>';
                      }
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center" style={{ color: 'rgba(255,255,255,0.25)' }}>
                    <div className="i-ph:image text-4xl mb-2" />
                    <span className="text-xs">No thumbnail</span>
                  </div>
                )}

                {/* Badges */}
                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2">
                  {!template.is_active && (
                    <span className="px-2 py-0.5 bg-red-500/90 text-white text-xs font-bold rounded-full shadow">
                      INACTIVE
                    </span>
                  )}
                  {template.is_community_asset && (
                    <span className="px-2 py-0.5 bg-blue-500/90 text-white text-xs font-bold rounded-full shadow">
                      COMMUNITY ASSET
                    </span>
                  )}
                  {!template.is_community_asset && (
                    <span className="px-2 py-0.5 bg-violet-500/90 text-white text-xs font-bold rounded-full shadow">
                      TEMPLATE
                    </span>
                  )}
                  {template.is_premium && (
                    <span className="px-2 py-0.5 bg-yellow-400/90 text-black text-xs font-bold rounded-full shadow ml-auto">
                      PREMIUM
                    </span>
                  )}
                </div>
              </div>

              {/* Content */}
              <div className="p-4 flex-1 flex flex-col">
                <h3 className="text-sm font-bold text-white mb-0.5 line-clamp-1">{template.title}</h3>
                <p className="text-xs mb-3" style={{ color: 'rgba(255,255,255,0.4)' }}>{template.category}</p>

                {template.description && (
                  <p className="text-xs mb-4 line-clamp-2 flex-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
                    {template.description}
                  </p>
                )}

                {/* Stats */}
                <div className="flex items-center gap-3 text-xs mb-4 pb-3" style={{ color: 'rgba(255,255,255,0.35)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  <span className="flex items-center gap-1">
                    <div className="i-ph:eye text-sm" />{template.view_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <div className="i-ph:copy text-sm" />{template.copy_count}
                  </span>
                  <a
                    href={template.thumbnail_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto transition-colors"
                    style={{ color: 'rgba(255,255,255,0.35)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.35)')}
                  >
                    view img
                  </a>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditingTemplate(template)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-white rounded-lg transition-colors"
                    style={{ backgroundColor: '#1A1A1A', border: '1px solid rgba(255,255,255,0.1)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
                  >
                    <div className="i-ph:pencil text-sm" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(template.id)}
                    className="flex items-center justify-center px-3 py-2 rounded-lg text-sm transition-colors"
                    style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; }}
                    title="Delete template"
                  >
                    <div className="i-ph:trash text-base" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {filteredTemplates.length === 0 && (
          <div className="text-center py-20">
            <div className="i-ph:stack text-5xl mb-4 mx-auto" style={{ color: 'rgba(255,255,255,0.15)' }} />
            <p className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>
              {filterType === 'all' && 'No templates yet. Create your first one.'}
              {filterType === 'templates' && 'No templates found. Create your first template.'}
              {filterType === 'community-assets' && 'No community assets found. Create your first community asset.'}
            </p>
          </div>
        )}
        </>)}

        {/* ── Frame Extractor Tab ── */}
        {activeTab === 'frames' && <FrameExtractor />}

      </div>

      {/* Create/Edit Modal */}
      {(showCreateModal || editingTemplate) && (
        <TemplateModal
          template={editingTemplate}
          onClose={() => {
            setShowCreateModal(false);
            setEditingTemplate(null);
          }}
          onSuccess={(message) => {
            showToast('success', message);
            setShowCreateModal(false);
            setEditingTemplate(null);
          }}
          onError={(message) => {
            showToast('error', message);
          }}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50">
          <div
            className="flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-2xl text-sm font-medium"
            style={{
              background: toastMessage.type === 'success' ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
              border: `1px solid ${toastMessage.type === 'success' ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
              color: toastMessage.type === 'success' ? '#4ade80' : '#f87171',
            }}
          >
            <span className={toastMessage.type === 'success' ? 'i-ph:check-circle text-lg' : 'i-ph:x-circle text-lg'} />
            {toastMessage.message}
          </div>
        </div>
      )}
    </div>
  );
}

function TemplateModal({ 
  template, 
  onClose,
  onSuccess,
  onError
}: { 
  template: Template | null; 
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}) {
  const fetcher = useFetcher();
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(
    template?.thumbnail_url || null
  );
  const [fileSizeError, setFileSizeError] = useState<string | null>(null);

  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (10MB = 10 * 1024 * 1024 bytes)
      const maxSize = 10 * 1024 * 1024;
      if (file.size > maxSize) {
        setFileSizeError(`File size is ${(file.size / 1024 / 1024).toFixed(2)}MB. Maximum allowed is 10MB. Please compress your GIF.`);
        e.target.value = ''; // Clear the input
        setThumbnailPreview(null);
        return;
      }
      
      setFileSizeError(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        setThumbnailPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const isSubmitting = fetcher.state === 'submitting';

  // Handle response
  useEffect(() => {
    if (fetcher.data) {
      if (fetcher.data.error) {
        onError(fetcher.data.error);
      } else if (fetcher.data.success) {
        onSuccess(template ? 'Template updated successfully!' : 'Template created successfully!');
        // Reload the page to refresh the template list
        setTimeout(() => window.location.reload(), 1000);
      }
    }
  }, [fetcher.data]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #111111 100%)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <h2 className="text-xl font-bold text-white">
            {template ? 'Edit Template' : 'Create Template'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: 'rgba(255,255,255,0.4)', background: 'transparent' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
          >
            <div className="i-ph:x text-xl" />
          </button>
        </div>

        <fetcher.Form
          method="post"
          action={template ? '/api/admin/templates/update' : '/api/admin/templates/create'}
          encType="multipart/form-data"
          className="p-6 space-y-4"
        >
          {template && <input type="hidden" name="id" value={template.id} />}

          {/* Title */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Title *</label>
            <input
              type="text" name="title" defaultValue={template?.title} required
              className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
            />
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Category *</label>
            <select
              name="category" defaultValue={template?.category} required
              className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
            >
              <option value="Landing Page">Landing Page</option>
              <option value="SaaS">SaaS</option>
              <option value="Hero Section">Hero Section</option>
              <option value="Full Page">Full Page</option>
              <option value="Portfolio">Portfolio</option>
              <option value="E-commerce">E-commerce</option>
              <option value="Blog">Blog</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Description</label>
            <textarea
              name="description" defaultValue={template?.description} rows={3}
              className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors resize-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
            />
          </div>

          {/* Prompt */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>Prompt *</label>
            <textarea
              name="prompt" defaultValue={template?.prompt} required rows={8}
              className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors font-mono resize-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
            />
          </div>

          {/* Thumbnail */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.6)' }}>
              Thumbnail (GIF) {!template && '*'}
            </label>
            <p className="text-xs mb-2" style={{ color: 'rgba(255,255,255,0.3)' }}>
              Maximum file size: 10MB. Compress your GIF if needed.
            </p>
            <input
              type="file" name="thumbnail" accept="image/gif,image/png,image/jpeg"
              onChange={handleThumbnailChange} required={!template}
              className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none transition-colors"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.6)' }}
            />
            {fileSizeError && (
              <p className="mt-2 text-xs" style={{ color: '#f87171' }}>⚠️ {fileSizeError}</p>
            )}
            {thumbnailPreview && !fileSizeError && (
              <img src={thumbnailPreview} alt="Preview" className="mt-3 w-full h-40 object-cover rounded-lg" style={{ border: '1px solid rgba(255,255,255,0.08)' }} />
            )}
          </div>

          {/* Toggles */}
          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="hidden" name="_is_community_asset_field" value="1" />
              <input
                type="checkbox" name="is_community_asset" id="is_community_asset"
                defaultChecked={template?.is_community_asset} value="true"
                className="w-4 h-4 rounded"
                style={{ accentColor: '#fff' }}
              />
              <span className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Community Asset (small component/design)</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="hidden" name="_is_premium_field" value="1" />
              <input
                type="checkbox" name="is_premium" id="is_premium"
                defaultChecked={template?.is_premium} value="true"
                className="w-4 h-4 rounded"
                style={{ accentColor: '#fff' }}
              />
              <span className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Premium Template (requires subscription)</span>
            </label>
            {template && (
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="hidden" name="_is_active_field" value="1" />
                <input
                  type="checkbox" name="is_active" id="is_active"
                  defaultChecked={template.is_active} value="true"
                  className="w-4 h-4 rounded"
                  style={{ accentColor: '#fff' }}
                />
                <span className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Active (visible to users)</span>
              </label>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button" onClick={onClose} disabled={isSubmitting}
              className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
            >
              Cancel
            </button>
            <button
              type="submit" disabled={isSubmitting || !!fileSizeError}
              className="flex-1 px-4 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50"
              style={{ backgroundColor: '#1A1A1A', border: '1px solid rgba(255,255,255,0.1)' }}
              onMouseEnter={(e) => !isSubmitting && (e.currentTarget.style.backgroundColor = '#2A2A2A')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
            >
              {isSubmitting ? 'Saving...' : template ? 'Update' : 'Create'}
            </button>
          </div>
        </fetcher.Form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Frame Extractor Component
// ─────────────────────────────────────────────────────────────────────────────
function FrameExtractor() {
  const fetcher = useFetcher<any>();
  const [frameCount, setFrameCount] = useState(50);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isLoading = fetcher.state === 'submitting';
  const result = fetcher.data;

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!videoFile) return;
    const fd = new FormData();
    fd.append('video', videoFile);
    fd.append('frameCount', frameCount.toString());
    fetcher.submit(fd, {
      method: 'post',
      action: '/api/admin/extract-frames',
      encType: 'multipart/form-data',
    });
  };

  // Build the comma-separated URL paragraph
  const urlParagraph = result?.frameUrls
    ? result.frameUrls.map((u: string) => `"${u}"`).join(',\n')
    : '';

  const handleCopy = () => {
    navigator.clipboard.writeText(urlParagraph);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-3xl">
      <h2 className="text-xl font-bold text-white mb-1">Video Frame Extractor</h2>
      <p className="text-sm mb-8" style={{ color: 'rgba(255,255,255,0.4)' }}>
        Upload a video, choose how many frames to extract, and get Cloudinary frame URLs ready to paste into a 3D scroll prompt.
      </p>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Video upload */}
        <div>
          <label className="block text-xs font-medium mb-2" style={{ color: 'rgba(255,255,255,0.6)' }}>
            Video File *
          </label>
          <input
            type="file"
            accept="video/*"
            onChange={handleVideoChange}
            required
            className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}
          />
          {videoPreview && (
            <video
              src={videoPreview}
              controls
              className="mt-3 w-full rounded-lg"
              style={{ maxHeight: 240, border: '1px solid rgba(255,255,255,0.08)' }}
            />
          )}
        </div>

        {/* Frame count */}
        <div>
          <label className="block text-xs font-medium mb-2" style={{ color: 'rgba(255,255,255,0.6)' }}>
            Number of Frames: <span className="text-white font-bold">{frameCount}</span>
          </label>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={10}
              max={200}
              step={5}
              value={frameCount}
              onChange={(e) => setFrameCount(parseInt(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <input
              type="number"
              min={1}
              max={200}
              value={frameCount}
              onChange={(e) => setFrameCount(Math.max(1, Math.min(200, parseInt(e.target.value) || 1)))}
              className="w-20 px-3 py-2 text-sm rounded-lg text-center focus:outline-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
            />
          </div>
          <div className="flex justify-between text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>
            <span>10 (fast)</span>
            <span>50 (recommended)</span>
            <span>200 (max)</span>
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading || !videoFile}
          className="flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: isLoading ? '#2A2A2A' : '#1A1A1A', border: '1px solid rgba(255,255,255,0.1)' }}
          onMouseEnter={(e) => { if (!isLoading) e.currentTarget.style.backgroundColor = '#2A2A2A'; }}
          onMouseLeave={(e) => { if (!isLoading) e.currentTarget.style.backgroundColor = '#1A1A1A'; }}
        >
          {isLoading ? (
            <>
              <div className="i-svg-spinners:90-ring-with-bg text-base" />
              Uploading & extracting frames...
            </>
          ) : (
            <>
              <div className="i-ph:film-strip text-base" />
              Extract {frameCount} Frames
            </>
          )}
        </button>
      </form>

      {/* Error */}
      {result?.error && (
        <div className="mt-6 px-4 py-3 rounded-lg text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}>
          ❌ {result.error}
        </div>
      )}

      {/* Results */}
      {result?.success && result.frameUrls && (
        <div className="mt-8 space-y-4">
          {/* Stats */}
          <div className="flex items-center gap-6 text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>
            <span>✅ <strong className="text-white">{result.frameCount}</strong> frames extracted</span>
            <span>⏱ Duration: <strong className="text-white">{result.durationSec?.toFixed(1)}s</strong></span>
          </div>

          {/* URL output */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium" style={{ color: 'rgba(255,255,255,0.6)' }}>
                Frame URLs — paste directly into your 3D scroll prompt
              </label>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors"
                style={{
                  background: copied ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.06)',
                  border: copied ? '1px solid rgba(34,197,94,0.3)' : '1px solid rgba(255,255,255,0.1)',
                  color: copied ? '#4ade80' : 'rgba(255,255,255,0.7)',
                }}
              >
                <div className={copied ? 'i-ph:check' : 'i-ph:copy'} />
                {copied ? 'Copied!' : 'Copy All'}
              </button>
            </div>
            <textarea
              readOnly
              value={urlParagraph}
              rows={12}
              className="w-full px-4 py-3 text-xs rounded-lg font-mono resize-y focus:outline-none"
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: 'rgba(255,255,255,0.7)',
                lineHeight: 1.6,
              }}
            />
          </div>

          {/* Frame count summary */}
          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
            {result.frameUrls.length} URLs • Video: <a href={result.videoUrl} target="_blank" rel="noreferrer" className="underline hover:text-white transition-colors">{result.videoUrl.split('/').pop()}</a>
          </p>
        </div>
      )}
    </div>
  );
}
