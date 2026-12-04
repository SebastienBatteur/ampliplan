/**
 * Reconnaissance d'un plan photographié, sans IA :
 *  1. redressement : 4 coins cliqués d'un rectangle connu (ex. façades) → image vue de face et à l'échelle ;
 *  2. détection des murs : zones foncées et épaisses, horizontales ou verticales.
 * Fonctions pures sur des tableaux de pixels (testées sans navigateur).
 */
import type { Pt } from '../model/types';
import { I18nError } from '../i18n/error';

export interface Gray {
  w: number;
  h: number;
  /** Niveaux de gris 0 (noir) … 255 (blanc), ligne par ligne. */
  d: Uint8Array;
}

export interface RGBA {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/** Matrice 3×3 en ligne : [a b c d e f g h 1]. */
export type Mat3 = number[];

/** Homographie qui envoie src[i] sur dst[i] (4 points). */
export function homography(src: Pt[], dst: Pt[]): Mat3 {
  // Système 8×8 (méthode DLT avec h33 = 1)
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(A, b);
  return [...h, 1];
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c];
    if (Math.abs(piv) < 1e-12) throw new I18nError('imp.trace.aligned', undefined, 'Points alignés : impossible de redresser.');
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / piv;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

export function applyH(H: Mat3, p: Pt): Pt {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w };
}

export function invert3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

/** Marges autour d'un rectangle (gauche, haut, droite, bas). */
export interface Margins {
  l: number;
  t: number;
  r: number;
  b: number;
}

/**
 * 4 coins cliqués dans n'importe quel ordre → haut-gauche, haut-droit, bas-droit, bas-gauche (sens des aiguilles d'une
 * montre à l'écran, en partant du coin le plus en haut à gauche).
 */
export function orderCorners(pts: Pt[]): Pt[] {
  const c = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  const round = [...pts].sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
  const first = round.reduce((best, p, i) => (p.x + p.y < round[best].x + round[best].y ? i : best), 0);
  return [...round.slice(first), ...round.slice(0, first)];
}

/** Intersection de deux droites (a1 b1) et (a2 b2) ; rien si elles sont parallèles. */
function intersect(a1: Pt, b1: Pt, a2: Pt, b2: Pt): Pt | null {
  const d1 = { x: b1.x - a1.x, y: b1.y - a1.y };
  const d2 = { x: b2.x - a2.x, y: b2.y - a2.y };
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-9 * Math.hypot(d1.x, d1.y) * Math.hypot(d2.x, d2.y)) return null;
  const s = ((a2.x - a1.x) * d2.y - (a2.y - a1.y) * d2.x) / den;
  return { x: a1.x + s * d1.x, y: a1.y + s * d1.y };
}

/**
 * Contour extérieur d'un bâtiment aux murs d'équerre (rectangle, L, T, U…), coins cliqués dans l'ordre du tour →
 * les 4 coins du rectangle hors tout, dans l'ordre haut-gauche, haut-droit, bas-droit, bas-gauche. Sur la photo, les
 * côtés du contour alternent entre deux familles de droites (les façades « en largeur » et « en profondeur ») ; les
 * deux façades extrêmes de chaque famille sont prolongées et se croisent aux coins hors tout, même là où le bâtiment
 * n'a pas de coin (une droite reste droite sur une photo). Rien si le contour n'a pas un nombre pair de coins (≥ 4).
 */
export function outlineQuad(pts: Pt[]): Pt[] | null {
  const n = pts.length;
  if (n < 4 || n % 2) return null;
  if (n === 4) return orderCorners(pts);
  const edges = pts.map((a, i) => ({ a, b: pts[(i + 1) % n] }));
  const unit = (e: { a: Pt; b: Pt }) => {
    const l = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) || 1;
    return { x: (e.b.x - e.a.x) / l, y: (e.b.y - e.a.y) / l };
  };
  const extremes = [0, 1].map((k) => {
    const es = edges.filter((_, i) => i % 2 === k);
    const d0 = unit(es[0]);
    let dx = 0;
    let dy = 0;
    for (const e of es) {
      const u = unit(e);
      const sgn = u.x * d0.x + u.y * d0.y < 0 ? -1 : 1;
      dx += sgn * u.x;
      dy += sgn * u.y;
    }
    // Position de chaque façade le long de la normale à la direction moyenne de sa famille
    const off = (e: { a: Pt; b: Pt }) => (-dy * (e.a.x + e.b.x)) / 2 + (dx * (e.a.y + e.b.y)) / 2;
    const sorted = [...es].sort((p, q) => off(p) - off(q));
    return [sorted[0], sorted[sorted.length - 1]];
  });
  const [a0, a1] = extremes[0];
  const [b0, b1] = extremes[1];
  const c = [intersect(a0.a, a0.b, b0.a, b0.b), intersect(a0.a, a0.b, b1.a, b1.b), intersect(a1.a, a1.b, b1.a, b1.b), intersect(a1.a, a1.b, b0.a, b0.b)];
  if (c.some((p) => !p)) return null;
  return orderCorners(c as Pt[]);
}

