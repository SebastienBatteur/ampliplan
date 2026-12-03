/**
 * « Équiper la pièce » (fonction pure, testée) : à partir du nom d'une pièce posé sur le plan, Voltaplan propose
 * l'équipement habituel de ce type de pièce (point lumineux et sa commande, prises, appareils) et, si on le veut,
 * le mobilier type. Les points sont posés à leur place logique : le luminaire au centre, l'interrupteur à côté de
 * la porte (côté poignée), les prises le long des murs, les prises de chevet de part et d'autre du lit.
 *
 * Ce n'est PAS une liste du RGIE : le RGIE ne fixe pas un nombre de prises par pièce. C'est un point de départ,
 * à adapter. Les points ajoutés sont des éléments non raccordés (avec la pièce comme emplacement) : on les
 * raccorde ensuite aux circuits, et le contrôle RGIE s'applique alors comme à tout élément.
 */
import { interpretLabel } from '../assist/labels';
import { createNode, uid } from '../model/tree';
import type { ElNode, Furniture, NodeKind, PlanPage, Project, Pt, RoomEquipment, RoomType } from '../model/types';
import { FURNITURE, type FurnitureKind } from './furniture';
import { orientSymbols } from './geometry';
import { clockwise, interiorPoint, polygonArea, polygonInside, wallBacked, walledEdges, nearestEdge, perimeter, pointInPolygon, rectPolygon } from './roomZone';

export type { RoomType } from '../model/types';

/** Types de pièce, dans l'ordre des listes de choix. */
export const ROOM_TYPE_LIST: RoomType[] = ['living', 'dining', 'kitchen', 'bedroom', 'bathroom', 'wc', 'hall', 'stairs', 'laundry', 'office', 'garage', 'storage', 'workshop', 'veranda', 'outdoor'];

const ROOM_TYPES: Record<string, RoomType> = {
  Chambre: 'bedroom',
  Salon: 'living',
  'Salle à manger': 'dining',
  Cuisine: 'kitchen',
  'Salle de bain': 'bathroom',
  'Salle de douche': 'bathroom',
  WC: 'wc',
  Hall: 'hall',
  Escalier: 'stairs',
  Buanderie: 'laundry',
  Bureau: 'office',
  Garage: 'garage',
  Cave: 'storage',
  Grenier: 'storage',
  Débarras: 'storage',
  Atelier: 'workshop',
  Véranda: 'veranda',
  Extérieur: 'outdoor',
};

/** Type de pièce d'après son nom sur le plan (« Chambre 2 », « Keuken », « SDB »…), ou null. */
export function roomTypeOf(text: string): RoomType | null {
  const r = interpretLabel(text).room;
  if (!r) return null;
  return ROOM_TYPES[r.replace(/ \d+$/, '')] ?? null;
}

/** Où poser un point : centre, près de la porte, le long d'un mur, au chevet, au plan de travail, au miroir. */
type Slot = 'center' | 'door' | 'door2' | 'doorAt' | 'line' | 'wall' | 'bedside' | 'counter' | 'mirror' | 'hob' | 'furniture' | 'onFurniture';

interface Spec {
  kind: NodeKind;
  props?: ElNode['props'];
  slot: Slot;
  /** 'doorAt' : rang du point de commande (porte) ; 'line' : rang du luminaire sur la longueur de la pièce. */
  at?: number;
  /** 'furniture' : meubles où va l'appareil (le premier libre de la pièce) ; la prise est au mur, juste à côté. */
  near?: FurnitureKind[];
  children?: Spec[];
}

export interface KitItem {
  /** Clé de traduction : `kit.item.<key>`. */
  key: string;
  /** Nombre d'exemplaires (prises doubles, etc.). */
  qty: number;
  spec: Spec;
  /** Libellé autre que `kit.item.<key>` (nombre de luminaires, d'interrupteurs), avec ses paramètres. */
  label?: { key: string; params: Record<string, number> };
}

const light = (props: ElNode['props'] = {}, slot: Slot = 'center'): Spec => ({ kind: 'light', props, slot });
const lightSwitch = (lp: ElNode['props'] = {}, sp: ElNode['props'] = {}): KitItem => ({
  key: 'lightSwitch',
  qty: 1,
  spec: { kind: 'switch', props: { switchType: 'single', ...sp }, slot: 'door', children: [light(lp)] },
});
// Va-et-vient : deux interrupteurs (porte et seconde porte ou mur opposé), le luminaire derrière le second
const twoWay = (): KitItem => ({
  key: 'twoWay',
  qty: 1,
  spec: { kind: 'switch', props: { switchType: 'twoWay' }, slot: 'door', children: [{ kind: 'switch', props: { switchType: 'twoWay' }, slot: 'door2', children: [light()] }] },
});
const sockets = (key: string, qty: number, count: number, slot: Slot = 'wall', props: ElNode['props'] = {}): KitItem => ({
  key,
  qty,
  spec: { kind: 'socket', props: { count, ...props }, slot },
});
/** Meuble qui reçoit l'appareil : sa prise est posée contre lui (lave-linge et sa prise côte à côte). */
const APPLIANCE_FURNITURE: Record<string, FurnitureKind[]> = {
  washingMachine: ['washer'],
  dryer: ['washer'],
  fridge: ['fridge'],
  freezer: ['fridge'],
  dishwasher: ['counter'],
};
const appliance = (applianceType: string, viaSocket = false, slot: Slot = 'wall'): KitItem =>
  viaSocket
    ? {
        key: 'app.' + applianceType,
        qty: 1,
        spec: { kind: 'socket', props: { count: 1 }, slot: 'furniture', near: APPLIANCE_FURNITURE[applianceType], children: [{ kind: 'appliance', props: { applianceType }, slot: 'onFurniture' }] },
      }
    : { key: 'app.' + applianceType, qty: 1, spec: { kind: 'appliance', props: { applianceType }, slot } };
const other = (otherType: string): KitItem => ({ key: 'other.' + otherType, qty: 1, spec: { kind: 'other', props: { otherType }, slot: 'wall' } });

