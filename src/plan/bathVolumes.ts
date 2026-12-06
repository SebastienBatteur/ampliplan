/**
 * Volumes d'un lieu contenant une baignoire ou une douche (RGIE 7.1.3.2), en vue de dessus, d'après les meubles du
 * plan :
 *  - baignoire : volumes 0 et 1 dans son contour (« plan vertical circonscrit au bord extérieur de la baignoire »),
 *    volume 2 jusqu'à 0,60 m autour ;
 *  - douche : volumes 0 et 1 jusqu'à 1,20 m du centre de l'arrivée d'eau fixe (point déplaçable du meuble ; absent :
 *    supposé au milieu du dos, à confirmer), et dans le receveur ; pas de volume 2 pour une douche.
 * Les volumes s'arrêtent aux murs : seuls comptent les meubles de la pièce tracée où se trouve le point. Les parois
 * fixes à l'intérieur d'une pièce (paroi de douche) et les hauteurs (2,25 m) ne sont pas dessinées : à vérifier sur
 * place.
 */
import type { Furniture, PlanPage, Pt, Room } from '../model/types';
import { pointInPolygon, polygonArea } from './roomZone';

/** Volume 2 d'une baignoire : 0,60 m au-delà du volume 1 (7.1.3.2, 3 a.3). */
export const BATH_V2_MM = 600;
/** Volume 1 d'une douche : 1,20 m du centre de chaque arrivée d'eau fixe (7.1.3.2, 2 b.3). */
export const SHOWER_V1_MM = 1200;
/** Hauteur de plafond supposée quand elle n'est pas indiquée (moyenne proposée par l'utilisateur, à confirmer). */
export const DEFAULT_CEILING_MM = 2400;

/** « 0-1 » : volume 0 ou 1 selon la hauteur ; « 2 » : volume 2. */
export type BathZone = '0-1' | '2';

export const isWetFixture = (f: Furniture) => f.kind === 'bathtub' || f.kind === 'shower';

/** Point du plan dans le repère du meuble (centre, sans rotation ; y négatif = dos). */
export function toLocal(f: Furniture, p: Pt): Pt {
  const a = (-f.angle * Math.PI) / 180;
  const dx = p.x - f.center.x;
  const dy = p.y - f.center.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

/** Point du repère du meuble sur le plan. */
export function toWorld(f: Furniture, q: Pt): Pt {
  const a = (f.angle * Math.PI) / 180;
  return { x: f.center.x + q.x * Math.cos(a) - q.y * Math.sin(a), y: f.center.y + q.x * Math.sin(a) + q.y * Math.cos(a) };
}

/** Arrivée d'eau d'une douche (repère du meuble) : celle indiquée, sinon le milieu du dos (supposé). */
export function inletOf(f: Furniture): { at: Pt; assumed: boolean } {
  const q = f.inlet;
  // Fichier abîmé ou d'une autre version : point illisible traité comme absent
  if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) return { at: q, assumed: false };
  return { at: { x: 0, y: -f.h / 2 }, assumed: true };
}

/** Plus petite pièce tracée qui contient le point. */
export function roomAt(page: PlanPage, p: Pt): Room | undefined {
  let best: Room | undefined;
  for (const r of page.rooms ?? [])
    if (r.polygon.length >= 3 && pointInPolygon(p, r.polygon) && (!best || polygonArea(r.polygon) < polygonArea(best.polygon))) best = r;
  return best;
}

/** Baignoires et douches posées dans la pièce. */
export function fixturesIn(page: PlanPage, room: Room): Furniture[] {
  return (page.furniture ?? []).filter((f) => isWetFixture(f) && roomAt(page, f.center)?.id === room.id);
}

type Seg = [Pt, Pt];
const d2 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
/** Les segments [a,b] et [c,d] se coupent franchement (un simple contact en bout ne compte pas). */
function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const e = 1e-6;
  const d1 = cross(c, d, a);
  const dd2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > e && dd2 < -e) || (d1 < -e && dd2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}
function segDist(p: Pt, a: Pt, b: Pt): number {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const k = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l)) : 0;
  return d2(p, { x: a.x + k * (b.x - a.x), y: a.y + k * (b.y - a.y) });
}

/**
 * Parois fixes dans la pièce : les murs du plan dont une extrémité ou le milieu est à l'intérieur (paroi de douche,
 * porte de douche jointive dessinées comme murs fins ; les murs de la pièce elle-même sont son contour). Le volume les
 * contourne par leurs extrémités libres (7.1.3.1, 2 a : « mise hors de portée autour de ces parois ») ; une extrémité
 * accrochée à un autre mur ou au contour ne laisse pas passer.
 */
function partitions(page: PlanPage, room: Room): { segs: Seg[]; corners: Pt[] } {
  const inside = (q: Pt) => pointInPolygon(q, room.polygon);
  const walls = page.walls.filter((w) => inside(w.a) || inside(w.b) || inside({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }));
  const segs: Seg[] = walls.map((w) => [w.a, w.b]);
  const edges: Seg[] = room.polygon.map((q, k) => [q, room.polygon[(k + 1) % room.polygon.length]]);
  const corners: Pt[] = [];
  walls.forEach((w, k) =>
    [w.a, w.b].forEach((q) => {
      const fixed = edges.some(([a, b]) => segDist(q, a, b) < w.thickness / 2 + 60) || walls.some((o, m) => m !== k && segDist(q, o.a, o.b) < (w.thickness + o.thickness) / 2 + 20);
      if (!fixed && inside(q)) corners.push(q);
    }),
  );
  return { segs, corners };
}

