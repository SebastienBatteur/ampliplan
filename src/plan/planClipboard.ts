import { copyProvenance } from '../assist/apply';
import { cloneWithNewIds, findNode, findParent, insertChild, uid, walk } from '../model/tree';
import type { ElNode, PlanPage, Project, Pt } from '../model/types';

/**
 * Presse-papiers du plan (dans l'application, pas celui du système) : un élément de l'installation posé sur le plan
 * (avec ce qu'il commande ou alimente), ou un élément de dessin (mur, ouverture, texte, meuble, pièce, image).
 * Coller crée une copie à l'endroit voulu : nouveaux identifiants, même place dans l'unifilaire que l'original.
 */

export type PlanItemType = 'wall' | 'opening' | 'label' | 'image' | 'furniture' | 'room';

export type PlanClip =
  | { kind: 'node'; node: ElNode; parentId: string | null; symbols: PlanPage['symbols']; anchor: Pt }
  | { kind: 'item'; type: PlanItemType; item: unknown; anchor: Pt };

/** Plusieurs éléments copiés ensemble (sélection multiple, src/plan/planGroup.ts), collés autour de `anchor`. */
export type GroupClip = { kind: 'group'; parts: PlanClip[]; anchor: Pt };

let clip: PlanClip | GroupClip | null = null;
export const getPlanClip = () => clip;
export const setPlanClip = (c: PlanClip | GroupClip | null) => {
  clip = c;
};

const KEY = { wall: 'walls', opening: 'openings', label: 'labels', image: 'images', furniture: 'furniture', room: 'rooms' } as const;
const shift = (q: Pt, d: Pt): Pt => ({ x: Math.round(q.x + d.x), y: Math.round(q.y + d.y) });

/** Copie d'un élément de l'installation et de ses symboles sur la page (null s'il n'y est pas posé). */
export function copyNode(project: Project, pageIndex: number, id: string): PlanClip | null {
  const node = findNode(project.roots, id) ?? findNode(project.loose, id);
  const page = project.plan.pages[pageIndex];
  const sym = page?.symbols.find((s) => s.nodeId === id);
  if (!node || !sym) return null;
  const ids = new Set([...walk([node])].map((x) => x.node.id));
  const parent = findParent(project.roots, id) ?? findParent(project.loose, id);
  return { kind: 'node', node: structuredClone(node), parentId: parent?.id ?? null, symbols: page.symbols.filter((s) => ids.has(s.nodeId)).map((s) => ({ ...s })), anchor: sym.pos };
}

/** Repère d'un élément de dessin : là où on le colle. */
function anchorOf(type: PlanItemType, item: Record<string, unknown>): Pt {
  switch (type) {
    case 'wall':
    case 'opening': {
      const a = item.a as Pt;
      const b = item.b as Pt;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
    case 'label':
      return item.pos as Pt;
    case 'room': {
      const poly = item.polygon as Pt[];
      return { x: poly.reduce((s, q) => s + q.x, 0) / poly.length, y: poly.reduce((s, q) => s + q.y, 0) / poly.length };
    }
    default:
      return item.center as Pt;
  }
}

/** Copie d'un élément de dessin de la page. */
export function copyItem(page: PlanPage, type: PlanItemType, index: number): PlanClip | null {
  const item = (page[KEY[type]] ?? [])[index] as Record<string, unknown> | undefined;
  if (!item) return null;
  return { kind: 'item', type, item: structuredClone(item), anchor: anchorOf(type, item) };
}

/** Élément de dessin déplacé de `d`, avec un nouvel identifiant s'il en a un. */
function moved(type: PlanItemType, item: Record<string, unknown>, d: Pt): Record<string, unknown> {
  switch (type) {
    case 'wall':
    case 'opening':
      return { ...item, a: shift(item.a as Pt, d), b: shift(item.b as Pt, d) };
    case 'label':
      return { ...item, id: uid(), pos: shift(item.pos as Pt, d) };
    case 'room': {
      // La copie d'une pièce ne reprend pas ce qui a été ajouté à l'original
      const { equipment: _eq, ...rest } = item;
      void _eq;
      return { ...rest, id: uid(), polygon: (item.polygon as Pt[]).map((q) => shift(q, d)) };
    }
    case 'furniture':
      return { ...item, id: uid(), center: shift(item.center as Pt, d) };
    default:
      return { ...item, center: shift(item.center as Pt, d) };
  }
}

export interface PasteResult {
  project: Project;
  /** Ce qui vient d'être collé, à sélectionner. */
  nodeId?: string;
  item?: { type: PlanItemType; index: number };
}

/** Colle le presse-papiers sur la page, son repère au point `at`. */
export function pasteClip(project: Project, pageIndex: number, c: PlanClip, at: Pt): PasteResult {
  const d = { x: at.x - c.anchor.x, y: at.y - c.anchor.y };
  const pages = project.plan.pages;
  const page = pages[pageIndex];
  if (!page) return { project };
  if (c.kind === 'item') {
    const key = KEY[c.type];
    const list = [...((page[key] ?? []) as unknown[]), moved(c.type, c.item as Record<string, unknown>, d)];
    const index = list.length - 1;
    return { project: { ...project, plan: { ...project.plan, pages: pages.map((pg, i) => (i === pageIndex ? { ...pg, [key]: list } : pg)) } }, item: { type: c.type, index } };
  }
  const ids = new Map<string, string>();
  const copy = cloneWithNewIds(c.node, ids);
  // Même place dans l'unifilaire que l'original (même circuit), sinon non raccordé
  let roots = project.roots;
  let loose = project.loose;
  if (c.parentId && findNode(roots, c.parentId)) roots = insertChild(roots, c.parentId, copy);
  else if (c.parentId && findNode(loose, c.parentId)) loose = insertChild(loose, c.parentId, copy);
  else loose = [...loose, copy];
  const symbols = c.symbols.filter((s) => ids.has(s.nodeId)).map((s) => ({ ...s, nodeId: ids.get(s.nodeId)!, pos: shift(s.pos, d) }));
  const next: Project = { ...project, roots, loose, plan: { ...project.plan, pages: pages.map((pg, i) => (i === pageIndex ? { ...pg, symbols: [...pg.symbols, ...symbols] } : pg)) } };
  return { project: copyProvenance(next, ids), nodeId: copy.id };
}
