import { ancestors, findParent } from '../model/tree';
import type { ElNode, NodeKind, PlanPage, Project, Pt } from '../model/types';
import { SOCKETS_PER_CIRCUIT_MAX } from '../regulations/be/values';

/**
 * Choix « Automatique » à l'ajout d'un élément sur le plan : le circuit de l'élément de même sorte posé le plus
 * près, et la place dans ce circuit qui garde l'enchaînement le plus court (la nouvelle prise s'insère à côté de la
 * prise la plus proche, avant ou après selon le trajet). Un circuit de prises déjà à 8 socles (RGIE 5.3.5.2 b) est
 * écarté ; le contrôle RGIE reste fait ensuite sur le résultat.
 */

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const count = (n: ElNode, kind: NodeKind): number => n.children.reduce((s, c) => s + (c.kind === kind ? 1 : 0) + count(c, kind), 0);

export interface AutoPlace {
  parentId: string;
  index: number;
}

export function autoPlace(project: Project, page: PlanPage, kind: NodeKind, pos: Pt, allowed: Set<string>): AutoPlace | null {
  const at = new Map(page.symbols.map((s) => [s.nodeId, s.pos]));
  let best: { d: number; parent: ElNode; index: number } | null = null;
  for (const s of page.symbols) {
    const d = dist(s.pos, pos);
    if (best && d >= best.d) continue;
    const parent = findParent(project.roots, s.nodeId);
    if (!parent || !allowed.has(parent.id)) continue;
    const index = parent.children.findIndex((c) => c.id === s.nodeId);
    if (parent.children[index]?.kind !== kind) continue;
    if (kind === 'socket') {
      const circuit = [parent, ...ancestors(project.roots, parent.id).reverse()].find((a) => a.kind === 'protection');
      if (circuit && count(circuit, 'socket') >= SOCKETS_PER_CIRCUIT_MAX.value) continue;
    }
    best = { d, parent, index };
  }
  if (!best) return null;
  // Avant ou après l'élément le plus proche : ce qui allonge le moins le trajet entre ses voisins posés
  const sib = best.parent.children;
  const here = at.get(sib[best.index].id)!;
  const prev = best.index > 0 ? at.get(sib[best.index - 1].id) : undefined;
  const next = at.get(sib[best.index + 1]?.id ?? '');
  const before = prev ? dist(prev, pos) + dist(pos, here) - dist(prev, here) : Infinity;
  const after = next ? dist(here, pos) + dist(pos, next) - dist(here, next) : dist(here, pos);
  return { parentId: best.parent.id, index: before < after ? best.index : best.index + 1 };
}