/** Équipement habituel par type de pièce (suggestion de Voltaplan, à adapter ; pas une exigence du RGIE). */
export const ROOM_KITS: Record<RoomType, KitItem[]> = {
  bedroom: [lightSwitch(), sockets('bedside', 2, 2, 'bedside'), sockets('socket', 1, 1)],
  living: [lightSwitch(), sockets('socketDouble', 4, 2), other('tvOutlet'), other('dataOutlet')],
  dining: [lightSwitch(), sockets('socketDouble', 2, 2)],
  kitchen: [
    lightSwitch(),
    sockets('counter', 3, 2, 'counter'),
    appliance('cooker', false, 'hob'),
    appliance('hood', false, 'hob'),
    appliance('dishwasher', true),
    appliance('fridge', true),
  ],
  bathroom: [
    lightSwitch({ wetRoom: 'yes' }),
    { key: 'mirrorLight', qty: 1, spec: light({ lightType: 'wall', wetRoom: 'yes' }, 'mirror') },
    sockets('socketMirror', 1, 1, 'mirror', { wetRoom: 'yes' }),
  ],
  wc: [lightSwitch()],
  hall: [twoWay(), sockets('socket', 1, 1)],
  stairs: [twoWay()],
  laundry: [lightSwitch(), appliance('washingMachine', true), appliance('dryer', true), sockets('socket', 1, 1)],
  office: [lightSwitch(), sockets('socketDouble', 3, 2), other('dataOutlet')],
  garage: [lightSwitch(), sockets('socketDouble', 2, 2)],
  storage: [lightSwitch(), sockets('socket', 1, 1)],
  workshop: [lightSwitch(), sockets('socketDouble', 3, 2)],
  veranda: [lightSwitch(), sockets('socketDouble', 2, 2)],
  outdoor: [
    { key: 'outdoorLight', qty: 1, spec: { kind: 'switch', props: { switchType: 'single' }, slot: 'door', children: [light({ lightType: 'wall', splashProof: true }, 'wall')] } },
    sockets('socketOutdoor', 1, 1, 'wall', { splashProof: true }),
  ],
};

/** Mobilier type, contre le mur principal (le plus éloigné de la porte). */
export const ROOM_FURNITURE: Partial<Record<RoomType, FurnitureKind[]>> = {
  bedroom: ['bedDouble', 'wardrobe'],
  living: ['sofa', 'coffeeTable', 'tvUnit'],
  dining: ['diningTable'],
  kitchen: ['fridge', 'counter', 'sink', 'counter', 'hob', 'counter'],
  bathroom: ['bathtub', 'washbasin', 'wc'],
  wc: ['wc'],
  laundry: ['washer', 'washer'],
  office: ['desk'],
};

// ————— Géométrie de la pièce —————

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const DOORS = new Set(['door', 'doubleDoor', 'frenchDoor', 'slidingDoor']);
const MAX_RAY = 15000;
const FALLBACK = 1500;

/** Distance du point au mur le long d'un rayon (direction d), face intérieure du mur ; null si aucun mur. */
function ray(page: PlanPage, p: Pt, d: Pt): number | null {
  let best: number | null = null;
  for (const w of page.walls) {
    const ex = w.b.x - w.a.x;
    const ey = w.b.y - w.a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((w.a.x - p.x) * ey - (w.a.y - p.y) * ex) / den;
    const s = ((w.a.x - p.x) * d.y - (w.a.y - p.y) * d.x) / den;
    if (t <= 0 || s < -0.001 || s > 1.001) continue;
    const len = Math.hypot(ex, ey) || 1;
    const cos = Math.abs(d.x * ey - d.y * ex) / len; // incidence (1 = perpendiculaire)
    const inner = t - w.thickness / 2 / Math.max(cos, 0.2);
    if (inner > 0 && inner < MAX_RAY && (best === null || inner < best)) best = inner;
  }
  return best;
}

