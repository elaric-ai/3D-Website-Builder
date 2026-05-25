/**
 * SkillsView - Manage AI skills in the Cloud workbench
 */
import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { skillsStore, loadSkills, seedDefaultSkills, createSkill, updateSkill, deleteSkill } from '~/lib/stores/skills';
import type { UserSkill } from '~/lib/stores/skills';
import { classNames } from '~/utils/classNames';

// Matches the "Get started" button style from the landing page header
const btnPrimary = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors';
const btnPrimaryStyle = { backgroundColor: '#1A1A1A' };
const btnPrimaryHover = (e: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>) =>
  ((e.currentTarget as HTMLElement).style.backgroundColor = '#2A2A2A');
const btnPrimaryLeave = (e: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>) =>
  ((e.currentTarget as HTMLElement).style.backgroundColor = '#1A1A1A');

// Matches the "Sign In" link style — plain text
const btnGhost = 'text-sm font-medium text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors';

type ViewMode = 'list' | 'create' | 'edit';

export function SkillsView() {
  const { skills, isLoading } = useStore(skillsStore);
  const [mode, setMode] = useState<ViewMode>('list');
  const [editingSkill, setEditingSkill] = useState<UserSkill | null>(null);
  const [search, setSearch] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  useEffect(() => {
    loadSkills().then(() => seedDefaultSkills());
  }, []);

  const filtered = skills.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.slug.toLowerCase().includes(search.toLowerCase()) ||
      (s.description?.toLowerCase().includes(search.toLowerCase()) ?? false)
  );

  const handleEdit = (skill: UserSkill) => {
    setEditingSkill(skill);
    setMode('edit');
  };

  const handleDelete = async (id: string) => {
    if (deleteConfirm === id) {
      await deleteSkill(id);
      setDeleteConfirm(null);
    } else {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
    }
  };

  if (mode === 'create' || mode === 'edit') {
    return (
      <SkillForm
        skill={editingSkill}
        onSave={async (data) => {
          if (mode === 'edit' && editingSkill) {
            await updateSkill(editingSkill.id, data);
          } else {
            await createSkill(data);
          }
          setEditingSkill(null);
          setMode('list');
        }}
        onCancel={() => {
          setEditingSkill(null);
          setMode('list');
        }}
      />
    );
  }

  return (
    <div className="flex flex-col w-full h-full overflow-hidden p-5 gap-5 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-bolt-elements-textPrimary">Skills</h2>
          <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
            Click <span className="font-mono text-bolt-elements-textSecondary">@</span> in chat to attach a skill to your message
          </p>
        </div>
        <button
          onClick={() => setMode('create')}
          className={btnPrimary}
          style={btnPrimaryStyle}
          onMouseEnter={btnPrimaryHover}
          onMouseLeave={btnPrimaryLeave}
        >
          <div className="i-ph:plus-bold text-xs" />
          Add Skill
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <div className="i-ph:magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-bolt-elements-textTertiary text-sm" />
        <input
          type="text"
          placeholder="Search skills..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-lg text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary focus:outline-none focus:border-bolt-elements-borderColorActive transition-colors"
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-2 text-bolt-elements-textTertiary text-sm">
            <div className="i-ph:spinner-gap animate-spin text-lg" />
            Loading skills...
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-bolt-elements-background-depth-3 flex items-center justify-center">
            <div className="i-ph:lightning text-2xl text-bolt-elements-textTertiary" />
          </div>
          <div>
            <p className="text-sm font-medium text-bolt-elements-textPrimary">No skills yet</p>
            <p className="text-xs text-bolt-elements-textTertiary mt-1">
              Create a skill to give the AI specialized instructions
            </p>
          </div>
          <button
            onClick={() => setMode('create')}
            className={btnPrimary}
            style={btnPrimaryStyle}
            onMouseEnter={btnPrimaryHover}
            onMouseLeave={btnPrimaryLeave}
          >
            Create your first skill
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto flex flex-col gap-2">
          {filtered.map((skill) => (
            <SkillCard
              key={skill.id}
              skill={skill}
              onEdit={() => handleEdit(skill)}
              onDelete={() => handleDelete(skill.id)}
              deleteConfirm={deleteConfirm === skill.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface SkillCardProps {
  skill: UserSkill;
  onEdit: () => void;
  onDelete: () => void;
  deleteConfirm: boolean;
}

function SkillCard({ skill, onEdit, onDelete, deleteConfirm }: SkillCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-bolt-elements-borderColor rounded-lg bg-bolt-elements-background-depth-2 hover:border-bolt-elements-borderColorActive transition-colors">
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-bolt-elements-textPrimary">{skill.name}</span>
              {skill.category && (
                <span className="text-xs px-2 py-0.5 rounded-full border border-bolt-elements-borderColor text-bolt-elements-textTertiary">
                  {skill.category}
                </span>
              )}
            </div>
            <code className="text-xs text-bolt-elements-textTertiary mt-0.5 block font-mono">@skill:{skill.slug}</code>
            {skill.description && (
              <p className="text-xs text-bolt-elements-textSecondary mt-1 line-clamp-2">{skill.description}</p>
            )}
          </div>

          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1.5 rounded-md text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3 transition-colors"
              title={expanded ? 'Collapse' : 'Preview'}
            >
              <div className={classNames('i-ph:caret-down text-sm transition-transform', expanded ? 'rotate-180' : '')} />
            </button>
            <button
              onClick={onEdit}
              className="p-1.5 rounded-md text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3 transition-colors"
              title="Edit"
            >
              <div className="i-ph:pencil-simple text-sm" />
            </button>
            <button
              onClick={onDelete}
              className={classNames(
                'p-1.5 rounded-md transition-colors text-sm',
                deleteConfirm
                  ? 'bg-red-500/10 text-red-400'
                  : 'text-bolt-elements-textTertiary hover:text-red-400 hover:bg-bolt-elements-background-depth-3'
              )}
              title={deleteConfirm ? 'Click again to confirm' : 'Delete'}
            >
              <div className={deleteConfirm ? 'i-ph:warning' : 'i-ph:trash'} />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-bolt-elements-borderColor">
            <pre className="text-xs text-bolt-elements-textSecondary whitespace-pre-wrap font-mono bg-bolt-elements-background-depth-3 rounded-lg p-3 max-h-40 overflow-y-auto">
              {skill.content}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

interface SkillFormProps {
  skill?: UserSkill | null;
  onSave: (data: Omit<UserSkill, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  onCancel: () => void;
}

function SkillForm({ skill, onSave, onCancel }: SkillFormProps) {
  const [name, setName] = useState(skill?.name || '');
  const [slug, setSlug] = useState(skill?.slug || '');
  const [description, setDescription] = useState(skill?.description || '');
  const [content, setContent] = useState(skill?.content || '');
  const [category, setCategory] = useState(skill?.category || '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(!!skill);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const autoSlug = (val: string) =>
    val.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 40);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugManuallyEdited) setSlug(autoSlug(val));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Name is required';
    if (!slug.trim()) e.slug = 'Slug is required';
    if (!/^[a-z0-9-]+$/.test(slug)) e.slug = 'Only lowercase letters, numbers, hyphens';
    if (!content.trim()) e.content = 'Content is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(), slug: slug.trim(),
        description: description.trim(), content: content.trim(),
        category: category.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const inputBase = 'w-full px-3 py-2 bg-bolt-elements-background-depth-3 border rounded-lg text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary focus:outline-none transition-colors';
  const inputNormal = `${inputBase} border-bolt-elements-borderColor focus:border-bolt-elements-borderColorActive`;
  const inputError = `${inputBase} border-red-500/50 focus:border-red-500`;

  return (
    <div className="flex flex-col h-full p-5 gap-5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onCancel} className="p-1.5 rounded-lg text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3 transition-colors">
          <div className="i-ph:arrow-left text-sm" />
        </button>
        <h2 className="text-base font-semibold text-bolt-elements-textPrimary">
          {skill ? 'Edit Skill' : 'New Skill'}
        </h2>
      </div>

      <div className="flex flex-col gap-4">
        {/* Name */}
        <div>
          <label className="block text-xs font-medium text-bolt-elements-textSecondary mb-1.5">
            Name <span className="text-red-400">*</span>
          </label>
          <input type="text" value={name} onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Frontend Design"
            className={errors.name ? inputError : inputNormal} />
          {errors.name && <p className="text-xs text-red-400 mt-1">{errors.name}</p>}
        </div>

        {/* Slug */}
        <div>
          <label className="block text-xs font-medium text-bolt-elements-textSecondary mb-1.5">
            Slug <span className="text-red-400">*</span>
            <span className="text-bolt-elements-textTertiary font-normal ml-1.5">
              used as <code className="font-mono">@skill:slug</code>
            </span>
          </label>
          <input type="text" value={slug}
            onChange={(e) => { setSlug(e.target.value); setSlugManuallyEdited(true); }}
            placeholder="e.g. frontend"
            className={classNames(errors.slug ? inputError : inputNormal, 'font-mono')} />
          {errors.slug && <p className="text-xs text-red-400 mt-1">{errors.slug}</p>}
        </div>

        {/* Category */}
        <div>
          <label className="block text-xs font-medium text-bolt-elements-textSecondary mb-1.5">Category</label>
          <input type="text" value={category} onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. Design, Backend, Writing"
            className={inputNormal} />
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-medium text-bolt-elements-textSecondary mb-1.5">Description</label>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description of what this skill does"
            className={inputNormal} />
        </div>

        {/* Content */}
        <div>
          <label className="block text-xs font-medium text-bolt-elements-textSecondary mb-1.5">
            Content <span className="text-red-400">*</span>
            <span className="text-bolt-elements-textTertiary font-normal ml-1.5">injected into AI context</span>
          </label>
          <textarea value={content} onChange={(e) => setContent(e.target.value)}
            placeholder={`Write instructions for the AI...\n\nExample:\n## Design Principles\n- Use bold typography\n- Prefer dark themes`}
            rows={10}
            className={classNames(errors.content ? inputError : inputNormal, 'resize-none font-mono')} />
          {errors.content && <p className="text-xs text-red-400 mt-1">{errors.content}</p>}
          <p className="text-xs text-bolt-elements-textTertiary mt-1">{content.length} chars</p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-4 pt-1">
          <button
            onClick={handleSubmit}
            disabled={saving}
            className={classNames(btnPrimary, 'flex-1 disabled:opacity-50 disabled:cursor-not-allowed')}
            style={btnPrimaryStyle}
            onMouseEnter={btnPrimaryHover}
            onMouseLeave={btnPrimaryLeave}
          >
            {saving && <div className="i-ph:spinner-gap animate-spin text-sm" />}
            {skill ? 'Save Changes' : 'Create Skill'}
          </button>
          <button onClick={onCancel} className={btnGhost}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
