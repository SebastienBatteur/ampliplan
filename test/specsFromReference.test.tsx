/**
 * Caractéristiques tirées de la référence (catalogue du fabricant, par l'IA) : jamais proposées ni appliquées d'office,
 * seulement offertes comme réponse aux questions de l'assistant, marquées « d'après la référence ». Lectures SIMULÉES.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { boardPhotoPrompt } from '../src/ai/boardPhotoAi';
import { decide } from '../src/assist/apply';
import { draftFromObservations, observeReading } from '../src/assist/boardDraft';
import { useStore } from '../src/store';
import { walk } from '../src/model/tree';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { AssistPanel } from '../src/ui/AssistPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'high', ...o,
});
const ref = (o: Partial<NonNullable<PhotoDeviceT['fromReference']>>) => ({ poles: null, ratedCurrentA: null, curve: null, residualCurrentmA: null, rcdType: null, ...o });
const reading = (...devices: PhotoDeviceT[]): PhotoReadingT => ({ rows: [{ row: 0, devices }], notes: null });

describe('brouillon', () => {
  it('valeur illisible : question avec la réponse d’après la référence, aucune proposition de cette valeur', () => {
    const obs = observeReading({
      reading: reading(
        dev({ startModule: 0, widthModules: 2, kind: 'rcd', brand: 'Hager', model: 'CDA240E', ratedCurrentA: 40, fromReference: ref({ residualCurrentmA: 30, rcdType: 'a', poles: '2p' }) }),
        // Calibre lu (20) et calibre d'après la référence (16) : la valeur lue l'emporte, aucune question
        dev({ startModule: 2, widthModules: 2, brand: 'Hager', model: 'MWN220A', ratedCurrentA: 20, label: 'Prises', fromReference: ref({ ratedCurrentA: 16, curve: 'C', poles: '1P+N' }) }),
        // Valeur d'après la référence hors des valeurs admises : ignorée
        dev({ startModule: 4, label: 'Four', fromReference: ref({ curve: 'Z', ratedCurrentA: -3 }) }),
      ),
      sourceId: 's1',
      engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'h' },
      now: '2026-12-05T09:00:00Z',
    });
    const d = draftFromObservations({ observations: obs, boardId: 'B', now: '2026-12-05T09:00:00Z' });
    const q = (prop: string, label: string) => d.questions.find((x) => x.about.prop === prop && x.text.params?.label === label);
    // Différentiel : sensibilité, type et pôles proposés en réponse, avec la référence
    expect(q('residualCurrent', 'A-C') ?? q('residualCurrent', '1/1')).toBeTruthy();
    const rcd = d.questions.filter((x) => x.text.params?.ref === 'Hager CDA240E');
    expect(rcd.map((x) => [x.about.prop, x.options?.[0]])).toEqual(
      expect.arrayContaining([
        ['residualCurrent', expect.objectContaining({ value: 30, label: 'reference' })],
        ['rcdType', expect.objectContaining({ value: 'A', label: 'reference' })],
        ['poles', expect.objectContaining({ value: '2P', label: 'reference' })],
      ]),
    );
    // Disjoncteur : calibre lu → pas de question ; courbe et pôles d'après la référence
    expect(q('ratedCurrent', 'Prises')).toBeUndefined();
    expect(q('curve', 'Prises')?.options).toEqual([expect.objectContaining({ value: 'C', label: 'reference' })]);
    expect(q('poles', 'Prises')?.options?.[0].value).toBe('1P+N');
    // Valeurs hors des valeurs admises : la question reste, sans réponse proposée ; pas de question de pôles
    expect(q('curve', 'Four')?.options).toBeUndefined();
    expect(q('ratedCurrent', 'Four')?.options).toBeUndefined();
    expect(q('poles', 'Four')).toBeUndefined();
    // Aucune proposition n'écrit une valeur venue de la référence
    const written = d.proposals.flatMap((p) => (p.change.op === 'createNode' ? [p.change.props] : p.change.op === 'setProp' ? [{ [p.change.prop]: p.change.value }] : []));
    expect(written.some((p) => p.residualCurrent === 30 || p.curve === 'C' || p.rcdType === 'A' || p.poles === '1P+N')).toBe(false);
  });

  it('consigne de l’IA : déductions à part, seulement pour une référence connue et ce qui n’est pas lisible', () => {
    const p = boardPhotoPrompt({ rows: 3, perRow: 13, lang: 'fr', composed: true });
    expect(p).toContain('fromReference');
    expect(p).toContain('Never put a value in fromReference that you read on the device');
  });
});

describe('assistant', () => {
  let root: Root | null = null;
  afterEach(() => {
    if (root) act(() => root!.unmount());
    root = null;
    document.body.innerHTML = '';
  });

  it('montre la réponse d’après la référence ; la choisir répond à la question', () => {
    let p = newExistingProject('Relevé');
    const B = mainBoardId(p)!;
    p = addBoardReading(p, {
      boardId: B,
      sha256: 'h'.repeat(64),
      label: 'Photo du tableau',
      reading: reading(dev({ startModule: 0, brand: 'Hager', model: 'MWN220A', ratedCurrentA: 20, label: 'Prises', fromReference: ref({ curve: 'C' }) })),
      engine: { provider: 'anthropic', model: 'm', promptVersion: 'board-photo-2', inputHash: 'x' },
      now: '2026-12-05T09:00:00Z',
    }).project;
    // Questions liées à l'appareil : posées une fois sa création acceptée
    for (let i = 0; i < 4; i++) p = decide(p, { accept: p.evidence!.proposals.filter((x) => x.status === 'pending').map((x) => x.id) }, '2026-12-05T09:01:00Z');
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<AssistPanel onClose={() => {}} />));
    const t = useStore.getState().t;
    const label = t('assist.fromReference', { ref: 'Hager MWN220A' });
    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
    expect(btn?.textContent).toContain('C');
    act(() => btn!.click());
    const q = useStore.getState().project.evidence!.questions.find((x) => x.about.prop === 'curve');
    expect(q).toMatchObject({ status: 'answered', answer: 'C' });
    // Valeur écrite dans l'installation, comme une réponse de l'utilisateur (confirmée par lui)
    const mcb = [...walk(useStore.getState().project.roots)].map((x) => x.node).find((n) => n.props.reference === 'Hager MWN220A');
    expect(mcb?.props.curve).toBe('C');
  });
});
