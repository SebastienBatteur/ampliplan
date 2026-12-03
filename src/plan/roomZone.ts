/**
 * Pièce d'un plan (fonctions pures, testées) : zone fermée par des murs autour d'un point cliqué, et petite géométrie
 * des polygones (surface, centre, point intérieur, bord le plus proche).
 *
 * Détection : les murs et les baies (portes, fenêtres : elles ferment la pièce) sont reportés sur une grille ; on
 * remplit la grille depuis le point cliqué. Les murs sont un peu épaissis pour fermer les petits jours d'un dessin
 * (jonctions imparfaites) ; la zone remplie est ensuite élargie jusqu'à la face intérieure réelle des murs. Si le
 * remplissage atteint le bord du dessin, la zone n'est pas fermée : rien n'est trouvé (on trace alors la pièce point
 * par point).
 */
import type { PlanPage, Pt } from '../model/types';

/** Jour toléré entre deux murs (mm) : en dessous, la pièce est considérée comme fermée. */
export const GAP_TOLERANCE = 120;
/** Surface minimale d'une pièce trouvée (mm²) : en dessous, le clic est tombé dans un mur ou un recoin. */
const MIN_AREA = 0.5e6;
/** Nombre maximal de cases de la grille (taille de la case adaptée au dessin). */
const MAX_CELLS = 1_500_000;

interface Seg {
  a: Pt;
  b: Pt;
  half: number;
}

const segDist = (p: Pt, s: Seg) => {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - s.a.x - t * dx, p.y - s.a.y - t * dy);
};

/**
 * Côtés du contour qui longent un vrai mur de la page (et non une limite tracée entre deux espaces ouverts) : au moins
 * 60 % des points du côté à moins d'une demi-épaisseur de mur (+ 150 mm) d'un mur. Page sans mur : tous les côtés.
 */
/** Point du contour adossé à un vrai mur (à moins d'une demi-épaisseur + 150 mm de son axe). */
export function wallBacked(q: Pt, walls: { a: Pt; b: Pt; thickness: number }[]): boolean {
  return walls.some((w) => segDist(q, { a: w.a, b: w.b, half: 0 }) <= w.thickness / 2 + 150);
}

export function walledEdges(poly: Pt[], walls: { a: Pt; b: Pt; thickness: number }[]): boolean[] {
  if (!walls.length) return poly.map(() => true);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    let near = 0;
    const N = 9;
    for (let k = 0; k < N; k++) {
      const f = (k + 0.5) / N;
      const q = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      if (wallBacked(q, walls)) near++;
    }
    return near >= 0.6 * N;
  });
}

