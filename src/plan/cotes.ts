/**
 * Cotes d'un plan de bâtiment : position et épaisseur des murs d'après les valeurs écrites.
 *
 * Les cotes sont lues (par l'IA) avec une position approximative sur l'image ; seule leur valeur est exacte.
 * La position sert à savoir entre quels murs une cote est prise, la valeur à placer ces murs :
 *  - une chaîne de cotes intérieures d'une façade à l'autre donne l'épaisseur des murs
 *    (largeur hors tout = 2 × mur extérieur + somme des cotes + murs intérieurs traversés) ;
 *  - depuis la face intérieure d'une façade, les cotes successives placent chaque cloison ;
 *  - un trait relié à une cote est un mur ; un meuble n'est pas coté.
 * Valeurs par défaut si les cotes ne suffisent pas : 30 cm (extérieur), 10 cm (intérieur), à vérifier.
 */
import { outlineEdges, type OutlineEdge } from './trace';
import type { PlanPage, Pt } from '../model/types';

type Wall = PlanPage['walls'][number];

export const DEFAULT_EXT = 300;
export const DEFAULT_INT = 100;

/** Cote lue : texte tel qu'écrit, extrémités de la ligne de cote sur la page (mm, approximatives). */
export interface CoteRead {
  text: string;
  a: Pt;
  b: Pt;
}

/** Cote en mm : horizontale (mesure en x) ou verticale ; c = position de la ligne de cote, lo..hi = étendue mesurée. */
export interface Cote {
  mm: number;
  horiz: boolean;
  c: number;
  lo: number;
  hi: number;
}

/** « 357 », « 3,57 », « 3.57 m », « 1 000 » → nombre ; null si ce n'est pas une cote. */
export function parseCoteValue(s: string): number | null {
  const t = s.replace(/\s+/g, '').replace(/(mm|cm|m)$/i, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t);
  return v > 0 ? v : null;
}

/**
 * Cotes converties en mm. L'unité du plan (mm, cm ou m) est celle qui s'accorde le mieux avec les longueurs
 * mesurées sur l'image, pour l'ensemble des cotes ; une cote trop loin de sa longueur mesurée est écartée.
 */
export function cotesInMm(reads: CoteRead[]): Cote[] {
  const parsed = reads
    .map((r) => {
      const v = parseCoteValue(r.text);
      const horiz = Math.abs(r.b.x - r.a.x) >= Math.abs(r.b.y - r.a.y);
      const lo = Math.min(horiz ? r.a.x : r.a.y, horiz ? r.b.x : r.b.y);
      const hi = Math.max(horiz ? r.a.x : r.a.y, horiz ? r.b.x : r.b.y);
      return { v, horiz, c: horiz ? (r.a.y + r.b.y) / 2 : (r.a.x + r.b.x) / 2, lo, hi };
    })
    .filter((r): r is typeof r & { v: number } => r.v !== null && r.hi - r.lo > 100);
  if (!parsed.length) return [];
  const units = [1, 10, 1000];
  const score = (u: number) => parsed.filter((r) => Math.abs(Math.log((r.v * u) / (r.hi - r.lo))) < Math.log(1.6)).length;
  const unit = units.reduce((best, u) => (score(u) > score(best) ? u : best), 10);
  return parsed
    .filter((r) => Math.abs(Math.log((r.v * unit) / (r.hi - r.lo))) < Math.log(1.6))
    .map((r) => ({ mm: Math.round(r.v * unit), horiz: r.horiz, c: r.c, lo: r.lo, hi: r.hi }));
}

export function insidePolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Extrémité d'une cote : face intérieure d'une façade, ou mur candidat (index). */
type End = { kind: 'facade'; edge: OutlineEdge } | { kind: 'wall'; i: number };

export interface CoteFit {
  /** Murs candidats : ceux reliés à une cote sont à l'épaisseur des cloisons et, si une chaîne part d'une façade, à la position cotée. */
  walls: Wall[];
  /** Index des murs reliés à au moins une cote. */
  confirmed: Set<number>;
  tExt: number;
  tInt: number;
  /** Épaisseurs tirées des cotes, ou valeurs par défaut. */
  fromCotes: boolean;
  /** Cotes intérieures rattachées à des murs aux deux bouts. */
  used: number;
}

const isHoriz = (w: Wall) => w.a.y === w.b.y;
const axisOf = (w: Wall) => (isHoriz(w) ? w.a.y : w.a.x);
const spanOf = (w: Wall) => {
  const h = isHoriz(w);
  return [Math.min(h ? w.a.x : w.a.y, h ? w.b.x : w.b.y), Math.max(h ? w.a.x : w.a.y, h ? w.b.x : w.b.y)];
};

