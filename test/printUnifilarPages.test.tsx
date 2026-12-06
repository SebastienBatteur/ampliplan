/**
 * Dossier imprimé : découpage du schéma unifilaire en pages (retour d'usage du 5/12/2026 — schéma coupé en haut,
 * dernière page avec un circuit isolé et coupé à gauche).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { layoutUnifilar, type Prim } from '../src/unifilar/layout';
import { buildPages, PAPER, PrintDocument, type PrintSections } from '../src/print/PrintDocument';
import { primBox, unifilarPages, UNIFILAR_MIN_SCALE } from '../src/print/unifilarPages';
import { computeNumbering, createNode, emptyProject } from '../src/model/tree';
import { translate } from '../src/i18n';
import type { ElNode, Project } from '../src/model/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const SECTIONS: PrintSections = { unifilar: true, plan: false, board: false, circuits: false, legend: false, labels: false, checks: false, measures: false, bom: false };

/** Projet avec `n` circuits de trois prises sous le 30 mA. */
function project(n: number): { p: Project; circuits: ElNode[] } {
  const p = emptyProject();
  const board30 = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
  const circuits: ElNode[] = [];
  for (let i = 0; i < n; i++) {
    const cable = { ...createNode('cable', { cableType: 'VOB', section: 2.5, conductors: 3 }), children: [createNode('socket'), createNode('socket'), createNode('socket')] };
    const prot = { ...createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '2P', circuitName: 'Circuit ' + i }), children: [cable] };
    board30.children.push(prot);
    circuits.push(prot);
  }
  return { p, circuits };
}