/** Contour intérieur de la zone fermée par des murs qui contient `p` (sens horaire à l'écran), ou null. */
export function detectRoom(page: PlanPage, p: Pt): Pt[] | null {
  const segs: Seg[] = [
    ...page.walls.map((w) => ({ a: w.a, b: w.b, half: w.thickness / 2 })),
    ...page.openings.filter((o) => o.kind !== 'stairs').map((o) => ({ a: o.a, b: o.b, half: (o.width ?? 150) / 2 })),
    // Pièces déjà définies : leur contour sépare aussi (espace ouvert partagé en salon et salle à manger)
    ...(page.rooms ?? []).filter((r) => r.polygon.length >= 3 && !pointInPolygon(p, r.polygon)).flatMap((r) => r.polygon.map((a, i) => ({ a, b: r.polygon[(i + 1) % r.polygon.length], half: 1 }))),
  ].filter((s) => s.half > 0);
  if (!page.walls.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of segs)
    for (const q of [s.a, s.b]) {
      x0 = Math.min(x0, q.x - s.half);
      y0 = Math.min(y0, q.y - s.half);
      x1 = Math.max(x1, q.x + s.half);
      y1 = Math.max(y1, q.y + s.half);
    }
  if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1) return null;
  let cell = 50;
  while (((x1 - x0) / cell + 4) * ((y1 - y0) / cell + 4) > MAX_CELLS) cell *= 1.5;
  const tol = GAP_TOLERANCE / 2 + cell * 0.5;
  // Grille avec une marge de 2 cases : le bord est toujours libre (zone ouverte = bord atteint)
  const ox = x0 - 2 * cell;
  const oy = y0 - 2 * cell;
  const nx = Math.ceil((x1 - x0) / cell) + 4;
  const ny = Math.ceil((y1 - y0) / cell) + 4;
  const solid = new Uint8Array(nx * ny); // 1 : dans un mur ; 2 : dans la marge de tolérance
  for (const s of segs) {
    const r = s.half + tol;
    const i0 = Math.max(0, Math.floor((Math.min(s.a.x, s.b.x) - r - ox) / cell));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(s.a.x, s.b.x) + r - ox) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(s.a.y, s.b.y) - r - oy) / cell));
    const j1 = Math.min(ny - 1, Math.ceil((Math.max(s.a.y, s.b.y) + r - oy) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        if (solid[k] === 1) continue;
        const d = segDist({ x: ox + (i + 0.5) * cell, y: oy + (j + 0.5) * cell }, s);
        if (d < s.half) solid[k] = 1;
        else if (d < r) solid[k] = 2;
      }
  }
  const si = Math.floor((p.x - ox) / cell);
  const sj = Math.floor((p.y - oy) / cell);
  const start = sj * nx + si;
  if (solid[start]) return null;
  // Remplissage (4 voisins) dans les cases libres ; le bord atteint : zone ouverte
  const filled = new Uint8Array(nx * ny);
  const queue = new Int32Array(nx * ny);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  filled[start] = 1;
  while (head < tail) {
    const k = queue[head++];
    const i = k % nx;
    const j = (k - i) / nx;
    if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) return null;
    for (const n of [k - 1, k + 1, k - nx, k + nx])
      if (!filled[n] && !solid[n]) {
        filled[n] = 1;
        queue[tail++] = n;
      }
  }
  // Élargir jusqu'à la face des murs (cases de la marge de tolérance), sans entrer dans les murs
  const grow = Math.ceil(tol / cell) + 1;
  let front = Array.from(queue.subarray(0, tail));
  for (let g = 0; g < grow && front.length; g++) {
    const next: number[] = [];
    for (const k of front) {
      const i = k % nx;
      // 8 voisins : les angles de la pièce sont atteints aussi vite que ses côtés
      const l = i > 0;
      const r = i < nx - 1;
      for (const n of [l ? k - 1 : -1, r ? k + 1 : -1, k - nx, k + nx, l ? k - nx - 1 : -1, r ? k - nx + 1 : -1, l ? k + nx - 1 : -1, r ? k + nx + 1 : -1])
        if (n >= 0 && n < nx * ny && !filled[n] && solid[n] === 2) {
          filled[n] = 1;
          next.push(n);
        }
    }
    front = next;
  }
  const ring = outline(filled, nx, ny);
  if (!ring) return null;
  const poly = square(simplify(ring, 1.2)).map((q) => ({ x: Math.round(ox + q.x * cell), y: Math.round(oy + q.y * cell) }));
  return poly.length >= 3 && polygonArea(poly) >= MIN_AREA ? poly : null;
}

/** Côtés presque horizontaux ou verticaux (moins de 3°, marches de la grille) rendus droits. */
function square(poly: Pt[]): Pt[] {
  const out = poly.map((p) => ({ ...p }));
  const k = Math.tan((3 * Math.PI) / 180);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const j = (i + 1) % poly.length;
    const b = poly[j];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    if (dy <= k * dx) out[i].y = out[j].y = (a.y + b.y) / 2;
    else if (dx <= k * dy) out[i].x = out[j].x = (a.x + b.x) / 2;
  }
  return out;
}

