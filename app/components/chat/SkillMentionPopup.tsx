/**
 * @ Mention Popup
 * Three-level menu: Categories (Skills / Assets / Community Assets) → Items
 * Clicking a skill inserts @skill:slug
 * Clicking an asset inserts [asset: name](url) — supports multi-select
 * Clicking a community asset inserts @assettitle and stores prompt in memory
 */
import { useEffect, useRef, useState } from 'react';
import { useStore } from '@nanostores/react';
import { classNames } from '~/utils/classNames';
import type { UserSkill } from '~/lib/stores/skills';
import { filesStore } from '~/lib/stores/files';

interface Asset {
  id: string;
  name: string;
  url: string;
  thumbnail_url?: string;
  mime_type?: string;
  source: 'upload' | 'generated';
  prompt?: string;
}

interface CommunityAsset {
  id: string;
  title: string;
  prompt: string;
  thumbnail_url?: string;
  category?: string;
}

interface Template {
  id: string;
  title: string;
  prompt: string;
  thumbnail_url?: string;
  category?: string;
  is_premium?: boolean;
}

interface SkillMentionPopupProps {
  skills: UserSkill[];
  onSelectSkill: (skill: UserSkill) => void;
  onSelectAsset: (asset: Asset) => void;
  onSelectAssets?: (assets: Asset[]) => void;
  onSelectCommunityAsset?: (asset: CommunityAsset) => void;
  onSelectTemplate?: (template: Template) => void;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement>;
}

type View = 'menu' | 'skills' | 'assets' | 'community-assets' | 'templates';

