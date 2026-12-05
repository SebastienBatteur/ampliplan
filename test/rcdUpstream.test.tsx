/**
 * Différentiel amont d'un différentiel (un autre différentiel, ou la ligne d'entrée du tableau), choisi dans
 * « Corriger » ; relecture de la même photo par l'IA à la demande (le cache ne la bloque plus). Lectures SIMULÉES.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { decide } from '../src/assist/apply';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading, cachedRun } from '../src/assist/survey';
import { findParent } from '../src/model/tree';
import type { Project } from '../src/model/types';
import { useStore } from '../src/store';
import { AssistPanel } from '../src/ui/AssistPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'high', ...o,
});
const rcds = (residual: number | null): PhotoReadingT => ({
  rows: [
    {
      row: 0,
      devices: [
        dev({ startModule: 0, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CFA240E', ratedCurrentA: 40, residualCurrentmA: residual }),
        dev({ startModule: 2, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CDA240E', ratedCurrentA: 40, residualCurrentmA: 30 }),
      ],
    },
  ],
  notes: null,
});
const engine = { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'same' };

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('relecture de la même photo', () => {
  it('sans demande : lecture en cache ; avec demande : nouvelle lecture, qui devient celle du cache', () => {
    const p0 = newExistingProject('Relevé');
    const B = mainBoardId(p0)!;
    const base = { boardId: B, sha256: 'z'.repeat(64), label: 'Photo du tableau', engine };
    const p1 = addBoardReading(p0, { ...base, reading: rcds(null), now: '2026-12-05T10:00:00Z' }).project;
    const again = addBoardReading(p1, { ...base, reading: rcds(300), now: '2026-12-05T11:00:00Z' });
    expect(again.cached).toBe(true);
    const forced = addBoardReading(p1, { ...base, reading: rcds(300), force: true, now: '2026-12-05T11:00:00Z' });
    expect(forced.cached).toBe(false);
    const pending = forced.project.evidence!.proposals.filter((x) => x.status === 'pending' && x.change.op === 'createNode');
    expect(pending.map((x) => (x.change.op === 'createNode' ? x.change.props.residualCurrent : null))).toEqual([300, 30]);
    expect(cachedRun(forced.project.evidence, base.sha256, 'same', B)).toBe('2026-12-05T11:00:00Z');
  });
});

describe('différentiel amont d’un différentiel', () => {
  it('au choix : un autre différentiel (accepté) ou la ligne d’entrée du tableau', () => {
    const p0 = newExistingProject('Relevé');
    const p: Project = addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'y'.repeat(64), label: 'Photo du tableau', engine, reading: rcds(300), now: '2026-12-05T10:00:00Z' }).project;
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const btns = (label: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent === label);
    // Différentiel encore à vérifier : proposé mais grisé ; la ligne d'entrée est le choix actuel
    act(() => btns(t('assist.edit'))[0].click());
    const parentSelect = () => [...el.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.textContent === t('assist.boardIncoming')))!;
    let select = parentSelect();
    expect([...select.options].map((o) => [o.textContent, o.disabled])).toEqual([
      [expect.stringContaining(t('assist.rcdNotAccepted')), true],
      [t('assist.boardIncoming'), false],
    ]);
    act(() => btns(t('assist.cancelEdit'))[0]?.click());
    // Le 300 mA accepté, le 30 mA peut être placé sous lui
    act(() => btns(t('assist.accept'))[0].click());
    act(() => btns(t('assist.edit'))[0].click());
    select = parentSelect();
    const first = [...select.options].find((o) => o.textContent?.includes('300 mA'))!;
    expect(first.disabled).toBe(false);
    act(() => {
      select.value = first.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => btns(t('assist.acceptEdited'))[0].click());
    const ev = useStore.getState().project.evidence!;
    const ids = ev.proposals.filter((x) => x.status === 'accepted' && x.change.op === 'createNode').map((x) => [x.change.op === 'createNode' ? x.change.props.residualCurrent : null, x.createdNodeId]);
    const cfa = ids.find((x) => x[0] === 300)![1] as string;
    const cda = ids.find((x) => x[0] === 30)![1] as string;
    expect(findParent(useStore.getState().project.roots, cda)?.id).toBe(cfa);
  });
  it('déjà acceptés : l’amont de chaque différentiel est montré et se corrige sur place', () => {
    const p0 = newExistingProject('Relevé');
    let p: Project = addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'w'.repeat(64), label: 'Photo du tableau', engine, reading: rcds(300), now: '2026-12-05T10:00:00Z' }).project;
    p = decide(p, { accept: p.evidence!.proposals.filter((x) => x.status === 'pending').map((x) => x.id) });
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const rows = () => [...el.querySelectorAll('.assist-accepted li')] as HTMLElement[];
    expect(rows().map((r) => r.textContent)).toEqual([expect.stringContaining(t('assist.boardIncoming')), expect.stringContaining(t('assist.boardIncoming'))]);
    const cda = rows().find((r) => r.textContent?.includes('CDA240E'))!;
    act(() => [...cda.querySelectorAll('button')].find((b) => b.textContent === t('assist.edit'))!.click());
    const select = [...cda.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.textContent === t('assist.boardIncoming')))!;
    const cfa = [...select.options].find((o) => o.textContent?.includes('300 mA'))!;
    act(() => {
      select.value = cfa.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => [...cda.querySelectorAll('button')].find((b) => b.textContent === t('assist.saveEdit'))!.click());
    const after = rows().find((r) => r.textContent?.includes('CDA240E'))!;
    expect(after.textContent).toContain('300 mA 40 A (1/1)');
    const ids = useStore.getState().project.evidence!.proposals.filter((x) => x.change.op === 'createNode' && x.change.props.device === 'rcd');
    const id = (mA: number) => ids.find((x) => x.change.op === 'createNode' && x.change.props.residualCurrent === mA)!.createdNodeId!;
    expect(findParent(useStore.getState().project.roots, id(30))?.id).toBe(id(300));
  });
});