/** Contour extérieur des cases remplies (coordonnées de grille), sens horaire à l'écran. */
function outline(filled: Uint8Array, nx: number, ny: number): Pt[] | null {
  const at = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && filled[j * nx + i] === 1;
  const key = (i: number, j: number) => j * (nx + 1) + i;
  const next = new Map<number, number[]>();
  const add = (a: [number, number], b: [number, number]) => {
    const k = key(...a);
    const list = next.get(k);
    if (list) list.push(key(...b));
    else next.set(k, [key(...b)]);
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!at(i, j)) continue;
      if (!at(i, j - 1)) add([i, j], [i + 1, j]);
      if (!at(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
      if (!at(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
      if (!at(i - 1, j)) add([i, j + 1], [i, j]);
    }
  let best: Pt[] | null = null;
  let bestArea = 0;
  for (const startKey of next.keys()) {
    if (!next.get(startKey)?.length) continue;
    const loop: Pt[] = [];
    let k = startKey;
    for (let guard = 0; guard < 4 * nx * ny; guard++) {
      const outs = next.get(k);
      if (!outs?.length) break;
      loop.push({ x: k % (nx + 1), y: Math.floor(k / (nx + 1)) });
      k = outs.pop()!;
      if (k === startKey) break;
    }
    const a = polygonArea(loop);
    if (a > bestArea) {
      bestArea = a;
      best = loop;
    }
  }
  return best;
}

/** Simplification d'un contour fermé (points alignés retirés, puis Douglas-Peucker de tolérance `eps`). */
function simplify(ring: Pt[], eps: number): Pt[] {
  if (ring.length < 4) return ring;
  // Départ sur le point le plus éloigné du premier : les deux moitiés sont simplifiées séparément
  let far = 0;
  for (let i = 1; i < ring.length; i++) if (Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y) > Math.hypot(ring[far].x - ring[0].x, ring[far].y - ring[0].y)) far = i;
  const dp = (pts: Pt[]): Pt[] => {
    if (pts.length < 3) return pts;
    const s: Seg = { a: pts[0], b: pts[pts.length - 1], half: 0 };
    let idx = 0;
    let dmax = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = segDist(pts[i], s);
      if (d > dmax) {
        dmax = d;
        idx = i;
      }
    }
    if (dmax <= eps) return [pts[0], pts[pts.length - 1]];
    const l = dp(pts.slice(0, idx + 1));
    return [...l.slice(0, -1), ...dp(pts.slice(idx))];
  };
  const first = dp(ring.slice(0, far + 1));
  const second = dp([...ring.slice(far), ring[0]]);
  const out = [...first.slice(0, -1), ...second.slice(0, -1)];
  // Le point de départ du contour peut tomber au milieu d'un côté : on retire les points alignés qui restent
  for (let i = 0; i < out.length && out.length > 3; ) {
    const prev = out[(i + out.length - 1) % out.length];
    const nxt = out[(i + 1) % out.length];
    if (segDist(out[i], { a: prev, b: nxt, half: 0 }) <= eps) out.splice(i, 1);
    else i++;
  }
  return out;
}

// ————— Polygones —————

/** Surface signée (positive : sens horaire à l'écran, l'axe y vers le bas). */
export function polygonArea(poly: Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Polygone dans le sens horaire à l'écran (celui des fonctions de placement). */
export const clockwise = (poly: Pt[]): Pt[] => (polygonArea(poly) < 0 ? [...poly].reverse() : poly);

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Point du contour le plus proche de `p` : bord (index i : poly[i] → poly[i + 1]), point et distance. */
export function nearestEdge(p: Pt, poly: Pt[]): { index: number; q: Pt; d: number } {
  let best = { index: 0, q: poly[0], d: Infinity };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < best.d) best = { index: i, q, d };
  }
  return best;
}