function ctxOf(p: Project) {
  const numbering = computeNumbering(p.roots);
  const labelFn = makeLabelFn(p, numbering, 'fr', t);
  return { project: p, t, labelFn, numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
}

const ids = (prims: Prim[]) => prims.flatMap((q) => (q.t === 'sym' ? [q.node.id] : []));
/** Identifiants du circuit (protection et tout ce qu'elle alimente). */
const subtree = (n: ElNode): string[] => [n.id, ...n.children.flatMap(subtree)];

describe('Dossier imprimé : unifilaire sur plusieurs pages', () => {
  // Zone de dessin d'une page A4 paysage (cf. buildPages)
  const aw = PAPER.A4.w - 16;
  const ah = PAPER.A4.h - 16 - 34 - 4;

  it('petit schéma : une page, tout le dessin dans le cadre avec une marge', () => {
    const { p } = project(2);
    const ctx = ctxOf(p);
    const lay = layoutUnifilar(p.roots, ctx.labelFn);
    const { pages } = unifilarPages(lay.prims, aw, ah);
    expect(pages).toHaveLength(1);
    const vb = pages[0].vb;
    for (const q of lay.prims) {
      const b = primBox(q);
      expect(b.x0).toBeGreaterThan(vb.x);
      expect(b.y0).toBeGreaterThan(vb.y);
      expect(b.x1).toBeLessThan(vb.x + vb.w);
      expect(b.y1).toBeLessThan(vb.y + vb.h);
    }
  });

  for (const n of [14, 15, 22, 40]) {
    it(`${n} circuits : coupé entre les circuits, pages équilibrées, chacune dans le cadre`, () => {
      const { p, circuits } = project(n);
      const ctx = ctxOf(p);
      const lay = layoutUnifilar(p.roots, ctx.labelFn);
      const { scale, pages } = unifilarPages(lay.prims, aw, ah);
      expect(pages.length).toBeGreaterThan(1);
      expect(scale).toBeGreaterThanOrEqual(UNIFILAR_MIN_SCALE - 1e-9);

      // Chaque symbole sur une seule page ; chaque circuit entier sur la même page
      const pageOf = new Map<string, number>();
      pages.forEach((pg, i) => ids(pg.prims).forEach((id) => {
        expect(pageOf.has(id)).toBe(false);
        pageOf.set(id, i);
      }));
      expect([...pageOf.keys()].sort()).toEqual(ids(lay.prims).sort());
      for (const c of circuits) expect(new Set(subtree(c).filter((id) => pageOf.has(id)).map((id) => pageOf.get(id))).size).toBe(1);

      // Tout le contenu de la page dans sa zone visible (en haut aussi), avec une marge
      for (const pg of pages)
        for (const q of pg.prims) {
          const b = primBox(q);
          if (q.t === 'bus' || (q.t === 'line' && q.join)) continue; // barres : prolongées jusqu'au bord, la suite est sur la page voisine
          expect(b.x0).toBeGreaterThan(pg.vb.x);
          expect(b.x1).toBeLessThan(pg.vb.x + pg.vb.w);
          expect(b.y0).toBeGreaterThan(pg.vb.y);
          expect(b.y1).toBeLessThan(pg.vb.y + pg.vb.h);
        }

      // Une barre commence sur sa page ou au bord (suite de la page voisine), jamais dans le vide
      for (const pg of pages)
        for (const q of pg.prims)
          if (q.t === 'bus' || (q.t === 'line' && q.join)) {
            const x0 = Math.min(q.x1, q.x2);
            const x1 = Math.max(q.x1, q.x2);
            expect(x0 >= pg.from || x0 === pg.vb.x).toBe(true);
            expect(x1 <= pg.to || x1 === pg.vb.x + pg.vb.w).toBe(true);
          }

      // Pas de page presque vide : les circuits sont répartis
      const perPage = pages.map((pg) => circuits.filter((c) => pageOf.get(c.id) === pages.indexOf(pg)).length);
      expect(Math.min(...perPage)).toBeGreaterThanOrEqual(Math.floor(n / pages.length) - 2);
      const widths = pages.map((pg) => pg.to - pg.from);
      expect(Math.min(...widths) / Math.max(...widths)).toBeGreaterThan(0.6);
    });
  }

  it('bloc plus large qu’une page (longue branche) : rien ne disparaît, ce qui chevauche une coupure est sur les deux pages', () => {
    const { p, circuits } = project(1);
    const cable = circuits[0].children[0];
    // Chaîne de 60 points : une seule ligne horizontale, impossible à couper entre deux départs
    let tail = cable.children[0];
    for (let i = 0; i < 60; i++) {
      const next = createNode('socket');
      tail.children = [next];
      tail = next;
    }
    const ctx = ctxOf(p);
    const lay = layoutUnifilar(p.roots, ctx.labelFn);
    const { pages } = unifilarPages(lay.prims, aw, ah);
    expect(pages.length).toBeGreaterThan(1);
    for (const q of lay.prims) {
      if (q.t === 'bus' || (q.t === 'line' && q.join)) continue;
      const on = pages.filter((pg) => pg.prims.includes(q));
      expect(on.length).toBeGreaterThan(0);
      const b = primBox(q);
      for (const pg of pages) if (b.x0 < pg.to && b.x1 > pg.from) expect(pg.prims).toContain(q);
    }
  });

  it('chaque page de l’unifilaire a son cartouche et son numéro', () => {
    const { p } = project(22);
    const ctx = ctxOf(p);
    const kinds = buildPages(ctx, 'A4', SECTIONS).map((pg) => pg.kind);
    expect(kinds.length).toBeGreaterThan(1);
    kinds.forEach((k, i) => expect(k).toBe(`${t('print.unifilar')} (${i + 1}/${kinds.length})`));
    const html = renderToStaticMarkup(<PrintDocument ctx={ctx} format="A4" sections={SECTIONS} />);
    const sections = html.replace(/<!-- -->/g, '').split('<section').slice(1);
    expect(sections).toHaveLength(kinds.length);
    sections.forEach((s, i) => {
      expect(s).toContain('class="cartouche"');
      expect(s).toContain(`${t('print.page')} ${i + 1}/${kinds.length}`);
      expect(s).toContain('<svg class="canvas unifilar"');
    });
  });
});