/**
 * Rattache les cotes intérieures aux façades et aux murs candidats, en tire les épaisseurs et place les cloisons.
 * `outline` : faces extérieures du bâtiment (contour d'équerre, mm) ; `walls` : murs intérieurs candidats (axes).
 */
export function fitCotes(outline: Pt[], walls: Wall[], cotes: Cote[]): CoteFit {
  const edges = outlineEdges(outline);
  const inner = cotes.filter((k) => insidePolygon(k.horiz ? { x: (k.lo + k.hi) / 2, y: k.c } : { x: k.c, y: (k.lo + k.hi) / 2 }, outline));

  // 1. Extrémités : face intérieure d'une façade (épaisseur provisoire) ou face d'un mur perpendiculaire qui passe là
  const match = (k: Cote, x: number, side: 1 | -1, tExt: number): End | null => {
    const tol = Math.max(250, 0.12 * k.mm);
    let best: { d: number; end: End } | null = null;
    for (const e of edges) {
      // Façade perpendiculaire à la cote, qui passe à hauteur de la ligne de cote, face intérieure du bon côté
      if (e.horiz === k.horiz || e.inward !== side || k.c < e.from - 300 || k.c > e.to + 300) continue;
      const d = Math.abs(x - (e.c + e.inward * tExt));
      if (d < tol && (!best || d < best.d)) best = { d, end: { kind: 'facade', edge: e } };
    }
    walls.forEach((w, i) => {
      if (isHoriz(w) === k.horiz) return;
      const [s0, s1] = spanOf(w);
      if (k.c < s0 - 300 || k.c > s1 + 300) return;
      const d = Math.abs(x - (axisOf(w) + (side * Math.min(300, w.thickness)) / 2));
      if (d < tol && (!best || d < best.d)) best = { d, end: { kind: 'wall', i } };
    });
    return best?.end ?? null;
  };
  const links = inner
    .map((k) => ({ k, lo: match(k, k.lo, 1, DEFAULT_EXT), hi: match(k, k.hi, -1, DEFAULT_EXT) }))
    .filter((l): l is { k: Cote; lo: End; hi: End } => !!l.lo && !!l.hi);

  // 2. Épaisseurs : chaînes de cotes d'une façade à l'autre, mur après mur
  const eqs: { k: number; r: number }[] = [];
  const walk = (from: { kind: 'wall'; i: number }, horiz: boolean, c: number, sum: number, n: number, start: OutlineEdge, seen: Set<number>) => {
    if (seen.has(from.i) || n > 12) return;
    seen.add(from.i);
    for (const l of links) {
      if (l.k.horiz !== horiz || Math.abs(l.k.c - c) > 600 || l.lo.kind !== 'wall' || l.lo.i !== from.i) continue;
      if (l.hi.kind === 'facade') eqs.push({ k: n, r: l.hi.edge.c - start.c - (sum + l.k.mm) });
      else walk(l.hi, horiz, c, sum + l.k.mm, n + 1, start, seen);
    }
  };
  for (const l of links) {
    if (l.lo.kind !== 'facade') continue;
    if (l.hi.kind === 'facade') eqs.push({ k: 0, r: l.hi.edge.c - l.lo.edge.c - l.k.mm });
    else walk(l.hi, l.k.horiz, l.k.c, l.k.mm, 1, l.lo.edge, new Set());
  }
  let tExt = DEFAULT_EXT;
  let tInt = DEFAULT_INT;
  let fromCotes = false;
  const ok = (e: number, i: number) => e >= 150 && e <= 600 && i >= 50 && i <= 300;
  if (eqs.length) {
    // Moindres carrés sur r = 2·ext + k·int ; une seule sorte d'équation : l'autre épaisseur reste par défaut
    const ks = new Set(eqs.map((q) => q.k));
    let e = tExt;
    let i = tInt;
    if (ks.size >= 2) {
      const n = eqs.length;
      const sk = eqs.reduce((s, q) => s + q.k, 0);
      const skk = eqs.reduce((s, q) => s + q.k * q.k, 0);
      const sr = eqs.reduce((s, q) => s + q.r, 0);
      const skr = eqs.reduce((s, q) => s + q.k * q.r, 0);
      const det = n * skk - sk * sk;
      i = (n * skr - sk * sr) / det;
      e = (sr - i * sk) / n / 2;
    } else {
      const k = [...ks][0];
      const r = eqs.reduce((s, q) => s + q.r, 0) / eqs.length;
      if (k === 0) e = r / 2;
      else i = (r - 2 * e) / k;
    }
    if (ok(e, i)) {
      tExt = Math.round(e / 10) * 10;
      tInt = Math.round(i / 10) * 10;
      fromCotes = true;
    }
  }

  // 3. Positions : depuis la face intérieure d'une façade, cote après cote (moyenne si plusieurs chaînes)
  const pos = new Map<number, number[]>();
  const place = (i: number, axis: number) => pos.set(i, [...(pos.get(i) ?? []), axis]);
  const placed = new Map<number, number>();
  const final = (i: number) => {
    const v = pos.get(i);
    return v ? v.reduce((s, x) => s + x, 0) / v.length : undefined;
  };
  for (let round = 0; round < 12; round++) {
    let changed = false;
    for (const l of links) {
      const faceLo = l.lo.kind === 'facade' ? l.lo.edge.c + l.lo.edge.inward * tExt : placed.has(l.lo.i) ? placed.get(l.lo.i)! + tInt / 2 : undefined;
      const faceHi = l.hi.kind === 'facade' ? l.hi.edge.c + l.hi.edge.inward * tExt : placed.has(l.hi.i) ? placed.get(l.hi.i)! - tInt / 2 : undefined;
      if (faceLo !== undefined && l.hi.kind === 'wall' && !placed.has(l.hi.i)) {
        place(l.hi.i, faceLo + l.k.mm + tInt / 2);
        changed = true;
      } else if (faceHi !== undefined && l.lo.kind === 'wall' && !placed.has(l.lo.i)) {
        place(l.lo.i, faceHi - l.k.mm - tInt / 2);
        changed = true;
      }
    }
    for (const i of pos.keys()) if (!placed.has(i)) placed.set(i, final(i)!);
    if (!changed) break;
  }

  const confirmed = new Set<number>();
  for (const l of links) for (const end of [l.lo, l.hi]) if (end.kind === 'wall') confirmed.add(end.i);
  const out = walls.map((w, i) => {
    if (!confirmed.has(i)) return w;
    const at = placed.get(i);
    // Position cotée retenue si elle reste près du trait vu sur l'image (sinon cote mal rattachée : on garde l'image)
    const c = at !== undefined && Math.abs(at - axisOf(w)) < 400 ? Math.round(at / 10) * 10 : axisOf(w);
    return isHoriz(w) ? { a: { x: w.a.x, y: c }, b: { x: w.b.x, y: c }, thickness: tInt } : { a: { x: c, y: w.a.y }, b: { x: c, y: w.b.y }, thickness: tInt };
  });
  return { walls: out, confirmed, tExt, tInt, fromCotes, used: links.length };
}

