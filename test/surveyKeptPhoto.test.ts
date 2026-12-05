/**
 * Photo du tableau jointe deux fois (ou seconde photo gardée comme document), puis lue : la lecture compte pour le
 * brouillon. Avant, elle était rangée sous le document et le brouillon annonçait « 0 appareils lus ».
 * Lectures SIMULÉES (inventées pour les tests).
 */
import { describe, expect, it } from 'vitest';
import type { PhotoDeviceT, PhotoReadingT } from '../src/ai/boardPhoto';
import { mainBoardId, newExistingProject } from '../src/assist/project';
import { addBoardReading } from '../src/assist/survey';
import { placeDocuments, type ReadDoc } from '../src/ui/startDocuments';

const dev = (o: Partial<PhotoDeviceT>): PhotoDeviceT => ({
  startModule: 0, widthModules: 1, kind: 'mcb', brand: null, model: null, poles: null, ratedCurrentA: null, curve: null,
  residualCurrentmA: null, rcdType: null, label: null, circuitRef: null, confidence: 'high', ...o,
});
const reading: PhotoReadingT = {
  rows: [{ row: 0, devices: [dev({ startModule: 0, widthModules: 2, kind: 'rcd', residualCurrentmA: 300, ratedCurrentA: 40 }), dev({ startModule: 2, ratedCurrentA: 20 }), dev({ startModule: 3, ratedCurrentA: 16 })] }],
  notes: null,
};
const sha = 'c'.repeat(64);

describe('photo du tableau gardée comme document puis lue', () => {
  it('devient la photo lue : appareils proposés', () => {
    const p0 = newExistingProject('Relevé');
    const B = mainBoardId(p0)!;
    // Ancien projet : la photo lue existe déjà comme simple document du tableau
    const p = { ...p0, evidence: { ...p0.evidence!, sources: [{ id: 'src_doc', sha256: sha, kind: 'equipmentPhoto' as const, label: 'Image (21).jpg', addedAt: 'x', about: { nodeId: B } }] } };
    const r = addBoardReading(p, { boardId: B, sha256: sha, label: 'Photo du tableau', reading, engine: { provider: 'local', model: 'm', promptVersion: 'v', inputHash: 'h1' }, now: '2026-12-05T08:00:00Z' });
    expect(r.summary!.devices).toBe(3);
    const s = r.project.evidence!.sources;
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ id: 'src_doc', kind: 'boardPhoto', label: 'Image (21).jpg' });
    // Relecture : lecture en cache, mêmes propositions
    const again = addBoardReading(r.project, { boardId: B, sha256: sha, label: 'Photo du tableau', engine: { provider: 'local', model: 'm', promptVersion: 'v', inputHash: 'h1' }, now: '2026-12-05T08:05:00Z' });
    expect(again.cached).toBe(true);
    expect(again.summary!.devices).toBe(3);
  });
});

describe('document déjà joint', () => {
  const doc = (type: ReadDoc['type'], c: string, name = type + '.jpg'): ReadDoc => ({ type, name, href: 'asset:' + c.repeat(64), sha256: c.repeat(64), mime: 'image/jpeg', size: 1, w: 4000, h: 3000 });
  it('pas ajouté une seconde fois (photo du tableau posée, document gardé, même envoi)', () => {
    const p = newExistingProject('Relevé');
    const a = placeDocuments(p, [doc('boardPhoto', 'a'), doc('meterPhoto', 'b'), doc('meterPhoto', 'b', 'copie.jpg')], (n) => 'Plan ' + n);
    expect(a.boardPhoto).toBe(true);
    expect(a.kept).toBe(1);
    expect(a.already).toEqual(['copie.jpg']);
    const b = placeDocuments(a.project, [doc('boardPhoto', 'a'), doc('meterPhoto', 'b'), doc('other', 'd')], (n) => 'Plan ' + n);
    expect(b.already).toEqual(['boardPhoto.jpg', 'meterPhoto.jpg']);
    expect(b.kept).toBe(1);
    expect(b.project.evidence!.sources.map((s) => s.sha256)).toEqual(['b'.repeat(64), 'd'.repeat(64)]);
  });
});