/** Centre de gravité de la surface. */
export function centroid(poly: Pt[]): Pt {
  const a = polygonArea(poly);
  if (!a) return { x: poly.reduce((s, q) => s + q.x, 0) / poly.length, y: poly.reduce((s, q) => s + q.y, 0) / poly.length };
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

/**
 * Point sûrement dans la pièce : le centre de gravité s'il y est à bonne distance du contour, sinon le point d'une
 * grille le plus éloigné du contour (pièce en L ou en U, dont le centre de gravité peut tomber dehors).
 */
export function interiorPoint(poly: Pt[]): Pt {
  const c = centroid(poly);
  if (poly.length < 3) return c;
  const xs = poly.map((q) => q.x);
  const ys = poly.map((q) => q.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  const room = (q: Pt) => (pointInPolygon(q, poly) ? nearestEdge(q, poly).d : -1);
  const dc = room(c);
  const N = 24;
  let best = c;
  let bd = dc;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const q = { x: x0 + (w * (i + 0.5)) / N, y: y0 + (h * (j + 0.5)) / N };
      const d = room(q);
      if (d > bd) {
        best = q;
        bd = d;
      }
    }
  // Pièce trop étroite pour la grille (couloir de 10 cm) : milieu du plus large passage d'une ligne horizontale
  // tracée entre deux hauteurs de sommets, toujours dans la pièce
  if (bd <= 0) {
    const ysv = [...new Set(ys)].sort((a, b) => a - b);
    let wide = 0;
    for (let k = 0; k + 1 < ysv.length; k++) {
      const y = (ysv[k] + ysv[k + 1]) / 2;
      const xs2: number[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (a.y > y !== b.y > y) xs2.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
      }
      xs2.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs2.length; i += 2) {
        const q = { x: (xs2[i] + xs2[i + 1]) / 2, y };
        const d = Math.min(xs2[i + 1] - xs2[i], ysv[k + 1] - ysv[k]);
        if (d > wide && pointInPolygon(q, poly)) {
          best = q;
          wide = d;
        }
      }
    }
    return best;
  }
  // Le centre de gravité est gardé s'il est à au moins la moitié de la meilleure distance trouvée
  return dc > 0 && dc >= bd / 2 ? c : best;
}

/** Segments [a, b] et [c, d] qui se croisent franchement (pas un simple contact). */
function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  const eps = 1e-6 * (1 + Math.abs(d1) + Math.abs(d2) + Math.abs(d3) + Math.abs(d4));
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}

/**
 * Polygone convexe `inner` (emprise d'un meuble) entièrement dans `poly`, à `tol` près : ses sommets sont dedans,
 * aucun sommet de `poly` n'est franchement dans `inner` et aucun côté ne le traverse (pièce concave, encoche).
 */
export function polygonInside(inner: Pt[], poly: Pt[], tol = 1): boolean {
  const near = (q: Pt) => pointInPolygon(q, poly) || nearestEdge(q, poly).d <= tol;
  if (!inner.every(near)) return false;
  if (poly.some((v) => pointInPolygon(v, inner) && nearestEdge(v, inner).d > tol)) return false;
  for (let i = 0; i < inner.length; i++)
    for (let j = 0; j < poly.length; j++) if (crosses(inner[i], inner[(i + 1) % inner.length], poly[j], poly[(j + 1) % poly.length])) return false;
  return true;
}

/** Recouvrement de deux contours (surface commune / surface réunie, 0 à 1), estimé sur une grille de 60 × 60. */
export function overlapRatio(a: Pt[], b: Pt[]): number {
  if (a.length < 3 || b.length < 3) return 0;
  const pts = [...a, ...b];
  const x0 = Math.min(...pts.map((q) => q.x));
  const y0 = Math.min(...pts.map((q) => q.y));
  const w = Math.max(...pts.map((q) => q.x)) - x0;
  const h = Math.max(...pts.map((q) => q.y)) - y0;
  const N = 60;
  let both = 0;
  let either = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const q = { x: x0 + (w * (i + 0.5)) / N, y: y0 + (h * (j + 0.5)) / N };
      const ia = pointInPolygon(q, a);
      const ib = pointInPolygon(q, b);
      if (ia && ib) both++;
      if (ia || ib) either++;
    }
  return either ? both / either : 0;
}

export function perimeter(poly: Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += Math.hypot(poly[(i + 1) % poly.length].x - poly[i].x, poly[(i + 1) % poly.length].y - poly[i].y);
  return s;
}

/** Rectangle en polygone (sens horaire : haut, droite, bas, gauche). */
export const rectPolygon = (b: { x0: number; y0: number; x1: number; y1: number }): Pt[] => [
  { x: b.x0, y: b.y0 },
  { x: b.x1, y: b.y0 },
  { x: b.x1, y: b.y1 },
  { x: b.x0, y: b.y1 },
];