/** Rectangle intérieur de la pièce autour du point (murs touchés à gauche, à droite, en haut, en bas). */
export function roomBounds(page: PlanPage, p: Pt): Bounds {
  const r = (dx: number, dy: number) => ray(page, p, { x: dx, y: dy }) ?? FALLBACK;
  return { x0: p.x - r(-1, 0), x1: p.x + r(1, 0), y0: p.y - r(0, -1), y1: p.y + r(0, 1) };
}

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Contour de la pièce (polygone dans le sens horaire à l'écran) et ses côtés : un côté = un bord du polygone, avec
 * sa direction et sa normale vers l'intérieur. Pour un rectangle : haut, droite, bas, gauche.
 */
class Shape {
  readonly poly: Pt[];
  readonly n: number;
  readonly center: Pt;
  /** Côtés le long d'un vrai mur (pas une limite tracée entre deux espaces) : seuls à recevoir prises et meubles. */
  readonly walled: boolean[];
  readonly walls: PlanPage['walls'];
  constructor(poly: Pt[], walls: PlanPage['walls'] = []) {
    this.poly = clockwise(poly);
    this.n = this.poly.length;
    // Pièce en L ou en U : le centre de gravité peut tomber dehors
    this.center = interiorPoint(this.poly);
    this.walls = walls;
    // Page sans mur : tous les côtés comptent ; page avec murs : seulement ceux qui en longent un (aucun pour une pièce
    // tracée en plein espace ouvert : prises et interrupteurs vont alors à l'intérieur, sans meuble contre un mur)
    this.walled = walledEdges(this.poly, walls);
  }
  isWall(i: number) {
    return this.walled[((i % this.n) + this.n) % this.n];
  }
  /** Position `f` du côté `i` adossée à un vrai mur (un côté peut n'être longé par un mur que sur une partie). */
  backedAt(i: number, f: number) {
    return !this.walls.length || (this.isWall(i) && wallBacked(this.onSide(i, f, 0), this.walls));
  }
  /** Point ramené contre le vrai mur le plus proche, à `m` de lui. */
  toWall(p: Pt, m: number): Pt {
    let best: Pt | null = null;
    let bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      if (!this.isWall(i)) continue;
      const e = this.edge(i);
      // Positions le long du côté, seulement là où un mur l'adosse
      for (let k = 0; k <= 20; k++) {
        const t = 0.05 + (0.9 * k) / 20;
        if (!this.backedAt(i, t)) continue;
        const q = { x: e.a.x + e.u.x * e.len * t + e.nIn.x * m, y: e.a.y + e.u.y * e.len * t + e.nIn.y * m };
        const d = dist(p, q);
        if (d < bd && this.contains(q, m - 1)) {
          best = q;
          bd = d;
        }
      }
    }
    return best ?? this.clampIn(p, m);
  }
  edge(i: number) {
    const a = this.poly[((i % this.n) + this.n) % this.n];
    const b = this.poly[(((i + 1) % this.n) + this.n) % this.n];
    const len = dist(a, b) || 1;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    return { a, b, len, u, nIn: { x: -u.y, y: u.x } };
  }
  len(i: number) {
    return this.edge(i).len;
  }
  /** Point du côté `i`, à la position relative `f` (0..1), décalé de `m` vers l'intérieur. */
  onSide(i: number, f: number, m: number): Pt {
    const e = this.edge(i);
    return { x: e.a.x + e.u.x * e.len * f + e.nIn.x * m, y: e.a.y + e.u.y * e.len * f + e.nIn.y * m };
  }
  /** Dans la pièce, ou à moins de `m` de son contour. */
  inside(p: Pt, m = 0) {
    return pointInPolygon(p, this.poly) || nearestEdge(p, this.poly).d <= m;
  }
  /** Dans la pièce et à au moins `m` du contour. */
  contains(p: Pt, m: number) {
    return pointInPolygon(p, this.poly) && nearestEdge(p, this.poly).d >= m - 0.5;
  }
  /** Point ramené dans la pièce, à au moins `m` du contour. */
  clampIn(p: Pt, m: number): Pt {
    let q = p;
    for (let k = 0; k < 6 && !this.contains(q, m); k++) {
      const e = nearestEdge(q, this.poly);
      const nIn = this.edge(e.index).nIn;
      q = { x: e.q.x + nIn.x * m, y: e.q.y + nIn.y * m };
    }
    if (this.contains(q, m)) return q;
    // Coin rentrant ou pièce trop étroite pour la marge : point du segment vers le point intérieur, sinon ce point
    for (let f = 0.1; f < 1; f += 0.1) {
      const r = { x: q.x + (this.center.x - q.x) * f, y: q.y + (this.center.y - q.y) * f };
      if (this.contains(r, m)) return r;
    }
    return this.center;
  }
  /** Côté le plus proche d'un point. */
  sideOf(p: Pt) {
    return nearestEdge(p, this.poly).index;
  }
  /** Distance d'un côté au côté qui lui fait face (vers l'intérieur, depuis son milieu). */
  depth(i: number) {
    const e = this.edge(i);
    const o = { x: (e.a.x + e.b.x) / 2 + e.nIn.x, y: (e.a.y + e.b.y) / 2 + e.nIn.y };
    let best = Infinity;
    for (let j = 0; j < this.n; j++) {
      if (j === i) continue;
      const f = this.edge(j);
      const ex = f.b.x - f.a.x;
      const ey = f.b.y - f.a.y;
      const den = e.nIn.x * ey - e.nIn.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((f.a.x - o.x) * ey - (f.a.y - o.y) * ex) / den;
      const s = ((f.a.x - o.x) * e.nIn.y - (f.a.y - o.y) * e.nIn.x) / den;
      if (t > 0 && s >= -0.001 && s <= 1.001) best = Math.min(best, t + 1);
    }
    return Number.isFinite(best) ? best : 0;
  }
  /** Côté qui fait face au côté `i` (normale opposée, le plus long). */
  opposite(i: number) {
    const ni = this.edge(i).nIn;
    let best = -1;
    // Vrai mur d'abord, le plus long ; une limite tracée seulement s'il n'y a pas de mur en face
    const score = (j: number) => (this.isWall(j) ? 1e9 : 0) + this.len(j);
    for (let j = 0; j < this.n; j++) {
      const nj = this.edge(j).nIn;
      if (j !== i && ni.x * nj.x + ni.y * nj.y < -0.7 && (best < 0 || score(j) > score(best))) best = j;
    }
    return best >= 0 ? best : (i + Math.floor(this.n / 2)) % this.n;
  }
  /** Côté du haut (le plus haut à l'écran) : mur principal par défaut, sans porte. */
  top() {
    let best = -1;
    for (let i = 0; i < this.n; i++) if (this.isWall(i) && (best < 0 || mid(this.edge(i).a, this.edge(i).b).y < mid(this.edge(best).a, this.edge(best).b).y - 0.5)) best = i;
    return Math.max(0, best);
  }
  /** Plus long vrai mur, hors du côté `not`. */
  longestWall(not: number | null) {
    let best = -1;
    for (let i = 0; i < this.n; i++) if (i !== not && this.isWall(i) && (best < 0 || this.len(i) > this.len(best))) best = i;
    return best;
  }
  /** Rotation d'un meuble dont le dos (−y local) est contre le côté `i`. */
  backAngle(i: number) {
    const nIn = this.edge(i).nIn;
    const a = Math.round((Math.atan2(-nIn.x, nIn.y) * 180) / Math.PI);
    return ((a % 360) + 360) % 360;
  }
  /** Angle du côté `i` (0 ou 90 pour un rectangle). */
  alongAngle(i: number) {
    const u = this.edge(i).u;
    const a = Math.round((Math.atan2(u.y, u.x) * 180) / Math.PI);
    return ((a % 180) + 180) % 180;
  }
}

