/**
 * Téléphone, colonne affichée : une seule partie dépliée à la fois (essai sur iPhone du 2026-12-09 : à trois dans la
 * colonne, les propriétés et la palette n'avaient que quelques lignes). Grand écran inchangé.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePanels } from '../src/ui/SidePanels';
import { useStore } from '../src/store';
import { STORAGE_PREFIX } from '../src/brand';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

function screen(narrow: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: narrow && q.includes('max-width: 800px'),
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  vi.unstubAllGlobals();
  localStorage.clear();
  act(() => useStore.getState().select(null));
});

function mount() {
  // Colonne affichée, les trois parties dépliées (disposition retenue d'un grand écran)
  localStorage.setItem(
    STORAGE_PREFIX + 'sidePanels',
    JSON.stringify({ hidden: false, treeOpen: true, propsOpen: true, paletteOpen: true }),
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <SidePanels tree={<div className="t-tree" />} props={<div className="t-props" />} palette={<div className="t-palette" />} />,
    ),
  );
  return host;
}
const shown = (h: HTMLElement) => ['t-tree', 't-props', 't-palette'].filter((c) => h.querySelector('.' + c));
const toggles = (h: HTMLElement) => [...h.querySelectorAll<HTMLButtonElement>('.side-toggle')];

describe('colonne de gauche au téléphone', () => {
  it('une seule partie dépliée, « Propriétés » par défaut', () => {
    screen(true);
    const h = mount();
    expect(shown(h)).toEqual(['t-props']);
    expect(h.querySelector('.side-splitter')).toBeNull();
  });

  it('déplier une partie replie les autres, toucher la partie ouverte la replie', () => {
    screen(true);
    const h = mount();
    act(() => toggles(h)[2].click());
    expect(shown(h)).toEqual(['t-palette']);
    act(() => toggles(h)[0].click());
    expect(shown(h)).toEqual(['t-tree']);
    act(() => toggles(h)[0].click());
    expect(shown(h)).toEqual([]);
  });

  it('sélectionner un élément (dans le dessin) montre ses propriétés', () => {
    screen(true);
    const h = mount();
    act(() => toggles(h)[2].click());
    act(() => useStore.getState().select(useStore.getState().project.roots[0].id));
    expect(shown(h)).toEqual(['t-props']);
  });

  it('« Installation » dépliée : une sélection la garde ouverte (menus « ＋ » et contextuel)', () => {
    screen(true);
    const h = mount();
    act(() => toggles(h)[0].click());
    act(() => useStore.getState().select(useStore.getState().project.roots[0].id));
    expect(shown(h)).toEqual(['t-tree']);
  });

  it('grand écran : les trois parties restent dépliées ensemble', () => {
    screen(false);
    const h = mount();
    expect(shown(h)).toEqual(['t-tree', 't-props', 't-palette']);
    act(() => toggles(h)[0].click());
    expect(shown(h)).toEqual(['t-props', 't-palette']);
  });
});
