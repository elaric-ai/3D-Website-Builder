/**
 * Projects List Route
 * Shows all user projects with search and filters
 */

import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { useLoaderData, Link, Form } from '@remix-run/react';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import { LiveProjectPreview } from '~/components/projects/LiveProjectPreview';
import React from 'react';

export const meta: MetaFunction = () => {
  return [
    { title: 'Projects - Elaric AI' },
    { name: 'description', content: 'View and manage your Elaric AI projects' }
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { user, headers } = await requireAuth(request, context.cloudflare.env);
  const supabase = createPlatformAdminClient(context.cloudflare.env);
  
  const url = new URL(request.url);
  const search = url.searchParams.get('search') || '';
  const status = url.searchParams.get('status') || 'all';
  
  console.log('[PROJECTS] Loading projects for user:', user.id);
  console.log('[PROJECTS] Search:', search, 'Status:', status);
  
  let query = supabase
    .from('projects')
    .select('id, name, description, created_at, updated_at, thumbnail_url, status')
    .eq('user_id', user.id)
    .neq('status', 'deleted'); // Exclude deleted projects
  
  if (status !== 'all') {
    query = query.eq('status', status);
  }
  
  if (search) {
    query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
  }
  
  const { data: projects, error } = await query.order('updated_at', { ascending: false });
  
  console.log('[PROJECTS] Query result - Projects count:', projects?.length || 0);
  if (error) {
    console.error('[PROJECTS] Query error:', error);
  }
  
  // Add cache-busting headers to ensure fresh data
  const cacheHeaders = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
  };
  
  return json({
    projects: projects || [],
    search,
    status,
    user,
  }, { headers: { ...headers, ...cacheHeaders } });
}