/** Distance d'un point à l'axe d'un mur. */
export function distToWall(p: Pt, w: Wall): number {
  const dx = w.b.x - w.a.x;
  const dy = w.b.y - w.a.y;
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - w.a.x) * dx + (p.y - w.a.y) * dy) / L2));
  return Math.hypot(p.x - (w.a.x + t * dx), p.y - (w.a.y + t * dy));
}

/**
 * Murs non cotés : gardés s'ils touchent (de proche en proche) une façade ou un mur coté ; un trait isolé
 * (rangée de chaises, table) est écarté.
 */
export function attachedOnly(walls: Wall[], confirmed: Set<number>, envelope: Wall[]): Wall[] {
  const keep = new Set(confirmed);
  for (let round = 0; round < 4; round++) {
    const anchors = [...envelope, ...walls.filter((_, i) => keep.has(i))];
    let changed = false;
    walls.forEach((w, i) => {
      if (keep.has(i)) return;
      const touches = [w.a, w.b].some((p) => anchors.some((o) => distToWall(p, o) <= 300 + o.thickness / 2 + w.thickness / 2));
      if (touches) {
        keep.add(i);
        changed = true;
      }
    });
    if (!changed) break;
  }
  return walls.filter((_, i) => keep.has(i));
}

/** Bouts de murs recalés sur l'axe d'un mur perpendiculaire tout proche (après déplacement d'une cloison cotée). */
export function joinEnds(walls: Wall[], others: Wall[] = [], near = 300): Wall[] {
  const all = [...walls, ...others];
  return walls.map((w) => {
    const h = isHoriz(w);
    const snap = (p: Pt): Pt => {
      let best: { d: number; c: number } | null = null;
      for (const o of all) {
        if (o === w || isHoriz(o) === h) continue;
        const [s0, s1] = spanOf(o);
        const along = h ? p.y : p.x;
        if (along < s0 - 1 || along > s1 + 1) continue;
        const d = Math.abs((h ? p.x : p.y) - axisOf(o));
        if (d > 0 && d < near && (!best || d < best.d)) best = { d, c: axisOf(o) };
      }
      return best ? (h ? { ...p, x: best.c } : { ...p, y: best.c }) : p;
    };
    return { ...w, a: snap(w.a), b: snap(w.b) };
  });
}
