import { removeWithEmptyCircuit } from '../model/cleanup';
import { findNode, walk } from '../model/tree';
import type { PlanPage, Project, Pt } from '../model/types';
import { dist, hostWall, openingOnWall, reattachOpenings } from './geometry';
import { copyItem, copyNode, pasteClip, type GroupClip, type PlanClip, type PlanItemType } from './planClipboard';

export type { GroupClip };

/**
 * Sélection de plusieurs éléments du plan (Ctrl, Cmd ou Maj + clic, cadre) : éléments de l'installation posés sur la
 * page et éléments de dessin (murs, ouvertures, textes, meubles, images). Les pièces et le fond de plan n'en font pas
 * partie : l'intérieur d'une pièce sert de zone vide, pour tracer le cadre.
 */

export type GroupItemType = Exclude<PlanItemType, 'room'>;
export type PlanPick = { node: string } | { type: GroupItemType; index: number };

export const pickKey = (p: PlanPick) => ('node' in p ? 'n:' + p.node : p.type + ':' + p.index);
export const samePick = (a: PlanPick, b: PlanPick) => pickKey(a) === pickKey(b);

const KEY = { wall: 'walls', opening: 'openings', label: 'labels', image: 'images', furniture: 'furniture' } as const;

/** Ajoute l'élément à la sélection, ou l'en retire s'il y est déjà. */
export function togglePick(list: PlanPick[], p: PlanPick): PlanPick[] {
  return list.some((x) => samePick(x, p)) ? list.filter((x) => !samePick(x, p)) : [...list, p];
}

/** Ajoute des éléments sans doublon. */
export function addPicks(list: PlanPick[], more: PlanPick[]): PlanPick[] {
  const seen = new Set(list.map(pickKey));
  return [...list, ...more.filter((p) => !seen.has(pickKey(p)) && seen.add(pickKey(p)))];
}

/** Éléments encore présents sur la page (après une annulation, une suppression…). */
export function validPicks(page: PlanPage, picks: PlanPick[]): PlanPick[] {
  return picks.filter((p) =>
    'node' in p ? page.symbols.some((s) => s.nodeId === p.node) : p.index < ((page[KEY[p.type]] ?? []) as unknown[]).length && !(p.type === 'image' && page.images[p.index].background),
  );
}

/** Repère d'un élément : position du symbole, centre d'un meuble, milieu d'un mur… */
function pointsOf(page: PlanPage, p: PlanPick): Pt[] {
  if ('node' in p) {
    const s = page.symbols.find((x) => x.nodeId === p.node);
    return s ? [s.pos] : [];
  }
  switch (p.type) {
    case 'wall':
    case 'opening': {
      const x = (p.type === 'wall' ? page.walls : page.openings)[p.index];
      return x ? [x.a, x.b] : [];
    }
    case 'label': {
      const l = page.labels[p.index];
      return l ? [l.pos] : [];
    }
    case 'furniture': {
      const f = (page.furniture ?? [])[p.index];
      return f ? [f.center] : [];
    }
    case 'image': {
      const im = page.images[p.index];
      return im ? [im.center] : [];
    }
  }
}

/** Éléments entièrement dans le cadre a–b (un mur ou une ouverture : ses deux extrémités). */
export function picksInFrame(page: PlanPage, a: Pt, b: Pt): PlanPick[] {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  const inside = (q: Pt) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
  const all: PlanPick[] = [
    ...page.symbols.map((s) => ({ node: s.nodeId })),
    ...page.walls.map((_, index) => ({ type: 'wall' as const, index })),
    ...page.openings.map((_, index) => ({ type: 'opening' as const, index })),
    ...page.labels.map((_, index) => ({ type: 'label' as const, index })),
    ...(page.furniture ?? []).map((_, index) => ({ type: 'furniture' as const, index })),
    ...page.images.flatMap((im, index) => (im.background ? [] : [{ type: 'image' as const, index }])),
  ];
  return all.filter((p) => {
    const pts = pointsOf(page, p);
    return pts.length > 0 && pts.every(inside);
  });
}

/** Centre du groupe (milieu de l'encombrement de ses repères), arrondi au centimètre. */
export function groupCenter(page: PlanPage, picks: PlanPick[]): Pt {
  const pts = picks.flatMap((p) => pointsOf(page, p));
  if (!pts.length) return { x: 0, y: 0 };
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { x: Math.round((Math.min(...xs) + Math.max(...xs)) / 20) * 10, y: Math.round((Math.min(...ys) + Math.max(...ys)) / 20) * 10 };
}