const seen = (a: Pt, b: Pt, segs: Seg[]) => !segs.some(([c, d]) => crosses(a, b, c, d));

/**
 * Distance de `p` à la source (point le plus proche donné par `near`) en contournant les parois : en ligne droite si
 * rien ne la coupe, sinon par une extrémité libre de paroi (un détour).
 */
function reach(near: (q: Pt) => Pt, p: Pt, segs: Seg[], corners: Pt[]): number {
  const q = near(p);
  if (seen(q, p, segs)) return d2(q, p);
  let best = Infinity;
  for (const c of corners) {
    const qc = near(c);
    if (seen(qc, c, segs) && seen(c, p, segs)) best = Math.min(best, d2(qc, c) + d2(c, p));
  }
  return best;
}

/** Point du contour (ou de l'intérieur) du meuble le plus proche de `p`. */
function nearestOn(f: Furniture, p: Pt): Pt {
  const q = toLocal(f, p);
  return toWorld(f, { x: Math.max(-f.w / 2, Math.min(f.w / 2, q.x)), y: Math.max(-f.h / 2, Math.min(f.h / 2, q.y)) });
}

/** Volume d'un point par rapport à un meuble, ou rien s'il est en dehors. */
function zoneOf(f: Furniture, p: Pt, walls: { segs: Seg[]; corners: Pt[] }): BathZone | undefined {
  const q = toLocal(f, p);
  if (Math.abs(q.x) <= f.w / 2 && Math.abs(q.y) <= f.h / 2) return '0-1';
  if (f.kind === 'bathtub') return reach((x) => nearestOn(f, x), p, walls.segs, walls.corners) <= BATH_V2_MM ? '2' : undefined;
  const at = toWorld(f, inletOf(f).at);
  return reach(() => at, p, walls.segs, walls.corners) <= SHOWER_V1_MM ? '0-1' : undefined;
}

export interface PlacedZone {
  room: Room;
  /** Baignoire ou douche posée dans la pièce : volumes connus en vue de dessus. */
  hasFixtures: boolean;
  /** Volume où se trouve le point ; absent : hors des volumes (ou volumes inconnus si `hasFixtures` est faux). */
  zone?: BathZone;
  /** Repose sur une arrivée d'eau de douche supposée (non placée). */
  assumed: boolean;
  /** Hauteur de plafond de la pièce (mm) ; `ceilingAssumed` : valeur par défaut, non indiquée. */
  ceiling: number;
  ceilingAssumed: boolean;
}

function zoneIn(fixtures: Furniture[], walls: { segs: Seg[]; corners: Pt[] }, p: Pt): BathZone | undefined {
  let zone: BathZone | undefined;
  for (const f of fixtures) {
    const z = zoneOf(f, p, walls);
    if (z === '0-1') return z;
    if (z) zone = z;
  }
  return zone;
}

/** Pièce et volume d'un point du plan ; rien s'il n'est dans aucune pièce tracée. */
export function zoneAt(page: PlanPage, p: Pt): PlacedZone | undefined {
  const room = roomAt(page, p);
  if (!room) return undefined;
  const fixtures = fixturesIn(page, room);
  // Une arrivée d'eau supposée décide aussi bien d'un « dans » que d'un « hors » du volume
  const assumed = fixtures.some((f) => f.kind === 'shower' && inletOf(f).assumed);
  const zone = fixtures.length ? zoneIn(fixtures, partitions(page, room), p) : undefined;
  return { room, hasFixtures: fixtures.length > 0, zone, assumed, ceiling: room.ceilingHeight ?? DEFAULT_CEILING_MM, ceilingAssumed: room.ceilingHeight === undefined };
}

/**
 * Volumes d'une pièce pour l'affichage : cases de `step` mm (centre de la case) de chaque volume, regroupées par
 * ligne en tracés SVG.
 */
export function volumePaths(page: PlanPage, room: Room, step = 50): { v01: string; v2: string } {
  const fixtures = fixturesIn(page, room);
  const out = { v01: '', v2: '' };
  if (!fixtures.length) return out;
  const walls = partitions(page, room);
  const xs = room.polygon.map((q) => q.x);
  const ys = room.polygon.map((q) => q.y);
  const x0 = Math.floor(Math.min(...xs) / step) * step;
  const y0 = Math.floor(Math.min(...ys) / step) * step;
  const x1 = Math.max(...xs);
  const y1 = Math.max(...ys);
  for (let y = y0; y < y1; y += step) {
    let run: { z: BathZone; x: number } | undefined;
    const flush = (x: number) => {
      if (run) out[run.z === '0-1' ? 'v01' : 'v2'] += `M${run.x} ${y}H${x}V${y + step}H${run.x}Z`;
      run = undefined;
    };
    for (let x = x0; x < x1; x += step) {
      const c = { x: x + step / 2, y: y + step / 2 };
      const z = pointInPolygon(c, room.polygon) ? zoneIn(fixtures, walls, c) : undefined;
      if (run && run.z !== z) flush(x);
      if (z && !run) run = { z, x };
    }
    flush(x1 + step);
  }
  return out;
}

/** Pièce et volume de l'élément `id` d'après la position de son symbole (première page où il est posé). */
export function placedZone(pages: PlanPage[], id: string): PlacedZone | undefined {
  for (const page of pages) {
    const at = page.symbols.find((s) => s.nodeId === id)?.pos;
    if (at) return zoneAt(page, at);
  }
  return undefined;
}
