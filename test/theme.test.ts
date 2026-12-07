/** Thème de l'interface : système par défaut, choix manuel retenu sur l'appareil et posé sur <html>. */
import { afterEach, describe, expect, it } from 'vitest';
import { applyTheme, setTheme, storedTheme } from '../src/ui/theme';
import { STORAGE_PREFIX } from '../src/brand';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('thème', () => {
  it('suit le système tant que rien n’est choisi', () => {
    expect(storedTheme()).toBe('system');
    applyTheme(storedTheme());
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('retient un choix manuel et le pose sur <html>', () => {
    setTheme('dark');
    expect(localStorage.getItem(STORAGE_PREFIX + 'theme')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(storedTheme()).toBe('dark');
    setTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('revenir à « comme le système » efface le choix', () => {
    setTheme('dark');
    setTheme('system');
    expect(localStorage.getItem(STORAGE_PREFIX + 'theme')).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('ignore une valeur inconnue', () => {
    localStorage.setItem(STORAGE_PREFIX + 'theme', 'violet');
    expect(storedTheme()).toBe('system');
  });
});