/**
 * Applique une transformation des points au groupe. Les murs du groupe bougent entiers ; l'extrémité d'un autre mur
 * raccordée à un mur du groupe suit (comme au glisser d'un seul mur), les ouvertures d'un mur déplacé aussi. Une
 * ouverture du groupe dont le mur reste en place glisse le long de ce mur.
 */
function transformGroup(page: PlanPage, picks: PlanPick[], f: (q: Pt) => Pt, deg: number): PlanPage {
  const has = (type: GroupItemType, i: number) => picks.some((p) => !('node' in p) && p.type === type && p.index === i);
  const nodes = new Set(picks.flatMap((p) => ('node' in p ? [p.node] : [])));
  const r = (q: Pt): Pt => {
    const v = f(q);
    return { x: Math.round(v.x), y: Math.round(v.y) };
  };
  // Extrémités des murs du groupe : tout point de mur confondu avec l'une d'elles suit
  const ends = page.walls.flatMap((w, i) => (has('wall', i) ? [w.a, w.b] : []));
  const follows = (q: Pt) => ends.some((e) => dist(e, q) <= 1);
  const walls = page.walls.map((w, i) => (has('wall', i) ? { ...w, a: r(w.a), b: r(w.b) } : { ...w, a: follows(w.a) ? r(w.a) : w.a, b: follows(w.b) ? r(w.b) : w.b }));
  const moved = reattachOpenings(page, { ...page, walls });
  const openings = moved.openings.map((o, i) => {
    if (!has('opening', i)) return o;
    const before = page.openings[i];
    const wi = hostWall(page, before);
    // Mur déplacé lui aussi : l'ouverture l'a déjà suivi
    if (wi >= 0 && (o.a.x !== before.a.x || o.a.y !== before.a.y || o.b.x !== before.b.x || o.b.y !== before.b.y)) return o;
    if (wi < 0) return { ...o, a: r(before.a), b: r(before.b) }; // escalier ou ouverture sans mur : déplacée librement
    const mid = r({ x: (before.a.x + before.b.x) / 2, y: (before.a.y + before.b.y) / 2 });
    const n = openingOnWall(moved, wi, mid, dist(before.a, before.b));
    const keep = (before.b.x - before.a.x) * (n.b.x - n.a.x) + (before.b.y - before.a.y) * (n.b.y - n.a.y) >= 0;
    return { ...o, a: keep ? n.a : n.b, b: keep ? n.b : n.a };
  });
  return {
    ...moved,
    openings,
    symbols: page.symbols.map((s) =>
      nodes.has(s.nodeId) ? { ...s, pos: r(s.pos), ...(deg && !s.autoRotate ? { rotation: (((s.rotation + deg) % 360) + 360) % 360 } : {}) } : s,
    ),
    labels: page.labels.map((l, i) => (has('label', i) ? { ...l, pos: r(l.pos) } : l)),
    ...(page.furniture ? { furniture: page.furniture.map((x, i) => (has('furniture', i) ? { ...x, center: r(x.center), angle: (((x.angle + deg) % 360) + 360) % 360 } : x)) } : {}),
    images: page.images.map((im, i) => (has('image', i) ? { ...im, center: r(im.center), angle: (((im.angle + deg) % 360) + 360) % 360 } : im)),
  };
}

/** Déplace tout le groupe de `d`. */
export function translateGroup(page: PlanPage, picks: PlanPick[], d: Pt): PlanPage {
  if (!d.x && !d.y) return page;
  return transformGroup(page, picks, (q) => ({ x: q.x + d.x, y: q.y + d.y }), 0);
}

/** Tourne tout le groupe de `deg` degrés (sens horaire à l'écran) autour de son centre. */
export function rotateGroup(page: PlanPage, picks: PlanPick[], deg: number): PlanPage {
  const c = groupCenter(page, picks);
  const a = (deg * Math.PI) / 180;
  const cos = Math.round(Math.cos(a) * 1e9) / 1e9;
  const sin = Math.round(Math.sin(a) * 1e9) / 1e9;
  return transformGroup(page, picks, (q) => ({ x: c.x + (q.x - c.x) * cos - (q.y - c.y) * sin, y: c.y + (q.x - c.x) * sin + (q.y - c.y) * cos }), deg);
}