export function SkillMentionPopup({
  skills,
  onSelectSkill,
  onSelectAsset,
  onSelectAssets,
  onSelectCommunityAsset,
  onSelectTemplate,
  onClose,
  anchorRef,
}: SkillMentionPopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('menu');
  const [query, setQuery] = useState('');
  const [selectedAssets, setSelectedAssets] = useState<Set<string>>(new Set());
  const [communityAssets, setCommunityAssets] = useState<CommunityAsset[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Read assets directly from the file store (uploaded via code editor)
  const allFiles = useStore(filesStore.files);
  const localAssets: Asset[] = Object.entries(allFiles)
    .filter(([_, entry]) =>
      entry?.type === 'file' &&
      typeof entry.content === 'string' &&
      entry.content.startsWith('https://res.cloudinary.com')
    )
    .map(([path, entry]) => ({
      id: path,
      name: path.split('/').pop() || path,
      url: (entry as any).content,
      source: 'upload' as const,
    }));

  // Also fetch cloud assets from /api/assets
  const [cloudAssets, setCloudAssets] = useState<Asset[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);

  useEffect(() => {
    if (view === 'assets' && cloudAssets.length === 0 && !loadingCloud) {
      setLoadingCloud(true);
      fetch('/api/assets?type=all') // Fetch both images and videos
        .then((r) => r.json())
        .then((d: any) => setCloudAssets(d.assets || []))
        .catch(() => {})
        .finally(() => setLoadingCloud(false));
    }
  }, [view]);

  // Merge both sources, deduplicate by URL
  const allAssets: Asset[] = [
    ...localAssets,
    ...cloudAssets.filter(ca => !localAssets.some(la => la.url === ca.url)),
  ];

  // Fetch community assets when view changes
  useEffect(() => {
    if (view === 'community-assets' && communityAssets.length === 0 && !loadingCommunity) {
      setLoadingCommunity(true);
      fetch('/api/community-assets')
        .then((r) => r.json())
        .then((d: any) => setCommunityAssets(d.assets || []))
        .catch(() => {})
        .finally(() => setLoadingCommunity(false));
    }
  }, [view]);

  const filteredCommunityAssets = query
    ? communityAssets.filter((a) => a.title.toLowerCase().includes(query.toLowerCase()))
    : communityAssets;

  // Fetch templates when view changes
  useEffect(() => {
    if (view === 'templates' && templates.length === 0 && !loadingTemplates) {
      setLoadingTemplates(true);
      fetch('/api/templates')
        .then((r) => r.json())
        .then((d: any) => setTemplates(d.templates || []))
        .catch(() => {})
        .finally(() => setLoadingTemplates(false));
    }
  }, [view]);

  const filteredTemplates = query
    ? templates.filter((t) => t.title.toLowerCase().includes(query.toLowerCase()) || t.category?.toLowerCase().includes(query.toLowerCase()))
    : templates;

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        popupRef.current &&
        !popupRef.current.contains(e.target as Node) &&
        anchorRef?.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose, anchorRef]);

  const filteredSkills = query
    ? skills.filter(
        (s) =>
          s.name.toLowerCase().includes(query.toLowerCase()) ||
          s.slug.toLowerCase().includes(query.toLowerCase())
      )
    : skills;

  const filteredAssets = query
    ? allAssets.filter((a) => a.name.toLowerCase().includes(query.toLowerCase()))
    : allAssets;

  const toggleAsset = (asset: Asset) => {
    setSelectedAssets((prev) => {
      const next = new Set(prev);
      if (next.has(asset.id)) {
        next.delete(asset.id);
      } else {
        next.add(asset.id);
      }
      return next;
    });
  };

  const confirmAssets = () => {
    const chosen = filteredAssets.filter((a) => selectedAssets.has(a.id));
    if (chosen.length === 0) return;
    if (onSelectAssets) {
      onSelectAssets(chosen);
    } else {
      chosen.forEach((a) => onSelectAsset(a));
    }
    onClose();
  };

  return (
    <div
      ref={popupRef}
      className="absolute bottom-full left-0 mb-1 z-[9999] w-72 rounded-xl overflow-hidden backdrop-blur-xl"
      style={{
        background: 'rgba(17, 17, 17, 0.95)',
        border: '1px solid rgba(255,255,255,0.15)',
        boxShadow: '0 -4px 32px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.05)',
        pointerEvents: 'auto',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 px-3 py-2 bg-black/20"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}
      >
        {view !== 'menu' && (
          <button
            onMouseDown={(e) => { e.preventDefault(); setView('menu'); setQuery(''); setSelectedAssets(new Set()); }}
            className="text-xs transition-opacity hover:opacity-100 flex-shrink-0"
            style={{ color: 'rgba(255,255,255,0.4)', background: 'transparent', border: 'none' }}
          >
            <div className="i-ph:arrow-left text-sm" />
          </button>
        )}
        {view === 'menu' ? (
          <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>
            Mention
          </span>
        ) : (
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={view === 'skills' ? 'Search skills...' : 'Search assets...'}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-white/30"
            style={{ color: 'rgba(255,255,255,0.9)', caretColor: 'white' }}
            onMouseDown={(e) => e.stopPropagation()}
          />
        )}
        <button
          onMouseDown={(e) => { e.preventDefault(); onClose(); }}
          className="ml-auto flex-shrink-0 transition-opacity hover:opacity-100"
          style={{ color: 'rgba(255,255,255,0.3)', background: 'transparent', border: 'none' }}
        >
          <div className="i-ph:x text-xs" />
        </button>
      </div>

      {/* Body */}
      <div className="max-h-64 overflow-y-auto bg-black/10">
        {view === 'menu' && <MenuView onSelect={setView} />}
        {view === 'skills' && (
          <SkillsView
            skills={filteredSkills}
            onSelect={(skill) => { onSelectSkill(skill); onClose(); }}
          />
        )}
        {view === 'assets' && (
          <AssetsView
            assets={filteredAssets}
            loading={loadingCloud && allAssets.length === 0}
            selected={selectedAssets}
            onToggle={toggleAsset}
          />
        )}
        {view === 'community-assets' && (
          <CommunityAssetsView
            assets={filteredCommunityAssets}
            loading={loadingCommunity && communityAssets.length === 0}
            onSelect={(asset) => { onSelectCommunityAsset?.(asset); onClose(); }}
          />
        )}
        {view === 'templates' && (
          <TemplatesView
            templates={filteredTemplates}
            loading={loadingTemplates && templates.length === 0}
            onSelect={(template) => { onSelectTemplate?.(template); onClose(); }}
          />
        )}
      </div>

      {/* Confirm button for multi-select */}
      {view === 'assets' && (
        <div
          className="px-3 py-2 bg-black/20 flex items-center gap-2"
          style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}
        >
          {filteredAssets.length > 0 && (
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                const allSelected = filteredAssets.every(a => selectedAssets.has(a.id));
                if (allSelected) {
                  setSelectedAssets(new Set());
                } else {
                  setSelectedAssets(new Set(filteredAssets.map(a => a.id)));
                }
              }}
              className="text-xs transition-colors flex-shrink-0"
              style={{ color: 'rgba(255,255,255,0.5)', background: 'transparent', border: 'none' }}
            >
              {filteredAssets.every(a => selectedAssets.has(a.id)) ? 'Deselect all' : 'Select all'}
            </button>
          )}
          {selectedAssets.size > 0 && (
            <button
              onMouseDown={(e) => { e.preventDefault(); confirmAssets(); }}
              className="flex-1 py-1.5 rounded-lg text-sm font-medium transition-colors hover:bg-white/20"
              style={{ background: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.95)' }}
            >
              Add {selectedAssets.size} asset{selectedAssets.size > 1 ? 's' : ''} to message
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Menu View ───────────────────────────────────────────────────────────────

function MenuView({ onSelect }: { onSelect: (v: View) => void }) {
  const items = [
    { id: 'skills' as View, label: 'Skills', desc: 'Inject AI instructions', icon: 'i-ph:lightning-duotone' },
    { id: 'assets' as View, label: 'Assets', desc: 'Attach an image', icon: 'i-ph:image-duotone' },
    { id: 'community-assets' as View, label: 'Community Assets', desc: 'Reusable components', icon: 'i-ph:puzzle-piece-duotone' },
    { id: 'templates' as View, label: 'Templates', desc: 'Pre-built websites', icon: 'i-ph:layout-duotone' },
  ];

  return (
    <div className="py-1">
      {items.map((item, i) => (
        <button
          key={item.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(item.id); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
          style={{ 
            borderBottom: i < items.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 'none',
            background: 'transparent'
          }}
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(34, 34, 34, 0.8)', border: '1px solid rgba(255,255,255,0.15)' }}
          >
            <div className={classNames(item.icon, 'text-base')} style={{ color: 'rgba(255,255,255,0.7)' }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.85)' }}>{item.label}</p>
            <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>{item.desc}</p>
          </div>
          <div className="i-ph:caret-right text-xs" style={{ color: 'rgba(255,255,255,0.25)' }} />
        </button>
      ))}
    </div>
  );
}

// ─── Skills View ─────────────────────────────────────────────────────────────

function SkillsView({ skills, onSelect }: { skills: UserSkill[]; onSelect: (s: UserSkill) => void }) {
  if (skills.length === 0) {
    return (
      <div className="px-4 py-5 text-center">
        <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.5)' }}>No skills found</p>
        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.25)' }}>
          Create skills in Cloud → Skills
        </p>
      </div>
    );
  }

  return (
    <div className="py-1">
      {skills.map((skill, i) => (
        <button
          key={skill.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(skill); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
          style={{ 
            borderBottom: i < skills.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 'none',
            background: 'transparent'
          }}
        >
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-bold"
            style={{ background: 'rgba(34, 34, 34, 0.8)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)' }}
          >
            {skill.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium truncate" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {skill.name}
              </span>
              {skill.category && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0"
                  style={{ 
                    color: 'rgba(255,255,255,0.5)', 
                    border: '1px solid rgba(255,255,255,0.15)',
                    background: 'rgba(255,255,255,0.05)'
                  }}
                >
                  {skill.category}
                </span>
              )}
            </div>
            <p className="text-[10px] truncate mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
              @skill:{skill.slug}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
}

// ─── Assets View ─────────────────────────────────────────────────────────────

function AssetsView({
  assets, loading, selected, onToggle,
}: {
  assets: Asset[];
  loading?: boolean;
  selected: Set<string>;
  onToggle: (a: Asset) => void;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 gap-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
        <div className="i-ph:spinner-gap animate-spin text-lg" />
        <span className="text-sm">Loading assets...</span>
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="px-4 py-5 text-center">
        <div className="i-ph:image-duotone text-3xl mb-2 mx-auto" style={{ color: 'rgba(255,255,255,0.2)' }} />
        <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.5)' }}>No assets yet</p>
        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.25)' }}>
          Upload images in the Files panel or Cloud → Assets
        </p>
      </div>
    );
  }

  return (
    <div className="p-2 grid grid-cols-3 gap-1.5">
      {assets.map((asset) => {
        const isSelected = selected.has(asset.id);
        const isVideo = asset.mime_type?.startsWith('video/');
        return (
          <button
            key={asset.id}
            onMouseDown={(e) => { e.preventDefault(); onToggle(asset); }}
            className="group relative aspect-square rounded-lg overflow-hidden transition-all"
            style={{
              background: 'rgba(26, 26, 26, 0.9)',
              outline: isSelected ? '2px solid rgba(99,179,237,0.9)' : '2px solid transparent',
              outlineOffset: '1px',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
            title={asset.name}
          >
            {isVideo ? (
              <video
                src={asset.url}
                className="w-full h-full object-cover transition-transform group-hover:scale-105"
                preload="metadata"
                muted
              />
            ) : (
              <img
                src={asset.url}
                alt={asset.name}
                className="w-full h-full object-cover transition-transform group-hover:scale-105"
                loading="lazy"
              />
            )}
            {/* Video indicator badge */}
            {isVideo && (
              <div
                className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-medium flex items-center gap-0.5"
                style={{ background: 'rgba(0,0,0,0.7)', color: 'white' }}
              >
                <div className="i-ph:play-circle text-[10px]" />
                VIDEO
              </div>
            )}
            {/* Checkmark overlay */}
            {isSelected && (
              <div
                className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(99,179,237,0.9)' }}
              >
                <div className="i-ph:check-bold text-[9px] text-white" />
              </div>
            )}
            {/* Hover name */}
            <div
              className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-1"
              style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.7), transparent)' }}
            >
              <p className="text-[9px] text-white truncate w-full">{asset.name}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ─── Community Assets View ───────────────────────────────────────────────────

function CommunityAssetsView({
  assets, loading, onSelect,
}: {
  assets: CommunityAsset[];
  loading?: boolean;
  onSelect: (a: CommunityAsset) => void;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 gap-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
        <div className="i-ph:spinner-gap animate-spin text-lg" />
        <span className="text-sm">Loading assets...</span>
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="px-4 py-5 text-center">
        <div className="i-ph:puzzle-piece-duotone text-3xl mb-2 mx-auto" style={{ color: 'rgba(255,255,255,0.2)' }} />
        <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.5)' }}>No community assets yet</p>
        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.25)' }}>
          Check back soon for reusable components
        </p>
      </div>
    );
  }

  return (
    <div className="py-1">
      {assets.map((asset, i) => (
        <button
          key={asset.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(asset); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
          style={{ 
            borderBottom: i < assets.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 'none',
            background: 'transparent'
          }}
        >
          {asset.thumbnail_url && (
            <img
              src={asset.thumbnail_url}
              alt={asset.title}
              className="w-7 h-7 rounded-lg object-cover flex-shrink-0"
            />
          )}
          {!asset.thumbnail_url && (
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(34, 34, 34, 0.8)', border: '1px solid rgba(255,255,255,0.15)' }}
            >
              <div className="i-ph:puzzle-piece text-sm" style={{ color: 'rgba(255,255,255,0.7)' }} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium truncate" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {asset.title}
              </span>
              {asset.category && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0"
                  style={{ 
                    color: 'rgba(255,255,255,0.5)', 
                    border: '1px solid rgba(255,255,255,0.15)',
                    background: 'rgba(255,255,255,0.05)'
                  }}
                >
                  {asset.category}
                </span>
              )}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

// ─── Templates View ──────────────────────────────────────────────────────────

function TemplatesView({
  templates, loading, onSelect,
}: {
  templates: Template[];
  loading?: boolean;
  onSelect: (t: Template) => void;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 gap-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
        <div className="i-ph:spinner-gap animate-spin text-lg" />
        <span className="text-sm">Loading templates...</span>
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="px-4 py-5 text-center">
        <div className="i-ph:layout-duotone text-3xl mb-2 mx-auto" style={{ color: 'rgba(255,255,255,0.2)' }} />
        <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.5)' }}>No templates available</p>
        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.25)' }}>
          Check back soon for more templates
        </p>
      </div>
    );
  }

  return (
    <div className="py-1">
      {templates.map((template, i) => (
        <button
          key={template.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(template); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
          style={{ 
            borderBottom: i < templates.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 'none',
            background: 'transparent'
          }}
        >
          {template.thumbnail_url && (
            <img
              src={template.thumbnail_url}
              alt={template.title}
              className="w-7 h-7 rounded-lg object-cover flex-shrink-0"
            />
          )}
          {!template.thumbnail_url && (
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(34, 34, 34, 0.8)', border: '1px solid rgba(255,255,255,0.15)' }}
            >
              <div className="i-ph:layout text-sm" style={{ color: 'rgba(255,255,255,0.7)' }} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium truncate" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {template.title}
              </span>
              {template.is_premium && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0"
                  style={{ 
                    color: 'rgba(255,215,0,0.8)', 
                    border: '1px solid rgba(255,215,0,0.3)',
                    background: 'rgba(255,215,0,0.1)'
                  }}
                >
                  PRO
                </span>
              )}
              {template.category && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0"
                  style={{ 
                    color: 'rgba(255,255,255,0.5)', 
                    border: '1px solid rgba(255,255,255,0.15)',
                    background: 'rgba(255,255,255,0.05)'
                  }}
                >
                  {template.category}
                </span>
              )}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

// Keep for backward compat
export function useSkillMention(input: string, cursorPos: number) {
  const textBeforeCursor = input.slice(0, cursorPos);
  const match = textBeforeCursor.match(/@([\w-]*)$/);
  if (!match) return null;
  return {
    query: match[1],
    matchStart: textBeforeCursor.length - match[0].length,
    matchEnd: cursorPos,
  };
}
