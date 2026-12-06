/**
 * Découpage du schéma unifilaire en pages imprimées.
 *
 * Le schéma est coupé entre deux départs (ou deux colonnes), jamais au milieu d'un circuit : seules les barres qui
 * relient des départs côte à côte peuvent traverser la coupure. Les départs sont répartis entre les pages pour que
 * toutes aient une largeur voisine (pas de dernière page avec un circuit isolé), à la même échelle, avec une marge
 * autour du dessin.
 */
import type { Prim } from '../unifilar/layout';
import { symbolSize } from '../unifilar/symbols';
import { textWidth } from '../unifilar/layout';

/** Marge autour du dessin, en unités du schéma. */
export const UNIFILAR_MARGIN = 12;
/** Échelle minimale (mm par unité) : un texte de 10 unités reste lisible (2 mm). */
export const UNIFILAR_MIN_SCALE = 0.2;

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface UnifilarPage {
  /** Zone visible (unités du schéma). */
  vb: { x: number; y: number; w: number; h: number };
  /** Primitives de la page : celles du morceau de schéma, barres raccourcies au bord de la page. */
  prims: Prim[];
  /** Morceau du schéma placé sur la page (entre deux coupures). */
  from: number;
  to: number;
}

/** Une barre reliant des départs côte à côte peut être coupée ; tout le reste se garde d'un seul tenant. */
function crossable(p: Prim): boolean {
  return p.t === 'bus' || (p.t === 'line' && p.join === true);
}

/** Encombrement d'une primitive (approché pour les textes et les symboles). */
export function primBox(p: Prim): Box {
  switch (p.t) {
    case 'line':
      return { x0: Math.min(p.x1, p.x2) - 1, x1: Math.max(p.x1, p.x2) + 1, y0: Math.min(p.y1, p.y2) - 1, y1: Math.max(p.y1, p.y2) + 1 };
    case 'bus':
      return { x0: Math.min(p.x1, p.x2), x1: Math.max(p.x1, p.x2), y0: p.y - 2, y1: p.y + 2 };
    case 'text': {
      const size = p.size ?? 10;
      const w = textWidth(p.text, size);
      const x0 = p.anchor === 'middle' ? p.x - w / 2 : p.anchor === 'end' ? p.x - w : p.x;
      return { x0, x1: x0 + w, y0: p.y - size, y1: p.y + size * 0.3 };
    }
    case 'sym': {
      const { w, h } = symbolSize(p.node, p.orient);
      // Symbole vertical centré sur x ; horizontal à partir de x, centré sur y (marge pour les cadres et repères)
      return p.orient === 'v' ? { x0: p.x - w / 2 - 2, x1: p.x + w / 2 + 2, y0: p.y - 2, y1: p.y + h + 2 } : { x0: p.x - 2, x1: p.x + w + 2, y0: p.y - h / 2 - 8, y1: p.y + h / 2 + 8 };
    }
  }
}

function union(boxes: Box[]): Box {
  if (!boxes.length) return { x0: 0, x1: 0, y0: 0, y1: 0 };
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

/** Abscisses où le schéma peut être coupé : milieu de chaque espace libre entre des blocs qui ne se coupent pas. */
export function cutCandidates(prims: Prim[]): number[] {
  const spans = prims
    .filter((p) => !crossable(p))
    .map(primBox)
    .map((b) => [b.x0, b.x1] as const)
    .sort((a, b) => a[0] - b[0]);
  const cuts: number[] = [];
  let end = -Infinity;
  for (const [a, b] of spans) {
    if (end > -Infinity && a > end) cuts.push((a + end) / 2);
    end = Math.max(end, b);
  }
  return cuts;
}

/** Partage [x0, x1] aux coupures données en au plus n morceaux, le plus large le plus étroit possible. */
function partition(x0: number, x1: number, cuts: number[], n: number): number[] {
  const pts = [x0, ...cuts.filter((c) => c > x0 && c < x1), x1];
  // Morceaux gloutons de largeur ≤ L : nombre de morceaux et bornes
  const greedy = (L: number) => {
    const bounds = [pts[0]];
    let start = pts[0];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i] - start <= L) continue;
      const prev = pts[i - 1];
      if (prev === start) return null; // un morceau insécable plus large que L
      bounds.push(prev);
      start = prev;
      i--;
    }
    bounds.push(pts[pts.length - 1]);
    return bounds;
  };
  let lo = 0;
  let hi = x1 - x0;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const b = greedy(mid);
    if (b && b.length - 1 <= n) hi = mid;
    else lo = mid;
  }
  return greedy(hi) ?? [x0, x1];
}