/**
 * Contour d'équerre : chaque côté devient horizontal ou vertical (le plus proche), à la position moyenne de ses deux
 * coins ; les coins sont les croisements des côtés voisins. Rien si deux côtés voisins ont le même sens (contour qui
 * n'est pas d'équerre, ou coin cliqué en trop).
 */
export function squareOutline(pts: Pt[]): Pt[] | null {
  const n = pts.length;
  if (n < 4 || n % 2) return null;
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    return { horiz, c: horiz ? (a.y + b.y) / 2 : (a.x + b.x) / 2 };
  });
  if (edges.some((e, i) => e.horiz === edges[(i + 1) % n].horiz)) return null;
  // Coin i : entre le côté i - 1 et le côté i
  return edges.map((e, i) => {
    const prev = edges[(i - 1 + n) % n];
    return e.horiz ? { x: prev.c, y: e.c } : { x: e.c, y: prev.c };
  });
}

/** Côtés d'un contour d'équerre, avec leur sens, leur position, leur étendue et le côté intérieur (+1 ou -1). */
export interface OutlineEdge {
  horiz: boolean;
  /** y d'un côté horizontal, x d'un côté vertical. */
  c: number;
  from: number;
  to: number;
  /** Sens de l'intérieur, perpendiculaire au côté (+1 : vers les y ou x croissants). */
  inward: 1 | -1;
}

export function outlineEdges(poly: Pt[]): OutlineEdge[] {
  const n = poly.length;
  // Aire signée : le sens du tour dit de quel côté est l'intérieur
  let area = 0;
  for (let i = 0; i < n; i++) area += poly[i].x * poly[(i + 1) % n].y - poly[(i + 1) % n].x * poly[i].y;
  const turn = area > 0 ? 1 : -1;
  return poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    // Normale (-dy, dx) × sens du tour : vers l'intérieur
    const d = horiz ? Math.sign(b.x - a.x) : Math.sign(b.y - a.y);
    const inward = (horiz ? d * turn : -d * turn) > 0 ? 1 : -1;
    return { horiz, c: horiz ? a.y : a.x, from: Math.min(horiz ? a.x : a.y, horiz ? b.x : b.y), to: Math.max(horiz ? a.x : a.y, horiz ? b.x : b.y), inward };
  });
}

/** Contour d'équerre décalé de `d` vers l'intérieur (négatif : vers l'extérieur). */
export function insetOutline(poly: Pt[], d: number): Pt[] {
  const es = outlineEdges(poly).map((e) => ({ ...e, c: e.c + e.inward * d }));
  const n = es.length;
  return es.map((e, i) => {
    const prev = es[(i - 1 + n) % n];
    return e.horiz ? { x: prev.c, y: e.c } : { x: e.c, y: prev.c };
  });
}

