import type { ElNode, Project, Room, RoomEquipment } from '../model/types';
import { removeNode, walk } from '../model/tree';
import { pruneReferences } from '../model/integrity';
import { pointInPolygon } from './roomZone';

/**
 * Suivi de ce que « Équiper la pièce » a ajouté à une pièce : éléments par clé de l'équipement type, meubles, et
 * circuits créés pour les raccorder. Sert à enregistrer un changement d'équipement (cocher, décocher) et à retirer,
 * avec la pièce, ce qui y est encore.
 */

const allIds = (p: Project) => new Set([...walk(p.roots), ...walk(p.loose)].map((x) => x.node.id));

/** Ids de tous les éléments du projet et des meubles de la page (avant un ajout). */
export function snapshotIds(p: Project, pageIndex: number): { nodes: Set<string>; furniture: Set<string> } {
  return { nodes: allIds(p), furniture: new Set((p.plan.pages[pageIndex]?.furniture ?? []).map((f) => f.id)) };
}

/** Équipement enregistré après un ajout : ce qui a été ajouté depuis `before`, joint à l'équipement existant. */
export function recordEquipment(
  prev: RoomEquipment | undefined,
  before: { nodes: Set<string>; furniture: Set<string> },
  after: Project,
  pageIndex: number,
  added: { key: string; nodes: ElNode[] }[],
): RoomEquipment {
  const items = new Map((prev?.items ?? []).map((i) => [i.key, [...i.nodes]]));
  const inItems = new Set<string>();
  for (const a of added) {
    items.set(a.key, [...(items.get(a.key) ?? []), ...a.nodes.map((n) => n.id)]);
    for (const n of a.nodes) for (const x of walk([n])) inItems.add(x.node.id);
  }
  const created = [...allIds(after)].filter((id) => !before.nodes.has(id) && !inItems.has(id));
  const furniture = (after.plan.pages[pageIndex]?.furniture ?? []).map((f) => f.id).filter((id) => !before.furniture.has(id));
  return {
    items: [...items].map(([key, nodes]) => ({ key, nodes })),
    furniture: [...(prev?.furniture ?? []), ...furniture],
    created: [...(prev?.created ?? []), ...created],
  };
}

/** Clés de l'équipement dont au moins un élément existe encore. */
export function liveKeys(p: Project, eq: RoomEquipment | undefined): Set<string> {
  if (!eq) return new Set();
  const ids = allIds(p);
  return new Set(eq.items.filter((i) => i.nodes.some((id) => ids.has(id))).map((i) => i.key));
}

/** Meubles ajoutés encore sur la page. */
export function liveFurniture(p: Project, pageIndex: number, eq: RoomEquipment | undefined): boolean {
  const ids = new Set((p.plan.pages[pageIndex]?.furniture ?? []).map((f) => f.id));
  return !!eq?.furniture.some((id) => ids.has(id));
}

/**
 * Retire les éléments ajoutés pour les clés données (et les meubles si demandé), seulement s'ils sont encore dans la
 * pièce : symbole posé sur la page dans le contour (un élément déplacé ailleurs ou retiré du plan reste). Les circuits
 * créés pour eux sont retirés quand il n'y reste rien d'autre. Renvoie le projet et l'équipement restant.
 */
export function removeEquipment(p: Project, pageIndex: number, room: Room, keys: Set<string> | 'all', furniture: boolean): { project: Project; equipment: RoomEquipment | undefined } {
  const eq = room.equipment;
  if (!eq) return { project: p, equipment: undefined };
  const page = p.plan.pages[pageIndex];
  const pos = new Map(page.symbols.map((s) => [s.nodeId, s.pos]));
  const inside = (n: ElNode) => {
    const q = pos.get(n.id);
    return !!q && pointInPolygon(q, room.polygon);
  };
  const byId = new Map([...walk(p.roots), ...walk(p.loose)].map((x) => [x.node.id, x.node]));
  const drop = new Set<string>();
  const items: RoomEquipment['items'] = [];
  for (const it of eq.items) {
    if (keys !== 'all' && !keys.has(it.key)) {
      items.push(it);
      continue;
    }
    const keep = it.nodes.filter((id) => {
      const n = byId.get(id);
      if (!n) return false;
      if (inside(n)) {
        drop.add(id);
        return false;
      }
      return true;
    });
    if (keep.length) items.push({ key: it.key, nodes: keep });
  }
  let roots = p.roots;
  let loose = p.loose;
  // Un élément déplacé hors de la pièce reste, même s'il dépend d'un élément retiré (luminaire sorti de la pièce,
  // interrupteur resté dedans) : il devient non raccordé
  const kept: ElNode[] = [];
  const keepOutside = (n: ElNode) => {
    for (const c of n.children) {
      if (pos.has(c.id) && !inside(c)) kept.push(c);
      else keepOutside(c);
    }
  };
  for (const id of drop) {
    const n = byId.get(id);
    if (n) keepOutside(n);
  }
  for (const k of kept) {
    roots = removeNode(roots, k.id);
    loose = removeNode(loose, k.id);
  }
  for (const id of drop) {
    roots = removeNode(roots, id);
    loose = removeNode(loose, id);
  }
  loose = [...loose, ...kept];
  // Circuits créés pour l'équipement : retirés s'ils ne contiennent plus que d'autres éléments créés
  const created = new Set(eq.created);
  let removed = true;
  const left = new Set(created);
  while (removed) {
    removed = false;
    for (const x of [...walk(roots), ...walk(loose)]) {
      if (!left.has(x.node.id)) continue;
      const rest = [...walk(x.node.children)].some((y) => !created.has(y.node.id));
      if (!rest) {
        roots = removeNode(roots, x.node.id);
        loose = removeNode(loose, x.node.id);
        left.delete(x.node.id);
        removed = true;
        break;
      }
    }
  }
  const stillThere = new Set([...walk(roots), ...walk(loose)].map((x) => x.node.id));
  const furnIds = new Set(eq.furniture);
  const goneFurn = new Set(furniture ? (page.furniture ?? []).filter((f) => furnIds.has(f.id) && pointInPolygon(f.center, room.polygon)).map((f) => f.id) : []);
  const pages = p.plan.pages.map((pg, i) => (i === pageIndex && goneFurn.size ? { ...pg, furniture: (pg.furniture ?? []).filter((f) => !goneFurn.has(f.id)) } : pg));
  const project = pruneReferences({ ...p, roots, loose, plan: { ...p.plan, pages } });
  const equipment: RoomEquipment = {
    items,
    furniture: eq.furniture.filter((id) => !goneFurn.has(id)),
    created: eq.created.filter((id) => stillThere.has(id)),
  };
  return { project, equipment };
}
