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
