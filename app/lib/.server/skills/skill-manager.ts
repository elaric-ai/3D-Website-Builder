/**
 * Skill Manager
 * Loads and manages AI agent skills for custom projects
 * Uses Vite's ?raw import to load .md files at build time (edge-compatible)
 */

// Import skill files as raw strings at build time
import frontendDesignSkillRaw from './anthropic/frontend-design/SKILL.md?raw';
import responsiveWebSkillRaw from './anthropic/responsive-web/SKILL.md?raw';
import apiDesignSkillRaw from './anthropic/api-design/SKILL.md?raw';
import webcontainerSkillRaw from './custom/webcontainer-setup/SKILL.md?raw';

interface SkillMetadata {
  name: string;
  description: string;
  category?: string;
  source?: 'anthropic' | 'custom';
  license?: string;
}

interface Skill {
  metadata: SkillMetadata;
  content: string;
}

/**
 * Parse frontmatter manually (edge-compatible)
 */
function parseFrontmatter(content: string): { data: Record<string, any>; content: string } {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);
  
  if (!match) {
    return { data: {}, content };
  }
  
  const [, frontmatter, markdown] = match;
  const data: Record<string, any> = {};
  
  // Parse YAML-like frontmatter
  frontmatter.split('\n').forEach(line => {
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0) {
      const key = line.substring(0, colonIndex).trim();
      const value = line.substring(colonIndex + 1).trim();
      data[key] = value;
    }
  });
  
  return { data, content: markdown };
}

export class SkillManager {
  private skills: Map<string, Skill> = new Map();
  private initialized = false;

  /**
   * Initialize skill manager - load skills from imported .md files
   */
  async init() {
    if (this.initialized) return;

    // Load skills from .md files (imported at build time via ?raw)
    this.loadSkillsFromImports();
    this.initialized = true;
    console.log(`[SKILLS] Loaded ${this.skills.size} skills`);
  }

  /**
   * Load skills from Vite ?raw imports (edge-compatible)
   */
  private loadSkillsFromImports() {
    const skillImports = [
      {
        name: 'frontend-design',
        source: 'anthropic' as const,
        content: frontendDesignSkillRaw,
      },
      {
        name: 'responsive-web',
        source: 'anthropic' as const,
        content: responsiveWebSkillRaw,
      },
      {
        name: 'api-design',
        source: 'anthropic' as const,
        content: apiDesignSkillRaw,
      },
      {
        name: 'webcontainer-setup',
        source: 'custom' as const,
        content: webcontainerSkillRaw,
      },
    ];

    for (const skillImport of skillImports) {
      const { data, content } = parseFrontmatter(skillImport.content);
      
      const metadata: SkillMetadata = {
        name: data.name || skillImport.name,
        description: data.description || '',
        category: data.category,
        source: skillImport.source,
        license: data.license,
      };

      this.skills.set(metadata.name, {
        metadata,
        content,
      });
      
      console.log(`[SKILLS] Loaded: ${metadata.name} from ${skillImport.source}`);
    }
  }



  /**
   * Select relevant skills based on user message and project type
   */
  selectSkills(userMessage: string, projectType: 'ecommerce' | 'custom'): Skill[] {
    // Ecommerce projects don't use skills (they have system prompt)
    if (projectType === 'ecommerce') {
      console.log('[SKILLS] 🚫 Ecommerce project - no skills injected');
      return [];
    }

    const selected: Skill[] = [];
    const msgLower = userMessage.toLowerCase();

    console.log('[SKILLS] 🎯 Analyzing user intent:', userMessage.substring(0, 100));

    // Always include frontend-design for web projects
    if (this.isWebProject(msgLower)) {
      const frontendSkill = this.skills.get('frontend-design');
      if (frontendSkill) {
        selected.push(frontendSkill);
        const preview = frontendSkill.content.split(' ').slice(0, 50).join(' ');
        console.log('[SKILLS] ✅ Added frontend-design');
        console.log('[SKILLS] 📄 Preview:', preview + '...');
      }
    }

    // Add responsive-web for landing pages, websites
    if (this.needsResponsiveDesign(msgLower)) {
      const responsiveSkill = this.skills.get('responsive-web');
      if (responsiveSkill) {
        selected.push(responsiveSkill);
        const preview = responsiveSkill.content.split(' ').slice(0, 50).join(' ');
        console.log('[SKILLS] ✅ Added responsive-web');
        console.log('[SKILLS] 📄 Preview:', preview + '...');
      }
    }

    // Add API design for backend requests
    if (this.needsBackend(msgLower)) {
      const apiSkill = this.skills.get('api-design');
      if (apiSkill) {
        selected.push(apiSkill);
        const preview = apiSkill.content.split(' ').slice(0, 50).join(' ');
        console.log('[SKILLS] ✅ Added api-design');
        console.log('[SKILLS] 📄 Preview:', preview + '...');
      }
    }

    // Add WebContainer setup skill for all custom projects
    const webcontainerSkill = this.skills.get('webcontainer-setup');
    if (webcontainerSkill) {
      selected.push(webcontainerSkill);
      const preview = webcontainerSkill.content.split(' ').slice(0, 50).join(' ');
      console.log('[SKILLS] ✅ Added webcontainer-setup');
      console.log('[SKILLS] 📄 Preview:', preview + '...');
    }

    console.log(`[SKILLS] 📊 Total skills selected: ${selected.length}`);
    console.log(`[SKILLS] 📝 Skills: ${selected.map(s => s.metadata.name).join(', ')}`);
    
    return selected;
  }

  /**
   * Check if message indicates a web project
   */
  private isWebProject(message: string): boolean {
    const webKeywords = [
      'website', 'page', 'landing', 'dashboard', 'app', 'interface',
      'ui', 'component', 'web', 'site', 'portal', 'platform'
    ];
    return webKeywords.some(kw => message.includes(kw));
  }

  /**
   * Check if message needs responsive design
   */
  private needsResponsiveDesign(message: string): boolean {
    const keywords = [
      'landing', 'website', 'page', 'responsive', 'mobile', 'site'
    ];
    return keywords.some(kw => message.includes(kw));
  }

  /**
   * Check if message needs backend/API
   */
  private needsBackend(message: string): boolean {
    const keywords = [
      'api', 'backend', 'database', 'server', 'endpoint', 'rest', 'graphql'
    ];
    return keywords.some(kw => message.includes(kw));
  }

  /**
   * Get all available skills (for debugging)
   */
  getAllSkills(): SkillMetadata[] {
    return Array.from(this.skills.values()).map(s => s.metadata);
  }

  /**
   * Format skills for injection into AI prompt
   */
  formatSkillsForPrompt(skills: Skill[]): string {
    if (skills.length === 0) return '';

    let formatted = '\n\n## 🎯 ACTIVE SKILLS\n';
    formatted += 'You have access to specialized skills for this task. Follow these guidelines carefully:\n\n';

    for (const skill of skills) {
      formatted += `### ${skill.metadata.name}\n`;
      formatted += `${skill.content}\n\n`;
      formatted += '---\n\n';
    }

    return formatted;
  }
}

// Singleton instance
let skillManagerInstance: SkillManager | null = null;

export async function getSkillManager(): Promise<SkillManager> {
  if (!skillManagerInstance) {
    skillManagerInstance = new SkillManager();
    await skillManagerInstance.init();
  }
  return skillManagerInstance;
}
