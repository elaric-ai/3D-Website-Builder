/**
 * Skills Store
 * Manages user skills — persisted in Supabase per user, global across all projects.
 * Skills can be referenced in chat via @skill:name
 */
import { map } from 'nanostores';

export interface UserSkill {
  id: string;
  name: string;
  slug: string;
  description?: string;
  content: string;
  category?: string;
  created_at: string;
  updated_at: string;
}

export interface SkillsState {
  skills: UserSkill[];
  isLoading: boolean;
  error: string | null;
  initialized: boolean;
}

export const skillsStore = map<SkillsState>({
  skills: [],
  isLoading: false,
  error: null,
  initialized: false,
});

/** Fetch all skills for the current user from the server */
export async function loadSkills() {
  if (skillsStore.get().initialized) return;

  skillsStore.setKey('isLoading', true);
  skillsStore.setKey('error', null);

  try {
    const res = await fetch('/api/skills');
    if (!res.ok) {
      // Not logged in or error — fall back to empty
      skillsStore.setKey('skills', []);
      skillsStore.setKey('initialized', true);
      return;
    }
    const data = await res.json() as { skills: UserSkill[] };
    skillsStore.setKey('skills', data.skills || []);
    skillsStore.setKey('initialized', true);
  } catch (e) {
    console.error('[SKILLS-STORE] Failed to load:', e);
    skillsStore.setKey('error', 'Failed to load skills');
  } finally {
    skillsStore.setKey('isLoading', false);
  }
}

/** Force reload (e.g. after login) */
export function resetSkillsStore() {
  skillsStore.set({ skills: [], isLoading: false, error: null, initialized: false });
}

export async function createSkill(data: Omit<UserSkill, 'id' | 'created_at' | 'updated_at'>) {
  const res = await fetch('/api/skills', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  const json = await res.json() as { skill?: UserSkill; error?: string };
  if (!res.ok || json.error) throw new Error(json.error || 'Failed to create skill');

  const skill = json.skill!;
  skillsStore.setKey('skills', [...skillsStore.get().skills, skill]);
  return skill;
}

export async function updateSkill(id: string, data: Partial<Omit<UserSkill, 'id' | 'created_at'>>) {
  const res = await fetch('/api/skills', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...data }),
  });

  const json = await res.json() as { skill?: UserSkill; error?: string };
  if (!res.ok || json.error) throw new Error(json.error || 'Failed to update skill');

  const updated = json.skill!;
  skillsStore.setKey(
    'skills',
    skillsStore.get().skills.map((s) => (s.id === id ? updated : s))
  );
  return updated;
}

export async function deleteSkill(id: string) {
  const res = await fetch('/api/skills', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });

  if (!res.ok) {
    const json = await res.json() as { error?: string };
    throw new Error(json.error || 'Failed to delete skill');
  }

  skillsStore.setKey('skills', skillsStore.get().skills.filter((s) => s.id !== id));
}

export function getSkillBySlug(slug: string): UserSkill | undefined {
  return skillsStore.get().skills.find((s) => s.slug === slug);
}

/** Parse @skill:slug mentions from a message and return matched skills */
export function parseSkillMentions(message: string): UserSkill[] {
  const regex = /@skill:([\w-]+)/g;
  const matches = [...message.matchAll(regex)];
  const skills: UserSkill[] = [];
  const seen = new Set<string>();

  for (const match of matches) {
    const slug = match[1];
    if (!seen.has(slug)) {
      const skill = getSkillBySlug(slug);
      if (skill) {
        skills.push(skill);
        seen.add(slug);
      }
    }
  }
  return skills;
}

/** Format skills for injection into the AI system prompt */
export function formatSkillsForPrompt(skills: UserSkill[]): string {
  if (skills.length === 0) return '';

  let formatted = '\n\n## 🎯 ACTIVE SKILLS\n';
  formatted += 'The user has activated the following skills. Follow these guidelines carefully:\n\n';

  for (const skill of skills) {
    formatted += `### ${skill.name}\n`;
    if (skill.description) formatted += `_${skill.description}_\n\n`;
    formatted += `${skill.content}\n\n`;
    formatted += '---\n\n';
  }
  return formatted;
}

/** Seed default skills for a new user (called once after first load if empty) */
export async function seedDefaultSkills() {
  const { skills, initialized } = skillsStore.get();
  if (!initialized || skills.length > 0) return;

  const defaults: Omit<UserSkill, 'id' | 'created_at' | 'updated_at'>[] = [
    {
      name: 'Frontend Design',
      slug: 'frontend',
      description: 'Create distinctive, production-grade frontend interfaces.',
      category: 'Design',
      content: `Create distinctive, production-grade frontend interfaces that avoid generic aesthetics.

## Design Principles
- Choose a bold aesthetic direction: brutally minimal, maximalist, retro-futuristic, organic, luxury, etc.
- Use distinctive typography — avoid Inter, Roboto, Arial. Choose characterful fonts.
- Commit to a cohesive color palette with dominant colors and sharp accents.
- Add motion: CSS animations, micro-interactions, scroll-triggered reveals.
- Use unexpected layouts: asymmetry, overlap, diagonal flow, generous negative space.

## Implementation
- Production-grade, functional code
- Visually striking and memorable
- Meticulously refined in every detail`,
    },
    {
      name: 'API Design',
      slug: 'api',
      description: 'Best practices for designing clean, RESTful APIs.',
      category: 'Backend',
      content: `Follow these API design best practices:

## REST Conventions
- Use nouns for resources: /users, /products, /orders
- Use HTTP verbs correctly: GET (read), POST (create), PUT/PATCH (update), DELETE (remove)
- Return appropriate status codes: 200, 201, 400, 401, 403, 404, 500

## Response Format
- Always return JSON: { data, error, meta }
- Include pagination: { data: [], meta: { total, page, limit } }
- Use snake_case for JSON keys

## Security
- Validate all inputs, use auth middleware, rate limit endpoints`,
    },
    {
      name: 'Responsive Web',
      slug: 'responsive',
      description: 'Build mobile-first, fully responsive web layouts.',
      category: 'Design',
      content: `Build mobile-first responsive layouts:

## Breakpoints
- Mobile: < 640px (default), Tablet: 640–1024px, Desktop: > 1024px

## Layout
- CSS Grid for 2D, Flexbox for 1D
- Fluid typography: clamp(min, preferred, max)
- Images: max-width: 100%, use srcset

## Accessibility
- Minimum touch target: 44x44px
- WCAG AA contrast (4.5:1)
- Focus states for keyboard navigation`,
    },
  ];

  for (const skill of defaults) {
    try {
      await createSkill(skill);
    } catch (e) {
      // Ignore duplicate slug errors on re-seed
      console.warn('[SKILLS-STORE] Seed skip:', e);
    }
  }
}
