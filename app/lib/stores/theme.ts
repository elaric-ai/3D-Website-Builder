import { atom } from 'nanostores';

export type Theme = 'dark' | 'light';

export const kTheme = 'bolt_theme';

export function themeIsDark() {
  return themeStore.get() === 'dark';
}

export const DEFAULT_THEME = 'dark';

export const themeStore = atom<Theme>(initStore());

function initStore(): Theme {
  // Always use dark mode - ignore system preferences and persisted theme
  if (!import.meta.env.SSR) {
    // Force dark mode on the document
    document.querySelector('html')?.setAttribute('data-theme', 'dark');
    // Store it in localStorage
    localStorage.setItem(kTheme, 'dark');
    // Store it in cookie for server-side
    document.cookie = `bolt_theme=dark; path=/; max-age=31536000; SameSite=Lax`;
  }

  return 'dark' as Theme;
}

export function toggleTheme() {
  const currentTheme = themeStore.get();
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

  themeStore.set(newTheme);

  localStorage.setItem(kTheme, newTheme);
  
  // Also save as cookie for server-side detection
  document.cookie = `bolt_theme=${newTheme}; path=/; max-age=31536000; SameSite=Lax`;

  document.querySelector('html')?.setAttribute('data-theme', newTheme);
}