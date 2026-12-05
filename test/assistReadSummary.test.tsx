/**
 * Assistant de relevé : chaque proposition de protection montre ce qui a été lu (sans ouvrir « Corriger »), les
 * valeurs illisibles marquées « ? », avec la valeur d'après la référence quand l'IA en donne une. Lectures SIMULÉES.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { useStore } from '../src/store';
import { AssistPanel, readSummary } from '../src/ui/AssistPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'medium', ...o,
});
const reading: PhotoReadingT = {
  rows: [
    {
      row: 0,
      devices: [
        dev({ startModule: 0, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CDA240E', poles: '2P', ratedCurrentA: 40, residualCurrentmA: 30, label: 'A-C', fromReference: { poles: null, ratedCurrentA: null, curve: null, residualCurrentmA: null, rcdType: 'A' } }),
        dev({ startModule: 2, widthModules: 2, brand: 'Hager', model: 'MWN220A', ratedCurrentA: 20, label: 'Prises', circuitRef: 'A', fromReference: { poles: '1P+N', ratedCurrentA: null, curve: 'C', residualCurrentmA: null, rcdType: null } }),
        dev({ startModule: 4, widthModules: 2, label: 'Four' }),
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

describe('valeurs lues d’une proposition', () => {
  it('ligne par appareil, « ? » pour ce qui manque, avec la valeur d’après la référence', () => {
    const p0 = newExistingProject('Relevé');
    const p = addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'h'.repeat(64), label: 'Photo du tableau', reading, engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'x' }, now: '2026-12-05T10:00:00Z' }).project;
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    const ev = p.evidence!;
    const lines = ev.proposals.filter((x) => x.status === 'pending').map((x) => readSummary(x, ev, t)).filter(Boolean);
    expect(lines).toContain("2P · 40 A · 30 mA · Type de différentiel ? (A d'après la référence) · Hager CDA240E · « A-C »");
    expect(lines).toContain("Pôles ? (1P+N d'après la référence) · 20 A · Courbe ? (C d'après la référence) · Hager MWN220A · « Prises » · Lettre imposée A");
    expect(lines).toContain('Calibre ? · Courbe ? · « Four »');

    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const shown = () => [...el.querySelectorAll('.assist-read')].map((x) => x.textContent);
    // D'abord le différentiel (les disjoncteurs en dépendent), ses valeurs lues visibles sans « Corriger »
    expect(shown()).toEqual([lines[0]]);
    const accept = [...el.querySelectorAll('button')].find((b) => b.textContent === t('assist.accept'))!;
    act(() => accept.click());
    expect(shown()).toEqual(expect.arrayContaining([lines[1], lines[2]]));
  });
});