/**
 * Primitives du morceau [from, to] : symboles et textes selon leur centre (ceux à cheval sur une coupure sur les deux
 * pages), barres raccourcies à [lo, hi].
 */
function slice(prims: Prim[], from: number, to: number, last: boolean, lo: number, hi: number): Prim[] {
  const out: Prim[] = [];
  for (const p of prims) {
    const b = primBox(p);
    if (p.t === 'bus' || (p.t === 'line' && p.join === true)) {
      if (b.x1 < from || b.x0 > to) continue;
      // Une barre qui continue sur la page voisine va jusqu'au bord ; sinon elle s'arrête où elle s'arrête (pas de
      // morceau de la page voisine qui commencerait dans le vide)
      const x1 = Math.min(p.x1, p.x2) < from ? lo : Math.min(p.x1, p.x2);
      const x2 = Math.max(p.x1, p.x2) > to ? hi : Math.max(p.x1, p.x2);
      if (p.t === 'bus') out.push({ ...p, x1, x2 });
      else if (p.t === 'line') out.push({ ...p, x1, x2 });
      continue;
    }
    const c = (b.x0 + b.x1) / 2;
    // À cheval sur une coupure (forcée dans un bloc plus large qu'une page) : dessiné sur les deux pages
    const across = (b.x0 < from && b.x1 > from) || (b.x0 < to && b.x1 > to);
    if ((c >= from && (c < to || (last && c <= to))) || across) out.push(p);
  }
  return out;
}

/**
 * Pages de l'unifilaire pour une zone de dessin de aw × ah mm : une seule page si le schéma y tient à l'échelle
 * minimale ; sinon autant de pages que nécessaire, coupées entre les départs et de largeurs équilibrées.
 */
export function unifilarPages(prims: Prim[], aw: number, ah: number, minScale = UNIFILAR_MIN_SCALE): { scale: number; pages: UnifilarPage[] } {
  const M = UNIFILAR_MARGIN;
  const bb = union(prims.map(primBox));
  const W = bb.x1 - bb.x0;
  const H = bb.y1 - bb.y0;
  const one = Math.min(aw / (W + 2 * M), ah / (H + 2 * M));
  if (one >= minScale || !prims.length)
    return { scale: one, pages: [{ vb: { x: bb.x0 - M, y: bb.y0 - M, w: W + 2 * M, h: H + 2 * M }, prims, from: bb.x0, to: bb.x1 }] };

  // Échelle minimale (bornée par la hauteur) : largeur utile d'une page
  const sMin = Math.min(minScale, ah / (H + 2 * M));
  const cap = aw / sMin - 2 * M;
  // Un bloc insécable plus large qu'une page est coupé à intervalles réguliers
  const cuts = cutCandidates(prims);
  const pts = [bb.x0, ...cuts.filter((c) => c > bb.x0 && c < bb.x1), bb.x1];
  const all: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const k = Math.ceil((pts[i] - pts[i - 1]) / cap);
    for (let j = 1; j < k; j++) all.push(pts[i - 1] + ((pts[i] - pts[i - 1]) * j) / k);
    if (i < pts.length - 1) all.push(pts[i]);
  }
  // Nombre de pages à l'échelle minimale, puis répartition équilibrée sur ce nombre de pages
  let n = 1;
  while (partition(bb.x0, bb.x1, all, n).length - 1 > n || maxWidth(partition(bb.x0, bb.x1, all, n)) > cap + 1e-6) n++;
  const bounds = partition(bb.x0, bb.x1, all, n);
  const widest = maxWidth(bounds);
  const scale = Math.min(aw / (widest + 2 * M), ah / (H + 2 * M));
  const vw = aw / scale;
  const vh = ah / scale;
  const cy = (bb.y0 + bb.y1) / 2;
  const pages: UnifilarPage[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const from = bounds[i];
    const to = bounds[i + 1];
    const x = (from + to) / 2 - vw / 2;
    pages.push({ vb: { x, y: cy - vh / 2, w: vw, h: vh }, prims: slice(prims, from, to, i + 2 === bounds.length, x, x + vw), from, to });
  }
  return { scale, pages };
}

function maxWidth(bounds: number[]): number {
  let m = 0;
  for (let i = 1; i < bounds.length; i++) m = Math.max(m, bounds[i] - bounds[i - 1]);
  return m;
}
