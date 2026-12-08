/** Les deux sélecteurs de thème (bouton de la barre, liste du menu « ⋯ ») partagent le même choix. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeChoice } from '../src/ui/ThemeChoice';
import { setTheme } from '../src/ui/theme';

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  act(() => setTheme('system'));
  localStorage.clear();
});

describe('choix du thème', () => {
  it('un choix dans le menu se voit sur le bouton, qui repart de ce thème', () => {
    act(() => setTheme('system'));
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        <>
          <ThemeChoice button />
          <ThemeChoice />
        </>,
      ),
    );
    const button = host.querySelector('button')!;
    const select = host.querySelector('select')!;
    expect(button.querySelector('.lucide-monitor')).not.toBeNull();

    act(() => {
      select.value = 'dark';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(button.querySelector('.lucide-moon')).not.toBeNull();

    // Suivant après « sombre » : « comme le système »
    act(() => button.click());
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(select.value).toBe('system');
  });
});