/** Indices des murs du groupe. */
export function groupWalls(picks: PlanPick[]): number[] {
  return picks.flatMap((p) => (!('node' in p) && p.type === 'wall' ? [p.index] : []));
}

/** Même épaisseur (mm) pour tous les murs du groupe ; les autres éléments ne changent pas. */
export function setGroupWallThickness(page: PlanPage, picks: PlanPick[], mm: number): PlanPage {
  const set = new Set(groupWalls(picks));
  if (!set.size || !(mm > 0)) return page;
  return { ...page, walls: page.walls.map((w, i) => (set.has(i) ? { ...w, thickness: mm } : w)) };
}

/** Retire le groupe du plan : éléments de dessin effacés, éléments de l'installation supprimés (avec leur circuit vidé). */
export function deleteGroup(project: Project, pageIndex: number, picks: PlanPick[]): Project {
  const drop = (type: GroupItemType) => new Set(picks.flatMap((p) => (!('node' in p) && p.type === type ? [p.index] : [])));
  const pages = project.plan.pages.map((pg, i) => {
    if (i !== pageIndex) return pg;
    const next = { ...pg };
    for (const type of Object.keys(KEY) as GroupItemType[]) {
      const gone = drop(type);
      const key = KEY[type];
      if (gone.size && pg[key]) (next as Record<string, unknown>)[key] = (pg[key] as unknown[]).filter((_, k) => !gone.has(k));
    }
    return next;
  });
  let next: Project = { ...project, plan: { ...project.plan, pages } };
  for (const p of picks) if ('node' in p && (findNode(next.roots, p.node) || findNode(next.loose, p.node))) next = removeWithEmptyCircuit(next, p.node);
  return next;
}

/** Retire du plan les symboles du groupe (les éléments restent dans l'installation). */
export function unplaceGroup(page: PlanPage, picks: PlanPick[]): PlanPage {
  const nodes = new Set(picks.flatMap((p) => ('node' in p ? [p.node] : [])));
  return { ...page, symbols: page.symbols.filter((s) => !nodes.has(s.nodeId)) };
}

/**
 * Copie du groupe. Un élément déjà copié avec un autre (un point lumineux sous son interrupteur, par ex.) n'est pas
 * copié une seconde fois.
 */
export function copyGroup(project: Project, pageIndex: number, picks: PlanPick[]): GroupClip | null {
  const page = project.plan.pages[pageIndex];
  if (!page) return null;
  const parts: PlanClip[] = [];
  const covered = new Set<string>();
  const nodeIds = picks.flatMap((p) => ('node' in p ? [p.node] : []));
  // Les éléments les plus hauts dans l'arborescence d'abord : leurs descendants sont copiés avec eux
  const depth = new Map([...walk(project.roots), ...walk(project.loose)].map((x) => [x.node.id, x.depth] as const));
  for (const id of [...nodeIds].sort((a, b) => (depth.get(a) ?? 0) - (depth.get(b) ?? 0))) {
    if (covered.has(id)) continue;
    const c = copyNode(project, pageIndex, id);
    if (!c || c.kind !== 'node') continue;
    for (const x of walk([c.node])) covered.add(x.node.id);
    parts.push(c);
  }
  for (const p of picks) {
    if ('node' in p) continue;
    const c = copyItem(page, p.type, p.index);
    if (c) parts.push(c);
  }
  if (!parts.length) return null;
  return { kind: 'group', parts, anchor: groupCenter(page, picks) };
}

/** Colle le groupe, son centre au point `at` ; rend aussi la sélection des copies. */
export function pasteGroup(project: Project, pageIndex: number, c: GroupClip, at: Pt): { project: Project; picks: PlanPick[] } {
  const d = { x: at.x - c.anchor.x, y: at.y - c.anchor.y };
  let next = project;
  const picks: PlanPick[] = [];
  for (const part of c.parts) {
    const r = pasteClip(next, pageIndex, part, { x: part.anchor.x + d.x, y: part.anchor.y + d.y });
    next = r.project;
    if (r.nodeId) picks.push({ node: r.nodeId });
    if (r.item && r.item.type !== 'room') picks.push({ type: r.item.type, index: r.item.index });
  }
  return { project: next, picks };
}