/** Masque limité à l'intérieur d'un polygone (pixels), ligne par ligne. */
export function clipToPolygon(mask: Uint8Array, w: number, h: number, poly: Pt[]): void {
  const n = poly.length;
  for (let y = 0; y < h; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > yc !== b.y > yc) xs.push(a.x + ((yc - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((p, q) => p - q);
    let k = 0;
    for (let x = 0; x < w; x++) {
      while (k < xs.length && xs[k] <= x + 0.5) k++;
      // Nombre impair de croisements à gauche : dedans
      if (k % 2 === 0) mask[y * w + x] = 0;
    }
  }
}

/** Proportions d'un rectangle vu de biais, faute de dimensions connues : moyenne des côtés opposés. */
export function quadSize(c: Pt[]): { w: number; h: number } {
  const d = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
  return { w: (d(c[0], c[1]) + d(c[3], c[2])) / 2, h: (d(c[0], c[3]) + d(c[1], c[2])) / 2 };
}

/**
 * Marges qui gardent toute l'image source autour du rectangle redressé (même unité que `rect`) : le plan n'est pas
 * rogné au rectangle choisi (un garage, une annexe en dehors restent visibles). Bornes : `far` × le rectangle de chaque
 * côté pour une photo ordinaire (sécurité seulement) ; `max` × le rectangle quand un coin de la photo passe au-delà
 * de l'horizon (photo très de biais), où la projection n'a plus de sens.
 */
export function rectifyMargins(corners: Pt[], srcW: number, srcH: number, rect: { w: number; h: number }, max = 1.5, far = 10): Margins {
  const fwd = homography(corners, [
    { x: 0, y: 0 },
    { x: rect.w, y: 0 },
    { x: rect.w, y: rect.h },
    { x: 0, y: rect.h },
  ]);
  const ps = [
    { x: 0, y: 0 },
    { x: srcW, y: 0 },
    { x: srcW, y: srcH },
    { x: 0, y: srcH },
  ];
  // Coin de la photo derrière l'horizon (dénominateur ≤ 0) : sa projection est inversée, on se limite à `max`
  const beyond = ps.some((p) => fwd[6] * p.x + fwd[7] * p.y + fwd[8] <= 0);
  const lim = beyond ? max : far;
  const qs = ps.map((p) => applyH(fwd, p));
  const clamp = (v: number, l: number) => (Number.isFinite(v) && !beyond ? Math.min(l, Math.max(0, v)) : l);
  return {
    l: clamp(-Math.min(...qs.map((p) => p.x)), lim * rect.w),
    t: clamp(-Math.min(...qs.map((p) => p.y)), lim * rect.h),
    r: clamp(Math.max(...qs.map((p) => p.x)) - rect.w, lim * rect.w),
    b: clamp(Math.max(...qs.map((p) => p.y)) - rect.h, lim * rect.h),
  };
}

/**
 * Redressement : `corners` = 4 coins dans l'image source (haut-gauche, haut-droit, bas-droit, bas-gauche),
 * `rectPx` = taille voulue du rectangle redressé en pixels. Renvoie l'image redressée (avec une marge
 * autour du rectangle, la même de chaque côté ou une par côté) et la position du coin haut-gauche du rectangle.
 */
export function rectify(src: RGBA, corners: Pt[], rectPx: { w: number; h: number }, marginPx: number | Margins): { img: RGBA; origin: Pt } {
  const mg = typeof marginPx === 'number' ? { l: marginPx, t: marginPx, r: marginPx, b: marginPx } : marginPx;
  const W = Math.round(rectPx.w + mg.l + mg.r);
  const H = Math.round(rectPx.h + mg.t + mg.b);
  const m = mg.l;
  const n = mg.t;
  const dst = [
    { x: m, y: n },
    { x: m + rectPx.w, y: n },
    { x: m + rectPx.w, y: n + rectPx.h },
    { x: m, y: n + rectPx.h },
  ];
  // Pour chaque pixel de sortie, on cherche le pixel source (homographie inverse) avec interpolation bilinéaire.
  const back = homography(dst, corners);
  const out = new Uint8ClampedArray(W * H * 4);
  const sd = src.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = applyH(back, { x: x + 0.5, y: y + 0.5 });
      const sx = p.x - 0.5;
      const sy = p.y - 0.5;
      const o = (y * W + x) * 4;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= src.w - 1 || y0 >= src.h - 1) {
        out[o] = out[o + 1] = out[o + 2] = 255;
        out[o + 3] = 255;
        continue;
      }
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * src.w + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + src.w * 4;
      const i11 = i01 + 4;
      for (let k = 0; k < 3; k++)
        out[o + k] = (sd[i00 + k] * (1 - fx) + sd[i10 + k] * fx) * (1 - fy) + (sd[i01 + k] * (1 - fx) + sd[i11 + k] * fx) * fy;
      out[o + 3] = 255;
    }
  }
  return { img: { w: W, h: H, data: out }, origin: { x: m, y: n } };
}

export function toGray(img: RGBA): Gray {
  const d = new Uint8Array(img.w * img.h);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (img.data[j] * 299 + img.data[j + 1] * 587 + img.data[j + 2] * 114) / 1000;
  return { w: img.w, h: img.h, d };
}

/**
 * Masque des pixels foncés, avec un seuil local (moyenne de la fenêtre × `ratio`),
 * pour supporter l'éclairage inégal d'une photo.
 */
export function darkMask(g: Gray, win: number, ratio = 0.78): Uint8Array {
  const { w, h, d } = g;
  const S = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += d[y * w + x];
      S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.max(1, Math.floor(win / 2));
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const sum = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      m[y * w + x] = d[y * w + x] < mean * ratio ? 1 : 0;
    }
  }
  return m;
}

/** Érosion puis dilatation par un carré de côté 2r+1 : efface les traits plus fins que 2r+1 pixels. */
/**
 * Densité de pixels foncés : 1 là où la fenêtre carrée de rayon `r` est foncée à `thr` au moins. Un mur hachuré
 * (deux traits et des hachures serrées) est dense sur toute son épaisseur ; un trait isolé (cote, meuble) ne l'est pas.
 */