/** Portes de la pièce, la plus proche du point donné d'abord. */
function roomDoors(page: PlanPage, sh: Shape, p: Pt) {
  return page.openings
    .filter((o) => DOORS.has(o.kind) && sh.inside(mid(o.a, o.b), (o.width ?? 300) + 150))
    .sort((o, q) => dist(mid(o.a, o.b), p) - dist(mid(q.a, q.b), p));
}

/** Interrupteur près d'une porte, côté poignée (opposé à la charnière), à l'intérieur de la pièce. */
function besideDoor(sh: Shape, o: PlanPage['openings'][number]): Pt {
  // Baie coulissante : le vantail glisse de a vers b (de b vers a si « mirrored ») ; on passe du côté qu'il libère,
  // l'interrupteur va de ce côté-là, pas du côté où les vantaux s'empilent
  const sliding = o.kind === 'slidingDoor';
  const hinge = sliding ? (o.mirrored ? o.a : o.b) : o.mirrored ? o.b : o.a;
  const latch = sliding ? (o.mirrored ? o.b : o.a) : o.mirrored ? o.a : o.b;
  const len = dist(hinge, latch) || 1;
  const u = { x: (latch.x - hinge.x) / len, y: (latch.y - hinge.y) / len };
  return sh.clampIn({ x: latch.x + u.x * 250, y: latch.y + u.y * 250 }, 150);
}

// ————— Mobilier —————

/** Surface en dessous de laquelle une chambre reçoit un lit simple (mm², 9 m²). */
const SMALL_BEDROOM = 9e6;

/** Emprise d'un meuble (rectangle englobant de ses coins). */
type Box = { x0: number; y0: number; x1: number; y1: number };
const boxOf = (pts: Pt[]): Box => ({ x0: Math.min(...pts.map((q) => q.x)), y0: Math.min(...pts.map((q) => q.y)), x1: Math.max(...pts.map((q) => q.x)), y1: Math.max(...pts.map((q) => q.y)) });
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
const cornersOf = (c: Pt, w: number, h: number, angle: number): Pt[] => {
  const r = (angle * Math.PI) / 180;
  const u = { x: Math.cos(r), y: Math.sin(r) };
  const v = { x: -u.y, y: u.x };
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => ({ x: c.x + (u.x * a * w + v.x * b * h) / 2, y: c.y + (u.y * a * w + v.y * b * h) / 2 }));
};

/**
 * Mobilier type posé dans la pièce. `kinds` : les meubles retenus (ceux du type de pièce par défaut) ; `keepOut` :
 * zones à laisser libres (débattement des portes) ; `present` : meubles déjà dans la pièce, à ne pas chevaucher.
 */
function placeFurniture(type: RoomType, sh: Shape, main: number, kinds: FurnitureKind[] = ROOM_FURNITURE[type] ?? [], keepOut: Box[] = [], present: Furniture[] = []): Furniture[] {
  const out: Furniture[] = [];
  const blocked = [...keepOut, ...present.map((f) => boxOf(cornersOf(f.center, f.w, f.h, f.angle)))];
  const L = sh.len(main);
  const depth = sh.depth(main);
  // Meuble gardé seulement si toute son emprise est dans la pièce (pièce en L, côté court…)
  // Gardé seulement si toute son emprise est dans la pièce, sans chevaucher un autre meuble ni le débattement d'une porte
  const add = (k: FurnitureKind, c: Pt, angle: number): boolean => {
    const { w, h } = FURNITURE[k];
    const corners = cornersOf(c, w, h, angle);
    const box = boxOf(corners);
    if (!polygonInside(corners, sh.poly) || blocked.some((b) => overlaps(box, b))) return false;
    out.push({ id: uid(), kind: k, center: { x: Math.round(c.x), y: Math.round(c.y) }, w, h, angle });
    blocked.push(box);
    return true;
  };
  // Contre un vrai mur seulement (pas contre une limite tracée entre deux espaces)
  const put = (k: FurnitureKind, s: number, f: number, extra = 0): boolean => sh.backedAt(s, f) && add(k, sh.onSide(s, f, FURNITURE[k].h / 2 + 20 + extra), sh.backAngle(s));
  // Le long des vrais murs : le mur principal d'abord, puis les autres du plus long au plus court
  const sides = [main, ...Array.from({ length: sh.n }, (_, i) => i).filter((i) => i !== main && sh.isWall(i)).sort((a, b) => sh.len(b) - sh.len(a))];
  const along = (k: FurnitureKind): boolean => {
    const { w, h } = FURNITURE[k];
    for (const s of sides) {
      const len = sh.len(s);
      if (w + 80 > len || h + 300 > sh.depth(s)) continue;
      for (let x = 40; x + w <= len - 40; x += 100) if (put(k, s, (x + w / 2) / len)) return true;
    }
    return false;
  };
  const fits = (k: FurnitureKind, s: number) => FURNITURE[k].w + 200 <= sh.len(s) && FURNITURE[k].h + 400 <= sh.depth(s);
  if (type === 'kitchen') {
    // Rangée contre le mur principal, depuis un angle (plan de travail continu)
    let x = 40;
    for (const k of kinds) {
      const { w } = FURNITURE[k];
      if (x + w > L - 40 || FURNITURE[k].h + 300 > depth) break;
      put(k, main, (x + w / 2) / L);
      x += w;
    }
    return out;
  }
  if (type === 'bathroom' || type === 'laundry' || type === 'wc') {
    // Chacun contre un mur, là où il tient : le mur principal d'abord, puis les autres
    for (const k of kinds) along(k);
    return out;
  }
  for (const k0 of kinds) {
    // Petite chambre (moins de 9 m², ou lit double qui ne tient pas) : lit simple. Seuil choisi par Voltaplan, pas
    // une exigence du RGIE.
    const k: FurnitureKind = k0 === 'bedDouble' && (polygonArea(sh.poly) < SMALL_BEDROOM || !fits('bedDouble', main)) ? 'bedSingle' : k0;
    if (k === 'coffeeTable') {
      if (out.length) put(k, main, 0.5, FURNITURE.sofa.h + 350);
      continue;
    }
    if (k === 'tvUnit') {
      const o = sh.opposite(main);
      if (fits(k, o)) put(k, o, 0.5);
      continue;
    }
    if (k === 'diningTable') {
      if (FURNITURE[k].w + 1200 <= L && FURNITURE[k].h + 1200 <= depth) add(k, sh.center, sh.alongAngle(main));
      continue;
    }
    if (k === 'wardrobe') {
      // Armoire sur un mur latéral, côté du mur principal
      const side = sh.isWall(main + 1) ? (main + 1) % sh.n : (main - 1 + sh.n) % sh.n;
      if (fits(k, side)) put(k, side, 0.12 + FURNITURE[k].w / 2 / sh.len(side));
      continue;
    }
    if (!(fits(k, main) && put(k, main, 0.5))) along(k);
  }
  return out;
}

