/**
 * Dossier imprimé : tableau et plan en portrait quand le dessin y est imprimé plus grand (retour d'usage du
 * 5/12/2026) ; pages de texte en portrait (6/12/2026) ; unifilaire et étiquettes 1:1 en paysage.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { buildPages, paginate, PrintDocument, type PrintSections } from '../src/print/PrintDocument';
import { enclosures } from '../src/board/model';
import { computeNumbering, createNode, emptyProject } from '../src/model/tree';
import { checkProject } from '../src/rules';
import { translate } from '../src/i18n';
import type { Project } from '../src/model/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const SECTIONS: PrintSections = { unifilar: true, plan: true, board: true, circuits: false, legend: false, labels: false, checks: false, measures: false, bom: false };

/** Tableau principal de `rows` rangées, appareils placés ; plan d'un seul mur de w × h (mm). */
function project(rows: number, w: number, h: number): Project {
  const p = emptyProject();
  const [enc] = enclosures(p.roots);
  enc.board.props.rows = rows;
  p.boards = { [enc.board.id]: { slots: Object.fromEntries(enc.devices.map((d, i) => [d.id, { row: i % rows, col: 0 }])) } };
  p.plan.pages[0].walls = [{ a: { x: 0, y: 0 }, b: { x: w, y: h }, thickness: 200 }];
  return p;
}

function printed(p: Project) {
  const numbering = computeNumbering(p.roots);
  const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
  const pages = buildPages(ctx, 'A4', SECTIONS);
  const html = renderToStaticMarkup(<PrintDocument ctx={ctx} format="A4" sections={SECTIONS} />);
  return { pages, sections: html.split('<section').slice(1) };
}

const orientation = (p: Project, kind: string) => {
  const { pages, sections } = printed(p);
  const i = pages.findIndex((pg) => pg.kind.startsWith(kind));
  expect(i).toBeGreaterThanOrEqual(0);
  const portrait = !!pages[i].portrait;
  // La page imprimée suit : classe (page nommée « portrait ») et format retourné
  expect(sections[i]).toContain(portrait ? 'class="print-page portrait" style="width:210mm;height:297mm' : 'class="print-page" style="width:297mm;height:210mm');
  return portrait ? 'portrait' : 'paysage';
};

describe('Dossier imprimé : orientation des pages', () => {
  it('tableau de plusieurs rangées en portrait, tableau d’une rangée en paysage', () => {
    expect(orientation(project(4, 10000, 6000), t('print.board'))).toBe('portrait');
    expect(orientation(project(1, 10000, 6000), t('print.board'))).toBe('paysage');
  });

  it('plan plus haut que large en portrait, plus large que haut en paysage', () => {
    expect(orientation(project(2, 6000, 12000), t('print.plan'))).toBe('portrait');
    expect(orientation(project(2, 12000, 6000), t('print.plan'))).toBe('paysage');
  });

  // La synthèse est ici sur la page des constats (test/printChecksPages.test.tsx)
  it('pages de texte en portrait (circuits, légende, mesures, métré, synthèse et constats) ; étiquettes 1:1 en paysage', () => {
    const p = project(2, 12000, 6000);
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: checkProject(p), draft: 'none' as const, lang: 'fr' as const };
    const all: PrintSections = { unifilar: true, plan: true, board: true, circuits: true, legend: true, labels: true, checks: true, measures: true, bom: true, qrLabel: true };
    const pages = buildPages(ctx, 'A4', all);
    const orient = (kind: string) => pages.filter((pg) => pg.kind.startsWith(kind)).map((pg) => !!pg.portrait);
    for (const k of ['print.circuits', 'print.legend', 'print.measures', 'print.bom', 'print.checks', 'print.qrLabel']) {
      expect(orient(t(k)).length, k).toBeGreaterThan(0);
      expect(orient(t(k)).every(Boolean), k).toBe(true);
    }
    expect(orient(t('print.labels') + ' —')).toEqual([false]);
    expect(orient(t('print.unifilar')).some(Boolean)).toBe(false);
  });

  it('liste des circuits en portrait : plus de lignes par page qu’en paysage', () => {
    const p = project(2, 12000, 6000);
    const board30 = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
    for (let i = 0; i < 30; i++) board30.children.push({ ...createNode('protection', { device: 'mcb', ratedCurrent: 16, circuitName: 'C' + i }), children: [{ ...createNode('cable'), children: [createNode('socket')] }] });
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
    const pages = buildPages(ctx, 'A4', { ...SECTIONS, unifilar: false, plan: false, board: false, circuits: true });
    // 30 circuits : deux pages en paysage (20 par page), une seule en portrait
    const list = pages.filter((pg) => pg.kind === t('print.circuits'));
    expect(list).toHaveLength(1);
    expect((renderToStaticMarkup(<>{list[0].body}</>).match(/<tr>/g) ?? []).length - 1).toBe(30);
  });

  it('liste des circuits : noms longs sur deux lignes, moins de circuits par page, aucun perdu', () => {
    const p = project(2, 12000, 6000);
    const board30 = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
    const name = 'Prises de la cuisine, plan de travail côté fenêtre et îlot central';
    for (let i = 0; i < 40; i++) board30.children.push({ ...createNode('protection', { device: 'mcb', ratedCurrent: 16, circuitName: name + ' ' + i }), children: [{ ...createNode('cable'), children: [createNode('socket')] }] });
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
    const pages = buildPages(ctx, 'A4', { ...SECTIONS, unifilar: false, plan: false, board: false, circuits: true }).filter((pg) => pg.kind === t('print.circuits'));
    const html = pages.map((pg) => renderToStaticMarkup(<>{pg.body}</>));
    const counts = html.map((h) => (h.match(/<tr>/g) ?? []).length - 1);
    // Deux lignes de texte par circuit : moins de circuits par page qu'avec des noms courts (39), tous imprimés
    expect(Math.max(...counts)).toBeLessThan(39);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(40);
    for (let i = 0; i < 40; i++) expect(html.filter((h) => h.includes(name + ' ' + i + '<')).length).toBe(1);
  });

  it('répartition par hauteur : une page tant que ça tient, jamais de page vide', () => {
    expect(paginate([], 100)).toEqual([0]);
    expect(paginate([1, 1, 1], 100)).toEqual([0]);
    // 100 mm = 27,7 lignes de texte ; lignes de 4 lignes + marge : 6 par page
    expect(paginate(Array(13).fill(4), 100)).toEqual([0, 6, 12]);
    // Une ligne plus haute que la page reste seule sur sa page
    expect(paginate([1, 50, 1], 100)).toEqual([0, 1, 2]);
  });

  it('l’unifilaire reste en paysage', () => {
    expect(orientation(project(4, 6000, 12000), t('print.unifilar'))).toBe('paysage');
  });
});