export function density(mask: Uint8Array, w: number, h: number, r: number, thr: number): Uint8Array {
  const S = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += mask[y * w + x];
      S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const s = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
      out[y * w + x] = s >= thr * (x1 - x0) * (y1 - y0) ? 1 : 0;
    }
  }
  return out;
}

export function opening(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const er = morph(morph(mask, w, h, r, true, true), w, h, r, false, true);
  return morph(morph(er, w, h, r, true, false), w, h, r, false, false);
}

/** Passe 1D (horizontale si `horiz`) d'érosion (`erode`) ou de dilatation. */
function morph(m: Uint8Array, w: number, h: number, r: number, horiz: boolean, erode: boolean): Uint8Array {
  const out = new Uint8Array(w * h);
  const n = horiz ? w : h;
  const lines = horiz ? h : w;
  const at = (line: number, i: number) => (horiz ? line * w + i : i * w + line);
  for (let L = 0; L < lines; L++) {
    // Nombre de 1 dans la fenêtre glissante
    let cnt = 0;
    for (let i = 0; i < Math.min(r, n); i++) cnt += m[at(L, i)];
    for (let i = 0; i < n; i++) {
      if (i + r < n) cnt += m[at(L, i + r)];
      if (i - r - 1 >= 0) cnt -= m[at(L, i - r - 1)];
      const size = Math.min(n - 1, i + r) - Math.max(0, i - r) + 1;
      out[at(L, i)] = erode ? (cnt === size ? 1 : 0) : cnt > 0 ? 1 : 0;
    }
  }
  return out;
}

export interface WallPx {
  a: Pt;
  b: Pt;
  thickness: number;
}

/**
 * Murs horizontaux et verticaux d'un masque : un pixel appartient à un mur horizontal si la plage foncée
 * qui le contient est longue horizontalement (≥ minLen) et mince verticalement (≤ maxThick), et inversement.
 * Chaque groupe de pixels donne un rectangle → un mur (axe, épaisseur).
 */
export function extractWalls(mask: Uint8Array, w: number, h: number, minLen: number, maxThick: number): WallPx[] {
  const hRun = runs(mask, w, h, true);
  const vRun = runs(mask, w, h, false);
  const walls: WallPx[] = [];
  for (const horiz of [true, false]) {
    const sel = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      const along = horiz ? hRun[i] : vRun[i];
      const across = horiz ? vRun[i] : hRun[i];
      if (along >= minLen && across <= maxThick) sel[i] = 1;
    }
    for (const box of components(sel, w, h)) {
      const len = horiz ? box.x1 - box.x0 + 1 : box.y1 - box.y0 + 1;
      const th = horiz ? box.y1 - box.y0 + 1 : box.x1 - box.x0 + 1;
      if (len < minLen || th > maxThick || len < th * 2) continue;
      if (horiz) {
        const y = (box.y0 + box.y1 + 1) / 2;
        walls.push({ a: { x: box.x0, y }, b: { x: box.x1 + 1, y }, thickness: th });
      } else {
        const x = (box.x0 + box.x1 + 1) / 2;
        walls.push({ a: { x, y: box.y0 }, b: { x, y: box.y1 + 1 }, thickness: th });
      }
    }
  }
  return joinWalls(mergeCollinear(walls, maxThick), maxThick);
}

/** Longueur de la plage de 1 qui contient chaque pixel (horizontale ou verticale). */
function runs(m: Uint8Array, w: number, h: number, horiz: boolean): Uint16Array {
  const out = new Uint16Array(w * h);
  const n = horiz ? w : h;
  const lines = horiz ? h : w;
  const at = (L: number, i: number) => (horiz ? L * w + i : i * w + L);
  for (let L = 0; L < lines; L++) {
    let i = 0;
    while (i < n) {
      if (!m[at(L, i)]) {
        i++;
        continue;
      }
      let j = i;
      while (j < n && m[at(L, j)]) j++;
      const len = Math.min(j - i, 65535);
      for (let k = i; k < j; k++) out[at(L, k)] = len;
      i = j;
    }
  }
  return out;
}

/** Boîtes englobantes des composantes connexes (4-voisinage). */
function components(m: Uint8Array, w: number, h: number): { x0: number; y0: number; x1: number; y1: number }[] {
  const seen = new Uint8Array(w * h);
  const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || seen[s]) continue;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const j of nb)
        if (j >= 0 && m[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    out.push({ x0, y0, x1, y1 });
  }
  return out;
}

