/**
 * Raccorder un élément existant sous un autre (ex. le second interrupteur d'un va-et-vient sous le premier, la lampe
 * sous le second) : l'élément et tout ce qui est en dessous changent de place dans l'arborescence, sans rien perdre
 * (propriétés, symbole sur le plan, place dans le tableau gardent le même identifiant).
 */
import type { ElNode, Project } from './types';
import { ALLOWED_CHILDREN } from './schema';
import { findNode, findParent, insertChild, removeNode, walk } from './tree';

export type AttachError = 'missing' | 'self' | 'descendant' | 'already' | 'notAllowed';

export type AttachResult = { project: Project; error?: undefined } | { error: AttachError; project?: undefined };

/**
 * Déplace l'élément `id` sous `targetId`. Sous une protection, un élément de ligne (prise, interrupteur, point
 * lumineux…) va sur le câble du circuit, comme à l'ajout ; `makeCable` crée ce câble s'il n'y en a pas.
 */
export function attachUnder(p: Project, id: string, targetId: string, makeCable: () => ElNode): AttachResult {
  const node = findNode(p.roots, id) ?? findNode(p.loose, id);
  const target = findNode(p.roots, targetId) ?? findNode(p.loose, targetId);
  if (!node || !target) return { error: 'missing' };
  if (id === targetId) return { error: 'self' };
  // Sous un de ses propres descendants : l'élément disparaîtrait de l'arborescence
  for (const { node: d } of walk(node.children)) if (d.id === targetId) return { error: 'descendant' };
  const parentOf = (n: string) => findParent(p.roots, n) ?? findParent(p.loose, n);
  const onLine = target.kind === 'protection' && !ALLOWED_CHILDREN.protection.includes(node.kind) && ALLOWED_CHILDREN.cable.includes(node.kind);
  if (!onLine && !ALLOWED_CHILDREN[target.kind].includes(node.kind)) return { error: 'notAllowed' };
  const cable = onLine ? target.children.find((c) => c.kind === 'cable') : undefined;
  const current = parentOf(id)?.id;
  if (current === (onLine ? cable?.id : targetId) && current !== undefined) return { error: 'already' };

  const roots = removeNode(p.roots, id);
  const loose = removeNode(p.loose, id);
  // Sur le câble du circuit, sinon directement sous la cible (dans l'installation ou parmi les éléments non raccordés)
  const [pid, child] = onLine && cable ? [cable.id, node] : onLine ? [targetId, { ...makeCable(), children: [node] }] : [targetId, node];
  const next: Project = findNode(roots, pid) ? { ...p, roots: insertChild(roots, pid, child), loose } : { ...p, roots, loose: insertChild(loose, pid, child) };
  return { project: next };
}
