/**
 * Dossier imprimé : tableau et plan en portrait quand le dessin y est imprimé plus grand (retour d'usage du
 * 5/12/2026) ; les autres pages restent en paysage.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { buildPages, PrintDocument, type PrintSections } from '../src/print/PrintDocument';
import { enclosures } from '../src/board/model';
import { computeNumbering, emptyProject } from '../src/model/tree';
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

  it('l’unifilaire reste en paysage', () => {
    expect(orientation(project(4, 6000, 12000), t('print.unifilar'))).toBe('paysage');
  });
});