/**
 * Réunit les morceaux d'un même mur coupés par une jonction (cloison en T) :
 * même axe, même épaisseur (à 2 px près), écart ≤ `gap`.
 */
function mergeCollinear(walls: WallPx[], gap: number): WallPx[] {
  const out: WallPx[] = [];
  for (const horiz of [true, false]) {
    const list = walls
      .filter((w) => (w.a.y === w.b.y) === horiz)
      .map((w) => ({ axis: horiz ? w.a.y : w.a.x, s: horiz ? w.a.x : w.a.y, e: horiz ? w.b.x : w.b.y, t: w.thickness }))
      .sort((p, q) => p.axis - q.axis || p.s - q.s);
    const used = new Array(list.length).fill(false);
    for (let i = 0; i < list.length; i++) {
      if (used[i]) continue;
      const cur = { ...list[i] };
      used[i] = true;
      let grew = true;
      while (grew) {
        grew = false;
        for (let j = 0; j < list.length; j++) {
          if (used[j]) continue;
          const o = list[j];
          if (Math.abs(o.axis - cur.axis) <= 2 && Math.abs(o.t - cur.t) <= 2 && o.s <= cur.e + gap && o.e >= cur.s - gap) {
            cur.s = Math.min(cur.s, o.s);
            cur.e = Math.max(cur.e, o.e);
            used[j] = true;
            grew = true;
          }
        }
      }
      out.push(
        horiz
          ? { a: { x: cur.s, y: cur.axis }, b: { x: cur.e, y: cur.axis }, thickness: cur.t }
          : { a: { x: cur.axis, y: cur.s }, b: { x: cur.axis, y: cur.e }, thickness: cur.t },
      );
    }
  }
  return out;
}

/** Prolonge les extrémités des murs jusqu'à l'axe du mur perpendiculaire voisin (angles et jonctions en T). */
function joinWalls(walls: WallPx[], reach: number): WallPx[] {
  const isH = (w: WallPx) => w.a.y === w.b.y;
  return walls.map((w) => {
    const out = { a: { ...w.a }, b: { ...w.b }, thickness: w.thickness };
    for (const end of ['a', 'b'] as const) {
      const p = out[end];
      let best: number | null = null;
      let bd = reach;
      for (const o of walls) {
        if (o === w || isH(o) === isH(w)) continue;
        if (isH(w)) {
          // mur vertical o : axe x = o.a.x, couvre y entre o.a.y et o.b.y
          const inside = p.y >= Math.min(o.a.y, o.b.y) - o.thickness && p.y <= Math.max(o.a.y, o.b.y) + o.thickness;
          const d = Math.abs(o.a.x - p.x);
          if (inside && d < bd) {
            bd = d;
            best = o.a.x;
          }
        } else {
          const inside = p.x >= Math.min(o.a.x, o.b.x) - o.thickness && p.x <= Math.max(o.a.x, o.b.x) + o.thickness;
          const d = Math.abs(o.a.y - p.y);
          if (inside && d < bd) {
            bd = d;
            best = o.a.y;
          }
        }
      }
      if (best !== null) {
        if (isH(w)) p.x = best;
        else p.y = best;
      }
    }
    return out;
  });
}

/** Lecture « 13 x 8,5 » ou « 13,00 × 8,50 m » → { w, h } en mm (mètres par défaut). */
export function parseSize(s: string): { w: number; h: number } | null {
  const m = s
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .match(/^([0-9]*\.?[0-9]+)\s*(m|cm|mm)?\s*[x×*]\s*([0-9]*\.?[0-9]+)\s*(m|cm|mm)?$/);
  if (!m) return null;
  // Unité écrite après le second nombre, sinon après le premier (« 100 m x 80 »)
  const unit = m[4] ?? m[2];
  // Sans unité : des mètres pour un bâtiment (13 x 8,5) ; des centimètres pour les cotes d'un plan (1000 x 840) ;
  // des millimètres au-delà (10000 x 8400)
  const big = Math.max(parseFloat(m[1]), parseFloat(m[3]));
  const u = unit ?? (big >= 3000 ? 'mm' : big >= 100 ? 'cm' : 'm');
  const k = u === 'mm' ? 1 : u === 'cm' ? 10 : 1000;
  const w = parseFloat(m[1]) * k;
  const h = parseFloat(m[3]) * k;
  return w > 0 && h > 0 ? { w, h } : null;
}

