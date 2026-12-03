import type { ElNode, Project } from './types';
import { ancestors, removeNode, walk } from './tree';
import { pruneReferences } from './integrity';
import { isSurveyPart } from '../rules';

/**
 * Circuits vides : disjoncteur (ou fusible, disjoncteur différentiel) sans rien d'alimenté en dessous, au plus des
 * canalisations sans élément, laissé par exemple après la suppression de ses prises. Un interrupteur différentiel
 * de tête de groupe n'est pas un circuit : il reste. Une partie existante relevée reste telle quelle (un disjoncteur
 * de réserve y est bien présent).
 */
export function emptyCircuits(project: Project): ElNode[] {
  const out: ElNode[] = [];
  for (const { node } of walk(project.roots)) {
    if (node.kind !== 'protection' || node.props.device === 'rcd') continue;
    if (![...walk(node.children)].every((x) => x.node.kind === 'cable')) continue;
    if (isSurveyPart(project, [...ancestors(project.roots, node.id), node])) continue;
    out.push(node);
  }
  return out;
}

/** Retire les circuits vides et tout ce qui y renvoie (symboles, tracés). */
export function removeEmptyCircuits(project: Project): Project {
  let roots = project.roots;
  for (const n of emptyCircuits(project)) roots = removeNode(roots, n.id);
  return pruneReferences({ ...project, roots });
}

/**
 * Supprime un élément ; si c'était le dernier point alimenté de son circuit, le disjoncteur et son câble partent avec
 * lui (même étape d'annulation). Pas dans une partie existante relevée, ni pour un différentiel.
 */
export function removeWithEmptyCircuit(project: Project, id: string): Project {
  const chain = ancestors(project.roots, id);
  const circuit = [...chain].reverse().find((a) => a.kind === 'protection' && a.props.device !== 'rcd');
  let next: Project = { ...project, roots: removeNode(project.roots, id), loose: removeNode(project.loose, id) };
  if (circuit && emptyCircuits(next).some((n) => n.id === circuit.id)) {
    // Seulement si le circuit avait du contenu avant : supprimer un câble d'un circuit déjà vide ne le retire pas
    const had = [...walk(circuit.children)].some((x) => x.node.kind !== 'cable');
    if (had) next = { ...next, roots: removeNode(next.roots, circuit.id) };
  }
  return pruneReferences(next);
}

/**
 * Supprime plusieurs éléments en une fois (sélection multiple), chacun comme `removeWithEmptyCircuit`. L'origine de
 * l'installation reste ; un élément déjà parti avec un autre (descendant, circuit vidé) est simplement ignoré.
 */
export function removeMany(project: Project, ids: string[]): Project {
  let next = project;
  for (const id of ids) {
    const n = [...walk(next.roots), ...walk(next.loose)].find((x) => x.node.id === id)?.node;
    if (n && n.kind !== 'origin') next = removeWithEmptyCircuit(next, id);
  }
  return next;
}
