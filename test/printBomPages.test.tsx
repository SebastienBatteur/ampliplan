/**
 * Dossier imprimé : liste du matériel répartie selon la hauteur de ses lignes (retour d'usage du 6/12/2026 : quelques
 * lignes seules sur une dernière page alors qu'elles tenaient sur la précédente).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { buildPages, type PrintSections } from '../src/print/PrintDocument';
import { billOfMaterials } from '../src/bom/bom';
import { computeNumbering, createNode, emptyProject } from '../src/model/tree';
import { getRulePack } from '../src/rules';
import { translate } from '../src/i18n';
import type { Project } from '../src/model/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const SECTIONS: PrintSections = { unifilar: false, plan: false, board: false, circuits: false, legend: false, labels: false, checks: false, measures: false, bom: true };

/** Tableau principal avec `n` disjoncteurs de calibres tous différents, chacun avec son câble et une prise. */
function project(n: number): Project {
  const p = emptyProject();
  const board = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
  const sections = [1.5, 2.5, 4, 6, 10];
  for (let i = 0; i < n; i++)
    board.children.push({
      ...createNode('protection', { device: 'mcb', ratedCurrent: i + 1, curve: 'C', poles: '2P' }),
      children: [{ ...createNode('cable', { cableType: 'VOB', section: sections[i % 5], conductors: 3, length: 10 }), children: [createNode('socket')] }],
    });
  return p;
}

function bomPages(p: Project) {
  const numbering = computeNumbering(p.roots);
  const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
  const lines = billOfMaterials(p, numbering, 'fr', t, getRulePack(p.meta.ruleset).equivalents);
  const html = buildPages(ctx, 'A4', SECTIONS)
    .filter((pg) => pg.kind === t('print.bom'))
    .map((pg) => renderToStaticMarkup(<>{pg.body}</>));
  return { lines, html };
}

/** Lignes d'articles d'une page (en-tête et titres de catégorie exclus). */
const rows = (h: string) => (h.match(/<tr>/g) ?? []).length - 1;

describe('Dossier imprimé : pages de la liste du matériel', () => {
  it('une vingtaine d’articles tiennent sur une seule page portrait', () => {
    const { lines, html } = bomPages(project(12));
    // Plus que l'ancien nombre fixe de 16 lignes par page
    expect(lines.length).toBeGreaterThan(16);
    expect(html).toHaveLength(1);
    expect(rows(html[0])).toBe(lines.length);
  });

  it('liste longue : plusieurs pages, aucun article perdu, titre de catégorie repris, note sur la première page', () => {
    const { lines, html } = bomPages(project(70));
    expect(html.length).toBeGreaterThan(1);
    expect(html.map(rows).reduce((a, b) => a + b, 0)).toBe(lines.length);
    for (const h of html) expect(h).toMatch(/<tbody><tr class="bom-cat">/);
    expect(html.filter((h) => h.includes(t('bom.help', { country: 'BE' }).slice(0, 40))).length).toBe(1);
    // Largeurs de colonnes tenues à l'impression (styles.css : table-layout fixe, longueur de câble à la ligne)
    expect(html[0]).toContain('<table class="print-table bom-print"><colgroup>');
  });
});