/**
 * Ouvertures d'une façade : le long d'une bande (rectangle px, dans le sens de la façade),
 * on mesure le gris moyen ; les passages nettement plus clairs que le mur sont des ouvertures.
 * Renvoie des intervalles [début, fin] en pixels le long de la bande.
 *
 * Avec `paper` (bande parallèle dans la pièce, à côté du mur) : chaque position est comparée au papier voisin
 * (le plus clair à ± `reach` px), pas à un seuil commun à toute la façade. Une photo plus claire d'un côté que de
 * l'autre ne fait plus passer du mur hachuré bien éclairé pour une fenêtre. `dip` : un trait foncé plus court que
 * cela (trait de coupe, montant) ne coupe pas une ouverture en deux.
 */
export function bandGaps(
  g: Gray,
  band: { x0: number; y0: number; x1: number; y1: number },
  horiz: boolean,
  minLen: number,
  maxLen: number,
  opts: { paper?: { x0: number; y0: number; x1: number; y1: number }; reach?: number; dip?: number } = {},
): [number, number][] {
  const box = (b: { x0: number; y0: number; x1: number; y1: number }) => ({
    x0: Math.max(0, Math.round(Math.min(b.x0, b.x1))),
    x1: Math.min(g.w - 1, Math.round(Math.max(b.x0, b.x1))),
    y0: Math.max(0, Math.round(Math.min(b.y0, b.y1))),
    y1: Math.min(g.h - 1, Math.round(Math.max(b.y0, b.y1))),
  });
  const { x0, x1, y0, y1 } = box(band);
  const prof: number[] = [];
  if (horiz)
    for (let x = x0; x <= x1; x++) {
      let s = 0;
      for (let y = y0; y <= y1; y++) s += g.d[y * g.w + x];
      prof.push(s / (y1 - y0 + 1));
    }
  else
    for (let y = y0; y <= y1; y++) {
      let s = 0;
      for (let x = x0; x <= x1; x++) s += g.d[y * g.w + x];
      prof.push(s / (x1 - x0 + 1));
    }
  if (!prof.length) return [];
  // Lissage léger (traits fins des châssis)
  let sm = prof.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(prof.length - 1, i + 2); k++) {
      s += prof[k];
      n++;
    }
    return s / n;
  });
  let thr: number;
  if (opts.paper) {
    // Papier à chaque position : gris clair (3/4) de la bande voisine, puis le plus clair à ± reach (meubles, textes)
    const p = box(opts.paper);
    const ref: number[] = [];
    for (let i = 0; i < sm.length; i++) {
      const v: number[] = [];
      if (horiz) for (let y = p.y0; y <= p.y1; y++) v.push(g.d[y * g.w + Math.min(g.w - 1, x0 + i)]);
      else for (let x = p.x0; x <= p.x1; x++) v.push(g.d[Math.min(g.h - 1, y0 + i) * g.w + x]);
      v.sort((a, b) => a - b);
      ref.push(v[Math.floor(v.length * 0.75)] || 1);
    }
    const reach = opts.reach ?? 0;
    sm = sm.map((v, i) => {
      let m = 1;
      for (let k = Math.max(0, i - reach); k <= Math.min(ref.length - 1, i + reach); k++) m = Math.max(m, ref[k]);
      return Math.min(1, v / m);
    });
    const sorted = [...sm].sort((a, b) => a - b);
    const wall = sorted[Math.floor(sorted.length * 0.2)];
    if (sorted[Math.floor(sorted.length * 0.95)] - wall < 0.08) return [];
    // Mur hachuré : environ 0,5 à 0,65 du papier ; fenêtre (traits fins) : 0,7 et plus
    thr = Math.min(0.9, Math.max(0.68, wall + 0.12));
  } else {
    const sorted = [...sm].sort((a, b) => a - b);
    const wall = sorted[Math.floor(sorted.length * 0.2)];
    const open = sorted[Math.floor(sorted.length * 0.95)];
    if (open - wall < 12) return []; // pas de contraste : on ne devine pas
    thr = (wall + open) / 2;
  }
  const runs: [number, number][] = [];
  let i = 0;
  while (i < sm.length) {
    if (sm[i] <= thr) {
      i++;
      continue;
    }
    let j = i;
    while (j < sm.length && sm[j] > thr) j++;
    const last = runs[runs.length - 1];
    if (last && opts.dip && i - last[1] <= opts.dip) last[1] = j;
    else runs.push([i, j]);
    i = j;
  }
  const o = horiz ? x0 : y0;
  return runs.filter(([a, b]) => b - a >= minLen && b - a <= maxLen).map(([a, b]) => [a + o, b + o]);
}

export interface WallMm {
  a: Pt;
  b: Pt;
  thickness: number;
}

/**
 * Portes intérieures : une cloison interrompue sur 60 à 130 cm (entre deux morceaux alignés,
 * ou entre son extrémité et un mur perpendiculaire) est refermée et reçoit une porte.
 */
