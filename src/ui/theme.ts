/**
 * Thème de l'interface (charte § 6) : celui du système par défaut, ou un choix manuel retenu sur l'appareil.
 * Le choix pose `data-theme` sur <html> ; les couleurs sont dans src/styles.css. Le dessin, les exports et les
 * impressions ne dépendent pas du thème.
 */
import { STORAGE_PREFIX } from '../brand';

export type Theme = 'system' | 'light' | 'dark';
export const THEMES: Theme[] = ['system', 'light', 'dark'];
const KEY = STORAGE_PREFIX + 'theme';

export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement) {
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/** Choix courant, partagé par tous les sélecteurs (bouton de la barre et liste du menu « ⋯ »). */
let current: Theme | null = null;
const listeners = new Set<() => void>();

export function currentTheme(): Theme {
  return (current ??= storedTheme());
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTheme(theme: Theme) {
  current = theme;
  try {
    if (theme === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Stockage refusé (navigation privée) : le choix vaut pour cette page seulement
  }
  applyTheme(theme);
  for (const l of listeners) l();
}