/** Appareils et meubles habituellement uniques dans un logement : pas proposés d'office s'il y en a déjà un. */
const UNIQUE_APPLIANCES = new Set(['washingMachine', 'dryer', 'dishwasher', 'freezer']);
const UNIQUE_FURNITURE = new Set<FurnitureKind>(['washer']);

/** Éléments du kit et meubles uniques déjà présents ailleurs dans le projet (à décocher d'office). */
export function alreadyPresent(project: Project, kit: KitItem[]): { items: Set<string>; furniture: Set<FurnitureKind> } {
  const types = new Set<string>();
  const visit = (xs: ElNode[]) => {
    for (const x of xs) {
      if (x.kind === 'appliance') types.add(String(x.props.applianceType ?? ''));
      visit(x.children);
    }
  };
  visit(project.roots);
  visit(project.loose);
  const typeOf = (s: Spec): string | null => (s.kind === 'appliance' ? String(s.props?.applianceType ?? '') : (s.children ?? []).map(typeOf).find(Boolean) ?? null);
  const items = new Set(kit.filter((it) => { const ty = typeOf(it.spec); return !!ty && UNIQUE_APPLIANCES.has(ty) && types.has(ty); }).map((it) => it.key));
  const placed = new Set(project.plan.pages.flatMap((pg) => (pg.furniture ?? []).map((f) => f.kind)));
  const furniture = new Set([...UNIQUE_FURNITURE].filter((k) => placed.has(k)));
  return { items, furniture };
}

// ————— Placement des points —————

export interface EquipOptions {
  /** Clés des éléments du kit retenus (toutes par défaut). */
  items?: string[];
  /** Ajouter le mobilier type. */
  furniture?: boolean;
  /** Meubles retenus (ceux du type de pièce par défaut ; un meuble répété, comme le plan de travail, l'est en entier). */
  furnitureKinds?: FurnitureKind[];
  /** Éléments créés comme parties relevées (installation existante). */
  survey?: boolean;
}

export interface EquipResult {
  project: Project;
  /** Nombre de points ajoutés et de meubles posés. */
  points: number;
  furniture: number;
  /** Éléments ajoutés (non raccordés), par élément du kit. */
  added: { key: string; nodes: ElNode[] }[];
}

/** Pièce à équiper : nom (emplacement des éléments), type, contour. */
export interface RoomInput {
  name: string;
  type: RoomType;
  polygon: Pt[];
  /** Point de repère (nom de la pièce) : la porte la plus proche est la porte principale. */
  anchor?: Pt;
  wetRoom?: 'yes' | 'no';
  /** Pièce définie sur le plan (absent pour un simple nom de pièce) et ce qu'elle a déjà reçu. */
  id?: string;
  equipment?: RoomEquipment;
}

/** Éléments du kit d'un nom de pièce (vide si la pièce n'est pas reconnue). */
export function kitFor(text: string): KitItem[] {
  const type = roomTypeOf(text);
  return type ? ROOM_KITS[type] : [];
}

/** Prises doubles le long des murs : une par 3 m de mur environ, au moins le nombre du kit, au plus 8. */
const WALL_SOCKET_EVERY = 3000;

/** Portes à moins de cette distance l'une de l'autre : un seul point de commande (pas de va-et-vient entre elles). */
const SAME_CONTROL = 2000;
/** Hall : un point lumineux par 4 m de longueur environ, au plus 3 ; au plus 4 points de commande. */
const HALL_LIGHT_EVERY = 4000;
const MAX_LIGHTS = 3;
const MAX_CONTROLS = 4;

/** Points de commande d'un hall : ses portes, celles qui sont proches l'une de l'autre comptant pour une seule. */
function controlDoors(page: PlanPage, sh: Shape): PlanPage['openings'] {
  const out: PlanPage['openings'] = [];
  for (const o of roomDoors(page, sh, sh.center)) if (out.every((q) => dist(mid(q.a, q.b), mid(o.a, o.b)) >= SAME_CONTROL)) out.push(o);
  return out.slice(0, MAX_CONTROLS);
}