export function doorsFromGaps(walls: WallMm[], minGap = 600, maxGap = 1300): { walls: WallMm[]; doors: { a: Pt; b: Pt; width: number }[] } {
  const horiz = (w: WallMm) => Math.abs(w.a.y - w.b.y) < 1;
  const norm = (w: WallMm): WallMm => {
    const h = horiz(w);
    const swap = h ? w.a.x > w.b.x : w.a.y > w.b.y;
    return swap ? { ...w, a: w.b, b: w.a } : w;
  };
  let ws = walls.map(norm);
  const doors: { a: Pt; b: Pt; width: number }[] = [];

  // 1. Morceaux alignés séparés par un passage de porte
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < ws.length; i++)
      for (let j = 0; j < ws.length; j++) {
        if (i === j) continue;
        const p = ws[i];
        const q = ws[j];
        if (horiz(p) !== horiz(q)) continue;
        const h = horiz(p);
        const axis = (w: WallMm) => (h ? w.a.y : w.a.x);
        const s = (pt: Pt) => (h ? pt.x : pt.y);
        if (Math.abs(axis(p) - axis(q)) > Math.max(p.thickness, q.thickness) / 2) continue;
        const gap = s(q.a) - s(p.b);
        if (gap < minGap || gap > maxGap) continue;
        const ax = axis(p);
        const at = (v: number): Pt => (h ? { x: v, y: ax } : { x: ax, y: v });
        doors.push({ a: at(s(p.b)), b: at(s(q.a)), width: Math.max(p.thickness, q.thickness) });
        ws = ws.filter((_, k) => k !== i && k !== j);
        ws.push({ a: at(s(p.a)), b: at(s(q.b)), thickness: Math.max(p.thickness, q.thickness) });
        merged = true;
        break outer;
      }
  }

  // 2. Extrémité libre face à un mur perpendiculaire
  ws = ws.map((w) => {
    const h = horiz(w);
    let out = { ...w, a: { ...w.a }, b: { ...w.b } };
    for (const end of ['a', 'b'] as const) {
      const p = out[end];
      const dir = end === 'a' ? -1 : 1;
      let best: { v: number; face: number } | null = null;
      for (const o of ws) {
        if (o === w || horiz(o) === h) continue;
        const oAxis = h ? o.a.x : o.a.y;
        const lo = h ? Math.min(o.a.y, o.b.y) : Math.min(o.a.x, o.b.x);
        const hi = h ? Math.max(o.a.y, o.b.y) : Math.max(o.a.x, o.b.x);
        const cross = h ? p.y : p.x;
        if (cross < lo - o.thickness || cross > hi + o.thickness) continue;
        const along = h ? p.x : p.y;
        const face = oAxis - (dir * o.thickness) / 2;
        const gap = (face - along) * dir;
        if (gap < -o.thickness) continue;
        if (!best || Math.abs(gap) < Math.abs((best.face - along) * dir)) best = { v: oAxis, face };
      }
      if (!best) continue;
      const along = h ? p.x : p.y;
      const gap = (best.face - along) * dir;
      if (gap >= minGap && gap <= maxGap) {
        const at = (v: number): Pt => (h ? { x: v, y: p.y } : { x: p.x, y: v });
        doors.push({ a: at(along), b: at(best.face), width: w.thickness });
        out = { ...out, [end]: at(best.v) };
      }
    }
    return out;
  });
  return { walls: ws, doors };
}

/** Trait fin horizontal ou vertical d'un masque (pixels) : position `c` (centre), étendue from..to, épaisseur. */
export interface LineSeg {
  horiz: boolean;
  c: number;
  from: number;
  to: number;
  thick: number;
}

/**
 * Traits fins et longs : plages foncées d'une ligne (ou colonne) d'au moins `minLen` pixels, trous de `maxGap` pixels
 * au plus, regroupées sur des lignes voisines ; un trait plus épais que `maxThick` (aplat, hachures) n'en est pas un.
 */
