/**
 * Valeurs reprises d'une photo, d'un document ou d'un import (« ? ») : bouton « Vérifié sur place » dans les
 * propriétés, qui les confirme toutes d'un clic (origine gardée, historique), en une étape d'annulation.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { confirmNodeValues, unconfirmedProps } from '../src/assist/apply';
import { emptyEvidence, type Provenance } from '../src/assist/evidence';
import { unconfirmedMarks } from '../src/assist/marks';
import { createNode, emptyProject } from '../src/model/tree';
import type { Project } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

function sample(): { p: Project; id: string } {
  const p = emptyProject();
  const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', reference: 'Hager MWN220A' });
  realBoards(p)[0].children.push(prot);
  const pv = (prop: string, basis: Provenance['basis']): Provenance => ({ nodeId: prot.id, prop, basis, observations: [], confidence: 0.8, at: '2026-12-01T10:00:00.000Z' });
  p.evidence = { ...emptyEvidence(), provenance: [pv('ratedCurrent', 'observed'), pv('curve', 'aiInferred'), pv('reference', 'imported'), pv('@node', 'observed'), pv('poles', 'manual')] };
  return { p, id: prot.id };
}

describe('confirmer les valeurs d’un élément', () => {
  it('toutes les valeurs « ? » deviennent confirmées, l’origine reste ; @node et saisies manuelles inchangés', () => {
    const { p, id } = sample();
    expect(unconfirmedProps(p, id).sort()).toEqual(['curve', 'ratedCurrent', 'reference']);
    const q = confirmNodeValues(p, id, '2026-12-06T12:00:00.000Z');
    expect(unconfirmedMarks(q).has(id)).toBe(false);
    const by = (prop: string) => q.evidence!.provenance.find((x) => x.prop === prop)!;
    expect(by('ratedCurrent')).toMatchObject({ basis: 'confirmed', origin: 'observed', at: '2026-12-06T12:00:00.000Z' });
    expect(by('@node').basis).toBe('observed');
    expect(by('poles').basis).toBe('manual');
    expect(q.evidence!.history.filter((h) => h.note === 'confirmé').map((h) => h.refs?.prop).sort()).toEqual(['curve', 'ratedCurrent', 'reference']);
    expect(confirmNodeValues(q, id)).toBe(q);
  });

  it('propriétés : bandeau et bouton « Vérifié sur place » ; un clic retire les « ? », une étape', () => {
    useStore.getState().setLang('fr');
    const { p, id } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setView('unifilar'));
    act(() => useStore.getState().select(id));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<PropsPanel />));
    const banner = host.querySelector('.props-unconfirmed');
    expect(banner?.textContent).toContain('Calibre');
    expect(host.querySelectorAll('label.field.uncertain').length).toBeGreaterThan(0);
    const steps = useStore.getState().past.length;
    act(() => (banner!.querySelector('button') as HTMLButtonElement).click());
    expect(host.querySelector('.props-unconfirmed')).toBeNull();
    expect(host.querySelectorAll('label.field.uncertain').length).toBe(0);
    expect(useStore.getState().past.length).toBe(steps + 1);
  });
});
