/**
 * Avis de fin d'ouverture : peu de remarques dépliées (la conversion d'un fichier au format 1 doit se lire) ; un
 * clic dans les remarques ne ferme pas l'avis (essai réel du 2026-12-09).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRIEF_MS, OPEN_UP_TO, ResultNotice } from '../src/ui/ResultNotice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

function mount(warnings: string[], brief = false) {
  const onClose = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ResultNotice text="Projet ouvert" warnings={warnings} brief={brief} onClose={onClose} />));
  return { h: host, onClose };
}

describe('avis de fin d’ouverture', () => {
  it('un avis passager se ferme seul, sauf s’il a des remarques', () => {
    vi.useFakeTimers();
    try {
      const passing = mount([], true);
      act(() => void vi.advanceTimersByTime(BRIEF_MS - 1));
      expect(passing.onClose).not.toHaveBeenCalled();
      act(() => void vi.advanceTimersByTime(1));
      expect(passing.onClose).toHaveBeenCalledTimes(1);
      act(() => root!.unmount());
      passing.h.remove();

      const toRead = mount(['Photo manquante'], true);
      act(() => void vi.advanceTimersByTime(BRIEF_MS * 2));
      expect(toRead.onClose).not.toHaveBeenCalled();
      act(() => root!.unmount());
      toRead.h.remove();

      const normal = mount([]);
      act(() => void vi.advanceTimersByTime(BRIEF_MS * 2));
      expect(normal.onClose).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('peu de remarques : dépliées', () => {
    const { h } = mount(['Projet au format 1 : il sera enregistré au nouveau format.']);
    expect(h.querySelector('details')!.open).toBe(true);
  });

  it('beaucoup de remarques : repliées', () => {
    const { h } = mount(Array.from({ length: OPEN_UP_TO + 1 }, (_, i) => 'remarque ' + i));
    expect(h.querySelector('details')!.open).toBe(false);
  });

  it('un clic dans les remarques ne ferme pas l’avis, un clic sur le texte le ferme', () => {
    const { h, onClose } = mount(['a']);
    act(() => h.querySelector<HTMLElement>('summary')!.click());
    act(() => h.querySelector<HTMLElement>('li')!.click());
    expect(onClose).not.toHaveBeenCalled();
    act(() => h.querySelector<HTMLElement>('.toast > div')!.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('sans remarque : pas de rubrique', () => {
    const { h } = mount([]);
    expect(h.querySelector('details')).toBeNull();
  });
});