export function thinLines(mask: Uint8Array, w: number, h: number, minLen: number, maxGap: number, maxThick: number): LineSeg[] {
  const out: LineSeg[] = [];
  for (const horiz of [true, false]) {
    const rows = horiz ? h : w;
    const cols = horiz ? w : h;
    const at = (r: number, c: number) => (horiz ? mask[r * w + c] : mask[c * w + r]);
    type Open = { r0: number; r1: number; from: number; to: number };
    let open: Open[] = [];
    const close = (o: Open) => {
      const thick = o.r1 - o.r0 + 1;
      if (thick <= maxThick) out.push({ horiz, c: (o.r0 + o.r1) / 2, from: o.from, to: o.to, thick });
    };
    for (let r = 0; r < rows; r++) {
      const segs: [number, number][] = [];
      let start = -1;
      let last = -1;
      for (let c = 0; c < cols; c++) {
        if (!at(r, c)) continue;
        if (start >= 0 && c - last - 1 > maxGap) {
          if (last - start + 1 >= minLen) segs.push([start, last]);
          start = c;
        } else if (start < 0) start = c;
        last = c;
      }
      if (start >= 0 && last - start + 1 >= minLen) segs.push([start, last]);
      const next: Open[] = [];
      const used = new Set<Open>();
      for (const [a, b] of segs) {
        const o = open.find((x) => !used.has(x) && Math.min(b, x.to) - Math.max(a, x.from) >= 0.5 * Math.min(b - a, x.to - x.from));
        if (o) {
          used.add(o);
          next.push({ r0: o.r0, r1: r, from: Math.min(a, o.from), to: Math.max(b, o.to) });
        } else next.push({ r0: r, r1: r, from: a, to: b });
      }
      for (const o of open) if (!used.has(o)) close(o);
      open = next;
    }
    for (const o of open) close(o);
  }
  return out;
}

/**
 * Cloisons dessinées en double trait : deux traits fins parallèles distants de minSep..maxSep pixels, qui se
 * recouvrent sur au moins `minOverlap` pixels → mur d'axe médian, d'épaisseur l'écart, sur la longueur commune.
 */
export function linePairs(lines: LineSeg[], minSep: number, maxSep: number, minOverlap: number): WallPx[] {
  const out: WallPx[] = [];
  for (const horiz of [true, false]) {
    const ls = lines.filter((l) => l.horiz === horiz).sort((a, b) => a.c - b.c);
    for (let i = 0; i < ls.length; i++)
      for (let j = i + 1; j < ls.length; j++) {
        const sep = ls[j].c - ls[i].c;
        if (sep > maxSep) break;
        if (sep < minSep) continue;
        const from = Math.max(ls[i].from, ls[j].from);
        const to = Math.min(ls[i].to, ls[j].to);
        if (to - from < minOverlap) continue;
        const c = (ls[i].c + ls[j].c) / 2;
        const thickness = sep + (ls[i].thick + ls[j].thick) / 2;
        out.push(horiz ? { a: { x: from, y: c }, b: { x: to, y: c }, thickness } : { a: { x: c, y: from }, b: { x: c, y: to }, thickness });
      }
  }
  return out;
}

/**
 * Part de la longueur d'un mur où le masque brut ressemble à un mur : en travers de l'axe (à `reach` pixels au plus),
 * deux traits ou plus (cloison en double trait, hachures) ou une plage foncée d'au moins `minSpan` pixels (aplat).
 * Un trait seul, même épais (lit, placard, plan de travail, ligne de cote), n'en est pas un. `strict` : les deux traits
 * doivent couvrir au moins `minSpan` pixels.
 */
export function wallLikeShare(mask: Uint8Array, w: number, h: number, wall: WallPx, minSpan: number, reach: number, strict = false): number {
  const horiz = Math.abs(wall.b.y - wall.a.y) < Math.abs(wall.b.x - wall.a.x);
  const c = Math.round(horiz ? (wall.a.y + wall.b.y) / 2 : (wall.a.x + wall.b.x) / 2);
  const lo = Math.round(Math.min(horiz ? wall.a.x : wall.a.y, horiz ? wall.b.x : wall.b.y));
  const hi = Math.round(Math.max(horiz ? wall.a.x : wall.a.y, horiz ? wall.b.x : wall.b.y));
  let n = 0;
  let ok = 0;
  for (let s = lo; s <= hi; s += 2) {
    let runs = 0;
    let longest = 0;
    let cur = 0;
    let first = -1;
    let last = -1;
    for (let d = -reach; d <= reach + 1; d++) {
      const x = horiz ? s : c + d;
      const y = horiz ? c + d : s;
      const on = d <= reach && x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
      if (on) {
        cur++;
        if (first < 0) first = d;
        last = d;
      } else if (cur) {
        runs++;
        longest = Math.max(longest, cur);
        cur = 0;
      }
    }
    n++;
    // Strict (sans IA) : du foncé sur toute l'épaisseur d'un mur ; sinon deux traits suffisent
    if (strict ? longest >= minSpan || (runs >= 2 && last - first + 1 >= minSpan) : runs >= 2 || longest >= minSpan) ok++;
  }
  return n ? ok / n : 0;
}
