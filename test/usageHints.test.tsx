/** « Qu'alimente le circuit ? » : usages fréquents pour le calibre en tête, rien de choisi d'office. SIMULÉ. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { decide } from '../src/assist/apply';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { usagesForRating } from '../src/assist/usageHints';
import { useStore } from '../src/store';
import { AssistPanel } from '../src/ui/AssistPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'high', ...o,
});
const reading: PhotoReadingT = { rows: [{ row: 0, devices: [dev({ startModule: 0, widthModules: 2, ratedCurrentA: 32, curve: 'C' })] }], notes: null };

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('usages d’après le calibre', () => {
  it('table : éclairage et prises pour 16 A, cuisson pour 32 A ; rien sans calibre', () => {
    expect(usagesForRating(16).slice(0, 2)).toEqual(['light', 'socket']);
    expect(usagesForRating(32)).toContain('appliance:cooker');
    expect(usagesForRating(32)).not.toContain('socket');
    expect(usagesForRating(undefined)).toEqual([]);
  });

  it('la question liste d’abord les usages fréquents, sans en choisir un', () => {
    const p0 = newExistingProject('Relevé');
    let p = addBoardReading(p0, { boardId: mainBoardId(p0)!, sha256: 'u'.repeat(64), label: 'Photo du tableau', reading, engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'x' }, now: '2026-12-05T10:00:00Z' }).project;
    p = decide(p, { accept: p.evidence!.proposals.filter((x) => x.status === 'pending').map((x) => x.id) });
    act(() => useStore.getState().setLang('fr'));
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const select = [...el.querySelectorAll('select')].find((s) => s.querySelector('optgroup'))!;
    const groups = [...select.querySelectorAll('optgroup')];
    expect(groups[0].label).toBe('Fréquents pour 32 A');
    expect(groups[0].querySelector('option')!.textContent).toBe('Cuisinière');
    expect(select.value).toBe('');
    // Tous les usages restent proposés
    expect(groups[1].textContent).toContain('Prise');
  });
});