/** Longueur de la pièce : plus grand côté du rectangle qui l'entoure. */
function roomLength(polygon: Pt[]): number {
  const xs = polygon.map((q) => q.x);
  const ys = polygon.map((q) => q.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/**
 * Éclairage d'un hall d'après ses portes (page connue) : un interrupteur par point de commande (va-et-vient à partir
 * de deux portes éloignées, permutateur au-delà), et un point lumineux par 4 m de longueur. Suggestion, pas une
 * exigence du RGIE.
 */
function hallLighting(page: PlanPage, polygon: Pt[]): KitItem {
  const sh = new Shape(polygon, page.walls);
  const doors = controlDoors(page, sh).length;
  // Aucune porte dessinée : va-et-vient habituel (porte et mur opposé)
  if (!doors) return ROOM_KITS.hall.find((it) => it.key === 'twoWay')!;
  const controls = doors;
  const lights = Math.min(MAX_LIGHTS, Math.max(1, Math.round(roomLength(polygon) / HALL_LIGHT_EVERY)));
  const lamps: Spec[] = Array.from({ length: lights }, (_, k) => ({ kind: 'light', props: {}, slot: 'line', at: k }));
  if (controls === 1) {
    return { key: 'lightSwitch', qty: 1, spec: { kind: 'switch', props: { switchType: 'single' }, slot: 'doorAt', at: 0, children: lamps }, label: lights > 1 ? { key: 'kit.item.lightsSwitch', params: { lights } } : undefined };
  }
  // Va-et-vient aux deux bouts, permutateur(s) entre eux ; les luminaires derrière le dernier interrupteur
  let spec: Spec = { kind: 'switch', props: { switchType: 'twoWay' }, slot: 'doorAt', at: controls - 1, children: lamps };
  for (let k = controls - 2; k >= 0; k--) spec = { kind: 'switch', props: { switchType: k === 0 ? 'twoWay' : 'intermediate' }, slot: 'doorAt', at: k, children: [spec] };
  const label: KitItem['label'] = controls > 2 ? { key: 'kit.item.multiWay', params: { lights, n: controls } } : lights > 1 ? { key: 'kit.item.lightsTwoWay', params: { lights } } : undefined;
  return { key: 'twoWay', qty: 1, spec, label };
}

/**
 * Kit d'une pièce de contour connu : nombre de prises doubles le long des murs selon le périmètre ; pour un hall,
 * éclairage selon ses portes et sa longueur (page connue).
 */
export function kitForRoom(type: RoomType, polygon: Pt[], page?: PlanPage): KitItem[] {
  const per = polygon.length >= 3 ? perimeter(polygon) : 0;
  return ROOM_KITS[type].map((it) =>
    it.key === 'socketDouble'
      ? { ...it, qty: Math.min(8, Math.max(it.qty, Math.round(per / WALL_SOCKET_EVERY))) }
      : type === 'hall' && it.key === 'twoWay' && page && polygon.length >= 3
        ? hallLighting(page, polygon)
        : it,
  );
}

/** Pièce désignée par le texte `labelIndex` : rectangle intérieur autour du texte (ancien mode, sans contour). */
export function labelRoom(page: PlanPage, labelIndex: number): RoomInput | null {
  const label = page.labels[labelIndex];
  const type = label ? roomTypeOf(label.text) : null;
  if (!label || !type) return null;
  return { name: label.text.trim(), type, polygon: rectPolygon(roomBounds(page, label.pos)), anchor: label.pos };
}

/** Ajoute à la page l'équipement type de la pièce nommée par le texte `labelIndex`. */
export function equipRoom(project: Project, pageIndex: number, labelIndex: number, opts: EquipOptions = {}): EquipResult {
  const page = project.plan.pages[pageIndex];
  const room = page ? labelRoom(page, labelIndex) : null;
  if (!room) return { project, points: 0, furniture: 0, added: [] };
  return equipRoomShape(project, pageIndex, room, opts);
}

const WET_KINDS = new Set<NodeKind>(['socket', 'switch', 'light', 'appliance']);

/** Ajoute à la page l'équipement type d'une pièce de contour connu. Les éléments ajoutés sont non raccordés. */
export function equipRoomShape(project: Project, pageIndex: number, room: RoomInput, opts: EquipOptions = {}): EquipResult {
  const page = project.plan.pages[pageIndex];
  if (!page || room.polygon.length < 3) return { project, points: 0, furniture: 0, added: [] };
  const type = room.type;
  const name = room.name.trim();
  const sh = new Shape(room.polygon, page.walls);
  const center = sh.center;
  const anchor = room.anchor ?? center;
  const doors = roomDoors(page, sh, anchor);
  const doorSide = doors.length ? sh.sideOf(mid(doors[0].a, doors[0].b)) : null;
  const facing = doorSide !== null ? sh.opposite(doorSide) : sh.top();
  // Mur principal : un vrai mur (en face de la porte si possible, sinon le plus long)
  const main = sh.isWall(facing) ? facing : (sh.longestWall(doorSide) >= 0 ? sh.longestWall(doorSide) : facing);

  // Mobilier : nouveau, ou déjà présent dans la pièce (lit, plan de travail, lavabo servent de repères)
  // Débattement des portes : à laisser libre (une baie coulissante, seulement son passage)
  const swings = doors.map((o) => {
    // Côté intérieur de la pièce, sur la largeur de la porte
    const len = dist(o.a, o.b) || 1;
    const m = o.kind === 'slidingDoor' ? 300 : len;
    let n = { x: -(o.b.y - o.a.y) / len, y: (o.b.x - o.a.x) / len };
    const c = mid(o.a, o.b);
    if ((center.x - c.x) * n.x + (center.y - c.y) * n.y < 0) n = { x: -n.x, y: -n.y };
    return boxOf([o.a, o.b, { x: o.a.x + n.x * m, y: o.a.y + n.y * m }, { x: o.b.x + n.x * m, y: o.b.y + n.y * m }]);
  });
  const presentHere = (page.furniture ?? []).filter((f) => sh.inside(f.center));
  const wanted = opts.furnitureKinds ? (ROOM_FURNITURE[type] ?? []).filter((k) => opts.furnitureKinds!.includes(k)).concat(opts.furnitureKinds.filter((k) => !(ROOM_FURNITURE[type] ?? []).includes(k))) : undefined;
  const newFurniture = opts.furniture ? placeFurniture(type, sh, main, wanted, swings, presentHere) : [];
  const allFurniture = [...(page.furniture ?? []).filter((f) => sh.inside(f.center)), ...newFurniture];
  const find = (...kinds: string[]) => allFurniture.find((f) => kinds.includes(f.kind));

  // Positions déjà prises (points existants de la page + ceux qu'on ajoute)
  const taken: Pt[] = page.symbols.map((s) => s.pos);
  const free = (p: Pt) => taken.every((q) => dist(p, q) > 250);
  // Prises et points le long des murs : pas dans une ouverture (porte, porte de garage, fenêtre), ni juste à côté
  const openings = page.openings.filter((o) => o.kind !== 'stairs' && sh.inside(mid(o.a, o.b), (o.width ?? 300) + 150));
  const avoidDoors = (p: Pt) => openings.every((o) => dist(p, mid(o.a, o.b)) > dist(o.a, o.b) / 2 + 300);
  const take = (p: Pt): Pt => {
    const q = { x: Math.round(p.x), y: Math.round(p.y) };
    taken.push(q);
    return q;
  };

  // Prises le long des murs : on fait le tour de la pièce depuis la porte, positions régulières
  // Interrupteur : contre un vrai mur (ramené sur le plus proche s'il tombe sur une limite tracée)
  const onWall = (p: Pt): Pt => {
    const i = sh.sideOf(p);
    const e = sh.edge(i);
    const f = ((p.x - e.a.x) * e.u.x + (p.y - e.a.y) * e.u.y) / e.len;
    return sh.backedAt(i, f) ? p : sh.toWall(p, 120);
  };
  const wallQueue: Pt[] = [];
  let steps = 0;
  const fillWall = (count: number) => {
    wallQueue.length = 0;
    // Le long des vrais murs seulement (une limite tracée entre deux espaces ne reçoit pas de prise)
    const per = Array.from({ length: sh.n }, (_, i) => (sh.isWall(i) ? sh.len(i) : 0));
    const total = per.reduce((a, c) => a + c, 0);
    const start = doorSide ?? 0;
    for (let i = 0; i < count; i++) {
      let d = ((i + 0.5) / count) * total;
      for (let k = 0; k < sh.n; k++) {
        const s = (start + k) % sh.n;
        const len = per[s];
        if (len > 0 && d <= len) {
          if (sh.backedAt(s, d / len)) wallQueue.push(sh.clampIn(sh.onSide(s, d / len, 120), 120));
          break;
        }
        d -= len;
      }
    }
    // Ordre : un sur trois d'abord pour bien répartir, puis le reste
    const spread = [...wallQueue.filter((_, i) => i % 3 === 1), ...wallQueue.filter((_, i) => i % 3 !== 1)];
    wallQueue.splice(0, wallQueue.length, ...spread);
  };
  const wallSlot = (n: number): Pt => {
    if (!steps) fillWall((steps = Math.max(8, n * 3)));
    let i = wallQueue.findIndex((p) => free(p) && avoidDoors(p));
    // Plus de place libre : positions plus serrées le long des murs, puis à côté d'une porte, puis dans la pièce
    while (i < 0 && steps < 512) {
      fillWall((steps *= 2));
      i = wallQueue.findIndex((p) => free(p) && avoidDoors(p));
    }
    if (i < 0) i = wallQueue.findIndex(free);
    if (i >= 0) return wallQueue.splice(i, 1)[0];
    // Murs entièrement occupés : une place libre dans la pièce, à la même distance des autres points
    const xs = sh.poly.map((q) => q.x);
    const ys = sh.poly.map((q) => q.y);
    for (let y = Math.min(...ys) + 150; y < Math.max(...ys); y += 150)
      for (let x = Math.min(...xs) + 150; x < Math.max(...xs); x += 150) {
        const q = { x, y };
        if (sh.contains(q, 120) && free(q)) return q;
      }
    return sh.clampIn({ x: center.x + taken.length * 100, y: center.y }, 120);
  };

  const bed = find('bedDouble', 'bedSingle');
  const bedsides: Pt[] = [];
  if (bed) {
    const rad = (bed.angle * Math.PI) / 180;
    const ux = { x: Math.cos(rad), y: Math.sin(rad) };
    const back = { x: Math.sin(rad), y: -Math.cos(rad) }; // −y local
    for (const sgn of [-1, 1]) {
      const p = {
        x: bed.center.x + back.x * (bed.h / 2 - 100) + ux.x * sgn * (bed.w / 2 + 250),
        y: bed.center.y + back.y * (bed.h / 2 - 100) + ux.y * sgn * (bed.w / 2 + 250),
      };
      bedsides.push(sh.clampIn(p, 120));
    }
  }
  const counterRow = allFurniture.filter((f) => ['counter', 'sink', 'hob'].includes(f.kind));
  const counterSlots: Pt[] = counterRow.map((f) => {
    const rad = (f.angle * Math.PI) / 180;
    const back = { x: Math.sin(rad), y: -Math.cos(rad) };
    return sh.clampIn({ x: f.center.x + back.x * (f.h / 2 - 80), y: f.center.y + back.y * (f.h / 2 - 80) }, 100);
  });
  // Cuisinière et hotte : de part et d'autre de la taque
  const hob = find('hob');
  const hobSlots: Pt[] = [];
  if (hob) {
    const rad = (hob.angle * Math.PI) / 180;
    const ux = { x: Math.cos(rad), y: Math.sin(rad) };
    const back = { x: Math.sin(rad), y: -Math.cos(rad) };
    for (const sgn of [-1, 1])
      hobSlots.push(sh.clampIn({ x: hob.center.x + back.x * (hob.h / 2 - 80) + ux.x * sgn * (hob.w / 2), y: hob.center.y + back.y * (hob.h / 2 - 80) + ux.y * sgn * (hob.w / 2) }, 100));
  }
  const basin = find('washbasin', 'doubleWashbasin');
  const mirrorSlots: Pt[] = [];
  if (basin) {
    const rad = (basin.angle * Math.PI) / 180;
    const ux = { x: Math.cos(rad), y: Math.sin(rad) };
    const back = { x: Math.sin(rad), y: -Math.cos(rad) };
    const base = { x: basin.center.x + back.x * (basin.h / 2 - 60), y: basin.center.y + back.y * (basin.h / 2 - 60) };
    mirrorSlots.push(sh.clampIn(base, 100), sh.clampIn({ x: base.x + ux.x * (basin.w / 2 + 200), y: base.y + ux.y * (basin.w / 2 + 200) }, 100));
  }
  let lights = 0;
  let firstSwitch: Pt | null = null;
  const ctrlDoors = controlDoors(page, sh);
  const len = room.polygon.length >= 3 ? roomLength(room.polygon) : 0;
  const xs = room.polygon.map((q) => q.x);
  const ys = room.polygon.map((q) => q.y);
  const axis = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? { x: 1, y: 0 } : { x: 0, y: 1 };
  let lineCount = 1;
  const slotPos = (s: Spec): Pt => {
    switch (s.slot) {
      case 'center': {
        const p = sh.clampIn({ x: center.x + lights * 600, y: center.y }, 300);
        lights++;
        return p;
      }
      case 'door': {
        const p = onWall(doors.length ? besideDoor(sh, doors[0]) : sh.clampIn(sh.onSide(sh.opposite(main), 0.1, 120), 120));
        firstSwitch = p;
        return free(p) ? p : wallSlot(1);
      }
      case 'doorAt': {
        const o = ctrlDoors[s.at ?? 0];
        const p = onWall(o ? besideDoor(sh, o) : sh.clampIn(sh.onSide(sh.opposite(main), 0.1, 120), 120));
        return free(p) ? p : wallSlot(1);
      }
      case 'line': {
        // Luminaires répartis sur la longueur de la pièce
        const n = Math.max(1, lineCount);
        const f = ((s.at ?? 0) + 0.5) / n - 0.5;
        return sh.clampIn({ x: center.x + axis.x * f * len, y: center.y + axis.y * f * len }, 300);
      }
      case 'door2': {
        if (doors[1]) return onWall(besideDoor(sh, doors[1]));
        const f: Pt = firstSwitch ?? sh.poly[0];
        // Mur opposé, à la même hauteur relative
        return onWall(sh.clampIn({ x: 2 * center.x - f.x, y: 2 * center.y - f.y }, 150));
      }
      case 'bedside':
        return bedsides.find(free) ?? wallSlot(1);
      case 'counter':
        return counterSlots.find(free) ?? wallSlot(1);
      case 'mirror':
        return mirrorSlots.find(free) ?? wallSlot(1);
      case 'hob':
        return hobSlots.find(free) ?? wallSlot(1);
      case 'furniture': {
        // Prise au mur, juste à côté du meuble de l'appareil (de part et d'autre, sinon derrière) ; le meuble est réservé
        const f = allFurniture.find((x) => ((s.near ?? []) as string[]).includes(x.kind) && !usedFurniture.has(x));
        nearFurniture = f ?? null;
        if (!f) return wallSlot(1);
        usedFurniture.add(f);
        const rad = (f.angle * Math.PI) / 180;
        const ux = { x: Math.cos(rad), y: Math.sin(rad) };
        const back = { x: Math.sin(rad), y: -Math.cos(rad) };
        const base = { x: f.center.x + back.x * (f.h / 2 - 80), y: f.center.y + back.y * (f.h / 2 - 80) };
        const spots = [1, -1, 0].map((sgn) => sh.clampIn({ x: base.x + ux.x * sgn * (f.w / 2 + 150), y: base.y + ux.y * sgn * (f.w / 2 + 150) }, 100));
        return spots.find((p) => free(p) && avoidDoors(p)) ?? spots.find(free) ?? wallSlot(1);
      }
      case 'onFurniture': {
        // L'appareil sur son meuble ; sans meuble, à côté de sa prise, vers l'intérieur de la pièce
        if (nearFurniture) return nearFurniture.center;
        const q = lastPos ?? center;
        const dx = center.x - q.x;
        const dy = center.y - q.y;
        const d = Math.hypot(dx, dy) || 1;
        return sh.clampIn({ x: q.x + (dx / d) * 450, y: q.y + (dy / d) * 450 }, 150);
      }
      default:
        return wallSlot(1);
    }
  };

  const chosen = kitForRoom(type, room.polygon, page).filter((it) => !opts.items || opts.items.includes(it.key));
  const usedFurniture = new Set<(typeof allFurniture)[number]>();
  let nearFurniture: (typeof allFurniture)[number] | null = null;
  let lastPos: Pt | null = null;
  const added: EquipResult['added'] = [];
  const symbols: PlanPage['symbols'] = [];
  const build = (s: Spec): ElNode => {
    const props = { ...(s.props ?? {}) };
    if (room.wetRoom && WET_KINDS.has(s.kind)) props.wetRoom = room.wetRoom;
    const n = createNode(s.kind, props, { survey: opts.survey });
    n.location = name;
    const pos = take(slotPos(s));
    lastPos = pos;
    // Luminaire au plafond : pas tourné vers un mur ; le reste (prises, interrupteurs, appliques) l'est
    symbols.push({ nodeId: n.id, pos, rotation: 0, autoRotate: s.slot !== 'center' });
    const line = (s.children ?? []).filter((c) => c.slot === 'line').length;
    if (line) lineCount = line;
    n.children = (s.children ?? []).map(build);
    return n;
  };
  for (const it of chosen) {
    const nodes: ElNode[] = [];
    for (let i = 0; i < it.qty; i++) nodes.push(build(it.spec));
    added.push({ key: it.key, nodes });
  }
  const roots = added.flatMap((a) => a.nodes);

  const pages = project.plan.pages.map((pg, i) =>
    i !== pageIndex ? pg : orientSymbols({ ...pg, symbols: [...pg.symbols, ...symbols], furniture: [...(pg.furniture ?? []), ...newFurniture] }),
  );
  return {
    project: { ...project, loose: [...project.loose, ...roots], plan: { ...project.plan, pages } },
    points: symbols.length,
    furniture: newFurniture.length,
    added,
  };
}

/** Points déjà présents dans la pièce (emplacement = nom de la pièce). */
export function pointsInRoom(project: Project, text: string): number {
  const key = text.trim().toLowerCase();
  let n = 0;
  const visit = (xs: ElNode[]) => {
    for (const x of xs) {
      if ((x.location ?? '').trim().toLowerCase() === key) n++;
      visit(x.children);
    }
  };
  visit(project.roots);
  visit(project.loose);
  return n;
}