export default function ProjectsPage() {
  const { projects, search, status, user } = useLoaderData<typeof loader>();
  const [viewMode, setViewMode] = React.useState<'gallery' | 'list'>('gallery');
  const [deleteConfirm, setDeleteConfirm] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  const handleDelete = async (projectId: string, projectName: string) => {
    setIsDeleting(true);
    try {
      console.log('[DELETE] Attempting to delete project:', projectId);
      const response = await fetch('/api/chat/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });
      
      console.log('[DELETE] Response status:', response.status);
      const data = await response.json();
      console.log('[DELETE] Response data:', data);
      
      if (data.success) {
        console.log('[DELETE] Project deleted successfully, reloading...');
        // Reload the page to refresh the project list
        window.location.reload();
      } else {
        console.error('[DELETE] Delete failed:', data.error);
        alert(`Failed to delete project: ${data.error}`);
      }
    } catch (error) {
      console.error('[DELETE] Error:', error);
      alert(`Error deleting project: ${error}`);
    } finally {
      setIsDeleting(false);
      setDeleteConfirm(null);
    }
  };

  return (
    <>
      <style>{`
        /* Dark theme for select dropdowns */
        select option {
          background-color: var(--bolt-elements-background-depth-2);
          color: var(--bolt-elements-textPrimary);
        }
        
        select option:hover {
          background-color: var(--bolt-elements-background-depth-3);
        }
        
        /* Style the select element itself */
        select {
          color-scheme: dark;
        }
        
        /* Fix button backgrounds - remove default white backgrounds */
        button {
          background: transparent !important;
        }
        
        /* Ensure all interactive elements follow theme */
        button:hover {
          background-color: var(--bolt-elements-background-depth-3) !important;
        }
        
        /* Fix any remaining white backgrounds */
        * {
          color-scheme: dark;
        }
      `}</style>
      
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
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                  className="md:hidden p-1.5 rounded-lg transition-colors"
                  style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)' }}
                  title="Toggle menu"
                >
                  <div className="i-ph:list text-lg" />
                </button>
                <h1 className="text-base font-semibold text-white">Projects</h1>
              </div>
              <Link to="/" className="px-3 py-1.5 text-sm font-semibold text-white rounded-lg transition-colors flex items-center gap-1.5"
                style={{ backgroundColor: '#1A1A1A' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#2A2A2A')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1A1A1A')}
              >
                <div className="i-ph:plus text-sm" />
                New Chat
              </Link>
            </div>
          </div>
        </header>

        {/* Filters */}
        <div className="px-3 sm:px-6 py-3 flex-shrink-0" style={{ background: '#080808', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <Form method="get" className="relative">
              <div className="i-ph:magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-sm" style={{ color: 'rgba(255,255,255,0.3)' }} />
              <input
                type="text"
                name="search"
                defaultValue={search}
                placeholder="Search projects..."
                className="pl-9 pr-4 py-1.5 text-sm rounded-lg focus:outline-none w-full md:w-56"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'white' }}
                onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)')}
                onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)')}
              />
              <input type="hidden" name="status" value={status} />
            </Form>

            <div className="flex items-center gap-2">
              <Form method="get" className="flex gap-2">
                <input type="hidden" name="search" value={search} />
                {[
                  { name: 'sort', options: [['last_edited','Last edited'],['created','Created'],['name','Name']] },
                  { name: 'status', options: [['all','Any status'],['active','Active'],['archived','Archived']] },
                ].map(({ name, options }) => (
                  <select key={name} name={name} defaultValue={name === 'status' ? status : undefined}
                    onChange={(e) => e.currentTarget.form?.submit()}
                    className="px-3 py-1.5 text-xs rounded-lg focus:outline-none cursor-pointer"
                    style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.6)' }}
                  >
                    {options.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
                  </select>
                ))}
              </Form>

              <div className="flex items-center gap-1 ml-1">
                {(['gallery', 'list'] as const).map((mode) => (
                  <button key={mode} onClick={() => setViewMode(mode)}
                    className="p-1.5 rounded-lg transition-colors"
                    style={{
                      background: viewMode === mode ? 'rgba(255,255,255,0.1)' : 'transparent',
                      color: viewMode === mode ? 'white' : 'rgba(255,255,255,0.4)',
                    }}
                  >
                    <div className={mode === 'gallery' ? 'i-ph:grid-four text-base' : 'i-ph:list text-base'} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="px-6 py-4">
            {projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="i-ph:folder-open text-6xl text-bolt-elements-textTertiary mb-4" />
                <h3 className="text-lg font-medium text-bolt-elements-textPrimary mb-2">
                  {search ? 'No projects found' : 'No projects yet'}
                </h3>
                <p className="text-bolt-elements-textSecondary mb-6">
                  {search 
                    ? 'Try adjusting your search or filters'
                    : 'Start a new chat to create your first project'}
                </p>
                {!search && (
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                  >
                    <div className="i-ph:plus" />
                    New Chat
                  </Link>
                )}
              </div>
            ) : viewMode === 'gallery' ? (
              /* Gallery View */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {/* Create New Project Card */}
                <Link
                  to="/"
                  className="group block"
                >
                  <div className="bg-bolt-elements-background-depth-2 rounded-lg border-2 border-dashed border-bolt-elements-borderColor overflow-hidden hover:border-bolt-elements-borderColorActive transition-colors">
                    {/* Plus Icon Area */}
                    <div className="aspect-video bg-bolt-elements-background-depth-3 flex items-center justify-center relative overflow-hidden">
                      <div className="text-bolt-elements-textSecondary group-hover:text-bolt-elements-textPrimary transition-colors">
                        <div className="i-ph:plus text-6xl" />
                      </div>
                    </div>
                    
                    {/* Project Info */}
                    <div className="p-4">
                      <h4 className="text-sm font-medium text-bolt-elements-textSecondary group-hover:text-bolt-elements-textPrimary transition-colors">
                        Create new project
                      </h4>
                      <div className="text-xs text-bolt-elements-textTertiary">
                        Start a new chat
                      </div>
                    </div>
                  </div>
                </Link>

                {/* Existing Projects */}
                {projects.map((project) => (
                  <Link
                    key={project.id}
                    to={`/chat/${project.id}`}
                    className="group block"
                  >
                    <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor overflow-hidden hover:border-bolt-elements-borderColorActive transition-colors">
                      {/* Live Preview */}
                      <div className="aspect-video bg-bolt-elements-background-depth-3 flex items-center justify-center relative overflow-hidden">
                        <ClientOnly fallback={
                          project.thumbnail_url ? (
                            <img 
                              src={project.thumbnail_url} 
                              alt={project.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-bolt-elements-textTertiary">
                              <div className="i-ph:image text-4xl" />
                            </div>
                          )
                        }>
                          {() => <LiveProjectPreview projectId={project.id} className="w-full h-full" />}
                        </ClientOnly>
                      </div>
                      
                      {/* Project Info */}
                      <div className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="text-sm font-medium text-bolt-elements-textPrimary group-hover:text-blue-500 transition-colors line-clamp-1">
                            {project.name}
                          </h4>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button 
                              className="p-1 rounded hover:bg-bolt-elements-background-depth-4"
                              onClick={(e) => {
                                e.preventDefault();
                                // Add to favorites logic
                              }}
                            >
                              <div className="i-ph:star text-bolt-elements-textSecondary hover:text-yellow-500" />
                            </button>
                            <button 
                              className="p-1 rounded hover:bg-bolt-elements-background-depth-4"
                              onClick={(e) => {
                                e.preventDefault();
                                setDeleteConfirm(project.id);
                              }}
                            >
                              <div className="i-ph:trash text-bolt-elements-textSecondary hover:text-red-500" />
                            </button>
                          </div>
                        </div>
                        <div className="text-xs text-bolt-elements-textSecondary">
                          Edited {new Date(project.updated_at).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              /* List View */
              <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor overflow-hidden">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 px-4 py-2 border-b border-bolt-elements-borderColor text-xs font-medium text-bolt-elements-textSecondary">
                  <div className="col-span-5">Name</div>
                  <div className="col-span-3">Created at</div>
                  <div className="col-span-3">Created by</div>
                  <div className="col-span-1"></div>
                </div>
                
                {/* Table Body */}
                <div>
                  {projects.map((project) => (
                    <Link
                      key={project.id}
                      to={`/chat/${project.id}`}
                      className="grid grid-cols-12 gap-4 px-4 py-3 border-b border-bolt-elements-borderColor last:border-b-0 hover:bg-bolt-elements-background-depth-3 transition-colors group"
                    >
                      {/* Name with Live Preview */}
                      <div className="col-span-5 flex items-center gap-3">
                        <div className="w-16 h-10 bg-bolt-elements-background-depth-3 rounded flex-shrink-0 overflow-hidden">
                          <ClientOnly fallback={
                            project.thumbnail_url ? (
                              <img 
                                src={project.thumbnail_url} 
                                alt={project.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-bolt-elements-textTertiary">
                                <div className="i-ph:image text-lg" />
                              </div>
                            )
                          }>
                            {() => <LiveProjectPreview projectId={project.id} className="w-full h-full" />}
                          </ClientOnly>
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-bolt-elements-textPrimary group-hover:text-blue-500 transition-colors truncate">
                            {project.name}
                          </div>
                          <div className="text-xs text-bolt-elements-textSecondary">
                            Edited {new Date(project.updated_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      
                      {/* Created at */}
                      <div className="col-span-3 flex items-center text-sm text-bolt-elements-textSecondary">
                        {new Date(project.created_at).toLocaleDateString('en-US', { 
                          month: 'short', 
                          day: 'numeric',
                          year: 'numeric'
                        })}
                      </div>
                      
                      {/* Created by */}
                      <div className="col-span-3 flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs">
                          {user.email?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <span className="text-sm text-bolt-elements-textSecondary truncate">
                          {user.email?.split('@')[0] || 'User'}
                        </span>
                      </div>
                      
                      {/* Actions */}
                      <div className="col-span-1 flex items-center justify-end gap-1">
                        <button 
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-bolt-elements-background-depth-4 rounded"
                          onClick={(e) => {
                            e.preventDefault();
                            // Add to favorites logic
                          }}
                        >
                          <div className="i-ph:star text-bolt-elements-textSecondary hover:text-yellow-500" />
                        </button>
                        <button 
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-bolt-elements-background-depth-4 rounded"
                          onClick={(e) => {
                            e.preventDefault();
                            setDeleteConfirm(project.id);
                          }}
                        >
                          <div className="i-ph:trash text-bolt-elements-textSecondary hover:text-red-500" />
                        </button>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Delete Confirmation Dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor p-6 max-w-sm">
            <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-2">Delete Project?</h3>
            <p className="text-bolt-elements-textSecondary mb-6">
              Are you sure you want to delete this project? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-4 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const project = projects.find(p => p.id === deleteConfirm);
                  if (project) {
                    handleDelete(deleteConfirm, project.name);
                  }
                }}
                disabled={isDeleting}
                className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}