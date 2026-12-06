/**
 * Dossier imprimé : page des constats remplie selon la hauteur estimée des lignes (retour d'usage du 6/12/2026 —
 * tableau coupé en bas de page, note à côté du tableau).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { buildPages, textLines, type PrintSections } from '../src/print/PrintDocument';
import { computeNumbering, emptyProject } from '../src/model/tree';
import { translate } from '../src/i18n';
import type { Finding } from '../src/rules/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const SECTIONS: PrintSections = { unifilar: false, plan: false, board: false, circuits: false, legend: false, labels: false, checks: true, measures: false, bom: false };

function allPages(findings: Finding[]) {
  const p = emptyProject();
  const numbering = computeNumbering(p.roots);
  const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings, draft: 'none' as const, lang: 'fr' as const };
  return buildPages(ctx, 'A4', SECTIONS).map((pg) => ({ kind: pg.kind, html: renderToStaticMarkup(<>{pg.body}</>) }));
}

function checkPages(findings: Finding[]) {
  const p = emptyProject();
  const numbering = computeNumbering(p.roots);
  const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings, draft: 'none' as const, lang: 'fr' as const };
  return buildPages(ctx, 'A4', SECTIONS)
    .filter((pg) => pg.kind === t('print.checks'))
    .map((pg) => renderToStaticMarkup(<>{pg.body}</>));
}

const finding = (i: number, ruleId: string): Finding => ({ ruleId, severity: 'warning', status: 'potential', params: { n: i, max: 8 } });
const rows = (html: string) => (html.match(/<tr>/g) ?? []).length;

describe('Dossier imprimé : pages des constats', () => {
  it('nombre de lignes d’un texte dans une colonne', () => {
    expect(textLines('court', 100)).toBe(1);
    expect(textLines('mot '.repeat(100), 50)).toBeGreaterThan(5);
    expect(textLines('mot '.repeat(100), 160)).toBeLessThan(textLines('mot '.repeat(100), 50));
  });

  it('constats longs : moins de constats par page, aucun perdu, note au-dessus du tableau', () => {
    // Texte réel d'un constat sur plusieurs lignes (circuit dédié)
    const long = Array.from({ length: 60 }, (_, i) => finding(i, 'R-DEDICATED-CIRCUIT'));
    expect(t('rule.R-DEDICATED-CIRCUIT').length).toBeGreaterThan(80);
    const pages = checkPages(long);
    // Plus de pages qu'à nombre fixe de constats (34 par page portrait)
    expect(pages.length).toBeGreaterThan(Math.ceil(60 / 34));
    // Chaque constat une fois (plus un titre de groupe par page au plus)
    const total = pages.reduce((n, h) => n + rows(h), 0);
    expect(total).toBeGreaterThanOrEqual(60);
    expect(total).toBeLessThanOrEqual(60 + pages.length);
    for (const h of pages) expect(h.indexOf('print-note')).toBeLessThan(h.indexOf('<table'));
  });

  it('peu de constats : synthèse et constats sur la même page, avertissement une seule fois', () => {
    const pages = allPages(Array.from({ length: 8 }, (_, i) => finding(i, 'R-DEDICATED-CIRCUIT')));
    expect(pages.map((pg) => pg.kind)).toEqual([t('print.checks')]);
    const html = pages[0].html;
    expect(html).toContain('class="print-summary"');
    expect(rows(html)).toBeGreaterThanOrEqual(8);
    expect(html.split('class="print-note"').length - 1).toBe(1);
    expect(html.indexOf('print-summary')).toBeLessThan(html.indexOf('checks-table'));
  });

  it('constats sur toute une page : la synthèse reste seule sur sa page', () => {
    const pages = allPages(Array.from({ length: 60 }, (_, i) => finding(i, 'R-DEDICATED-CIRCUIT')));
    expect(pages[0].kind).toBe(t('print.summary'));
    expect(pages[0].html).not.toContain('checks-table');
    expect(pages.slice(1).every((pg) => pg.kind === t('print.checks') && pg.html.includes('checks-table'))).toBe(true);
  });

  it('constats courts : une seule page', () => {
    const short = Array.from({ length: 20 }, (_, i) => finding(i, 'R-INCONNUE'));
    const pages = checkPages(short);
    expect(pages).toHaveLength(1);
    expect(rows(pages[0])).toBeGreaterThanOrEqual(20);
  });
});
