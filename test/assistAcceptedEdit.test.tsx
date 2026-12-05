/**
 * Assistant : les appareils acceptés restent visibles (liste ouverte) et se corrigent sur place ; le nombre de pôles
 * se confirme dans le formulaire, la valeur d'après la référence proposée mais jamais choisie d'office. SIMULÉ.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { decide } from '../src/assist/apply';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { findNode } from '../src/model/tree';
import { useStore } from '../src/store';
import { AssistPanel } from '../src/ui/AssistPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'high', ...o,
});
const reading: PhotoReadingT = {
  rows: [
    {
      row: 0,
      devices: [
        dev({ startModule: 0, widthModules: 2, brand: 'Hager', model: 'MWN220A', ratedCurrentA: 20, curve: 'C', label: 'Prises', fromReference: { poles: '2P', ratedCurrentA: null, curve: null, residualCurrentmA: null, rcdType: null } }),
      ],
    },
  ],
  notes: null,
};

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('appareils acceptés', () => {
  it('restent listés, et le nombre de pôles se confirme sur place', () => {
    const p0 = newExistingProject('Relevé');
    let p = addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'a'.repeat(64), label: 'Photo du tableau', reading, engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'x' }, now: '2026-12-05T10:00:00Z' }).project;
    p = decide(p, { accept: p.evidence!.proposals.filter((x) => x.status === 'pending').map((x) => x.id) });
    const prot = p.evidence!.proposals.find((x) => x.change.op === 'createNode' && x.change.kind === 'protection')!;
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const accepted = el.querySelector('.assist-accepted') as HTMLElement;
    // Liste ouverte (pas un bloc replié) : le texte est visible
    expect(accepted.tagName).toBe('DIV');
    expect(accepted.textContent).toContain('Hager MWN220A');
    expect(el.textContent).toContain('Nombre de pôles');
    const btn = (root0: HTMLElement, label: string) => [...root0.querySelectorAll('button')].find((b) => b.textContent === label)!;
    act(() => btn(accepted, t('assist.edit')).click());
    const poles = [...accepted.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === '1P+N'))!;
    // Proposée d'après la référence, mais pas choisie d'office
    expect(poles.value).toBe('');
    expect([...poles.options].find((o) => o.value === '2P')!.textContent).toContain(t('assist.fromRefOption'));
    act(() => {
      poles.value = '2P';
      poles.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => btn(accepted, t('assist.saveEdit')).click());
    const q = useStore.getState().project;
    expect(findNode(q.roots, prot.createdNodeId!)!.props.poles).toBe('2P');
    // La question sur les pôles n'est plus posée
    expect(el.textContent).not.toContain('Nombre de pôles');
    expect(el.querySelector('.assist-accepted')!.textContent).toContain('2P · 20 A');
  });
});
