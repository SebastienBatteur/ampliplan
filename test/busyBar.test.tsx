/** Barre de chargement : texte de l'étape, secondes écoulées après 2 s. */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BusyBar } from '../src/ui/BusyBar';
import { useStore } from '../src/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.useRealTimers());

describe('barre de chargement', () => {
  it('étape affichée, puis le temps écoulé', () => {
    vi.useFakeTimers();
    act(() => useStore.getState().setLang('fr'));
    const el = document.createElement('div');
    const root = createRoot(el);
    act(() => root.render(<BusyBar label={useStore.getState().t('plan.traceStep.ai')} />));
    expect(el.querySelector('[role=status]')?.textContent).toContain("Lecture du plan par l'IA");
    expect(el.textContent).not.toContain(' s');
    act(() => void vi.advanceTimersByTime(3000));
    expect(el.textContent).toContain('3 s');
    act(() => root.unmount());
  });
});
