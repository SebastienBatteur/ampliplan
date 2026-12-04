/** Documents joints à un projet : chacun rangé selon le type choisi, sans rien lire ni déduire. */
import { describe, expect, it } from 'vitest';
import { emptyProject, walk } from '../src/model/tree';
import { newExistingProject } from '../src/assist/project';
import { docTypeOf, guessDocType, placeDocuments, type ReadDoc } from '../src/ui/startDocuments';

const sha = (c: string) => c.repeat(64);
const doc = (type: ReadDoc['type'], c: string, img = true): ReadDoc => ({ type, name: type + '.jpg', href: 'asset:' + sha(c), sha256: sha(c), mime: 'image/jpeg', size: 1000, ...(img ? { w: 4000, h: 3000 } : {}) });
const planName = (n: number) => 'Plan ' + n;

describe('placeDocuments', () => {
  it('plan : fond de la première page, puis une nouvelle page', () => {
    const r = placeDocuments(emptyProject(), [doc('plan', 'a'), doc('plan', 'b')], planName);
    const pages = r.project.plan.pages;
    expect(r.plans).toBe(2);
    expect(pages).toHaveLength(2);
    expect(pages[0].images[0]).toMatchObject({ href: 'asset:' + sha('a'), background: true, w: 12000, h: 9000 });
    expect(pages[1]).toMatchObject({ name: 'Plan 2' });
    expect(pages[1].images[0].href).toBe('asset:' + sha('b'));
    expect(r.project.evidence).toBeUndefined();
  });

  it('plan DXF : à sa largeur réelle', () => {
    const r = placeDocuments(emptyProject(), [{ ...doc('plan', 'a'), widthMm: 9000 }], planName);
    expect(r.project.plan.pages[0].images[0]).toMatchObject({ w: 9000, h: 6750 });
  });

  it('photo du tableau : photo du tableau principal à caler, la seconde gardée comme document', () => {
    const p = newExistingProject('Relevé');
    const board = [...walk(p.roots)].find((x) => x.node.kind === 'board')!.node;
    const r = placeDocuments(p, [doc('boardPhoto', 'a'), doc('boardPhoto', 'b')], planName);
    const photo = r.project.boards?.[board.id]?.photo;
    expect(r.boardPhoto).toBe(true);
    expect(photo).toMatchObject({ href: 'asset:' + sha('a'), imgW: 4000, imgH: 3000, opacity: 0.6 });
    expect(photo?.rows).toBeUndefined();
    const kept = r.project.evidence!.sources;
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ kind: 'equipmentPhoto', sha256: sha('b'), about: { nodeId: board.id } });
    // Pas une photo lue : la vue Tableau ne passe pas en relevé par l'assistant
    expect(kept.some((s) => s.kind === 'boardPhoto')).toBe(false);
  });

  it('compteur, ancien schéma, autre : gardés comme documents, sans rien changer à l\'installation', () => {
    const p = newExistingProject('Relevé');
    const r = placeDocuments(p, [doc('meterPhoto', 'a'), doc('oldSchema', 'b', false), doc('other', 'c', false)], planName);
    expect(r.project.roots).toBe(p.roots);
    expect(r.project.meta).toBe(p.meta);
    const s = r.project.evidence!.sources;
    expect(s.map((x) => x.kind)).toEqual(['equipmentPhoto', 'oldSchema', 'other']);
    const kinds = new Map([...walk(p.roots)].map((x) => [x.node.id, x.node.kind as string]));
    expect(s.map((x) => docTypeOf(x, (id) => kinds.get(id)))).toEqual(['meterPhoto', 'oldSchema', 'other']);
    expect(r.kept).toBe(3);
  });

  it('document sans original gardé : pas de source vide', () => {
    const r = placeDocuments(emptyProject(), [{ ...doc('other', 'a', false), sha256: '' }], planName);
    expect(r.kept).toBe(0);
    expect(r.project.evidence).toBeUndefined();
    // Signalé comme non joint, pas écarté sans un mot
    expect(r.rejected).toEqual(['other.jpg']);
  });
});

describe('guessDocType', () => {
  it('proposé d\'après le nom, sinon rien', () => {
    expect(guessDocType('compteur.jpg')).toBe('meterPhoto');
    expect(guessDocType('Tableau principal.jpg')).toBe('boardPhoto');
    expect(guessDocType('eendraadschema.pdf')).toBe('oldSchema');
    expect(guessDocType('rez.dxf')).toBe('plan');
    expect(guessDocType('maison.pdf', 'application/pdf')).toBe('plan');
    expect(guessDocType('IMG_1234.jpg', 'image/jpeg')).toBeUndefined();
  });
});
