/**
 * Tableau dont les différentiels sont sur une rangée à part (rangée 1), les disjoncteurs sur les rangées 2 et 3 :
 * une question par rangée « quel différentiel la protège ? » (jamais devinée), au lieu d'une question par circuit.
 * Une sensibilité donnée en corrigeant la proposition règle la question correspondante. Lectures SIMULÉES.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { answerRowParent, decide } from '../src/assist/apply';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { findNode, findParent } from '../src/model/tree';
import type { Project } from '../src/model/types';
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
        dev({ startModule: 0, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CFA240E', ratedCurrentA: 40 }),
        dev({ startModule: 2, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CDA240E', ratedCurrentA: 40, residualCurrentmA: 30 }),
      ],
    },
    { row: 1, devices: [dev({ startModule: 0, ratedCurrentA: 16, curve: 'B', label: 'Lumières' }), dev({ startModule: 1, ratedCurrentA: 20, curve: 'B', label: 'Prises' })] },
    { row: 2, devices: [dev({ startModule: 0, ratedCurrentA: 20, curve: 'B', label: 'Lave-linge' })] },
  ],
  notes: null,
};

const read = (): Project => {
  const p0 = newExistingProject('Relevé');
  return addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'r'.repeat(64), label: 'Photo du tableau', reading, engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'x' }, now: '2026-12-05T10:00:00Z' }).project;
};
const rcdProposal = (p: Project, model: string) =>
  p.evidence!.proposals.find((x) => x.change.op === 'createNode' && x.change.props.device === 'rcd' && x.change.props.reference === `Hager ${model}`)!;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('différentiels sur une rangée à part', () => {
  it('une question par rangée, au choix parmi les différentiels du tableau ou aucun', () => {
    const p = read();
    const qs = p.evidence!.questions;
    expect(qs.some((q) => q.text.key === 'assist.q.parentUnknown')).toBe(false);
    const rows = qs.filter((q) => q.about.prop === '@rowParent');
    expect(rows.map((q) => [q.text.params?.row, q.members?.map((m) => m.label)])).toEqual([
      [2, ['Lumières', 'Prises']],
      [3, ['Lave-linge']],
    ]);
    // Deux différentiels et « aucun » (le tableau)
    expect(rows[0].options?.map((o) => o.label)).toEqual(['rcd', 'rcd', 'board']);
  });

  it('la réponse place toute la rangée sous le différentiel choisi ; la sensibilité corrigée règle sa question', () => {
    let p = read();
    const cfa = rcdProposal(p, 'CFA240E');
    const cda = rcdProposal(p, 'CDA240E');
    const residualQ = p.evidence!.questions.find((q) => q.about.tempKey === (cfa.change.op === 'createNode' ? cfa.change.tempKey : '') && q.about.prop === 'residualCurrent')!;
    expect(residualQ.status).toBe('open');
    const all = p.evidence!.proposals.filter((x) => x.status === 'pending').map((x) => x.id);
    p = decide(p, { accept: all, edits: { [cfa.id]: { props: { residualCurrent: 300 } } } });
    expect(p.evidence!.questions.find((q) => q.id === residualQ.id)).toMatchObject({ status: 'answered', answer: 300 });

    const row2 = p.evidence!.questions.find((q) => q.about.prop === '@rowParent' && q.text.params?.row === 2)!;
    p = answerRowParent(p, row2.id, cda.change.op === 'createNode' ? cda.change.tempKey : '');
    const cdaId = p.evidence!.proposals.find((x) => x.id === cda.id)!.createdNodeId!;
    for (const m of p.evidence!.questions.find((q) => q.id === row2.id)!.members!) {
      expect(findParent(p.roots, m.nodeId!)?.id).toBe(cdaId);
      expect(p.evidence!.provenance.find((x) => x.nodeId === m.nodeId && x.prop === '@parent')?.basis).toBe('confirmed');
    }
    // Les circuits gardent leur câble
    expect(findNode(p.roots, cdaId)!.children.every((c) => c.children.some((x) => x.kind === 'cable'))).toBe(true);
  });

  it('panneau : pas de liste vide, valeurs des appareils acceptés visibles, position avec son appareil', () => {
    let p = read();
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    expect(el.querySelector('.assist-bulk')).toBeNull();
    // Accepter le premier différentiel avec « Corriger » : sa position est acceptée avec lui
    const btn = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === label)!;
    act(() => btn(t('assist.edit')).click());
    const input = [...el.querySelectorAll('label')].find((l) => l.textContent?.startsWith(t('prop.residualCurrent')))!.querySelector('input') as HTMLInputElement;
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, '300');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => btn(t('assist.acceptEdited')).click());
    p = useStore.getState().project;
    const cfa = rcdProposal(p, 'CFA240E');
    expect(cfa.status).toBe('accepted');
    expect(p.evidence!.proposals.filter((x) => x.change.op === 'place' && 'tempKey' in x.change.target && cfa.change.op === 'createNode' && x.change.target.tempKey === cfa.change.tempKey).map((x) => x.status)).toEqual(['accepted']);
    const accepted = el.querySelector('.assist-accepted')!;
    expect(accepted.textContent).toContain('300 mA');
    expect(accepted.textContent).toContain('Hager CFA240E');
    expect(el.textContent).not.toContain('Sensibilité du différentiel');
  });
});
