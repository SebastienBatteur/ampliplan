/**
 * Circuit d'un élément de ligne (prise, interrupteur, point lumineux…) : le disjoncteur qui l'alimente, et le choix
 * d'un autre circuit (« Raccorder sous… » sans devoir cliquer le disjoncteur dans l'unifilaire : il n'est pas sur le
 * plan).
 *
 * Ce qui change de circuit (`circuitUnit`) : un groupe de commande entier (interrupteurs d'un va-et-vient et leur
 * lampe : on remonte tant que le parent est une commande) ; pour un élément pas encore raccordé, tout ce qui a été
 * monté avec lui (le haut de son groupe parmi les éléments non raccordés).
 */
import type { ElNode } from './types';
import { ALLOWED_CHILDREN } from './schema';
import { ancestors, findNode, walk } from './tree';
import { isRcdOnly } from './rcdNetwork';

const COMMANDS = new Set<string>(['switch', 'pushButton', 'relay', 'detector']);

/** Élément de ligne : il se pose sur le câble d'un circuit. */
export const onLine = (n: ElNode) => ALLOWED_CHILDREN.cable.includes(n.kind) && n.kind !== 'cable' && n.kind !== 'board';

/** Disjoncteur (ou fusible…) qui alimente l'élément ; rien s'il n'est pas raccordé. */
export function circuitOf(roots: ElNode[], id: string): ElNode | undefined {
  return [...ancestors(roots, id)].reverse().find((a) => a.kind === 'protection' && !isRcdOnly(a));
}

/** Ce qui change de circuit avec l'élément `id`. */
export function circuitUnit(roots: ElNode[], loose: ElNode[], id: string): ElNode | undefined {
  if (!findNode(roots, id)) {
    const top = ancestors(loose, id)[0];
    return top ?? findNode(loose, id);
  }
  const node = findNode(roots, id)!;
  const up = ancestors(roots, id);
  let unit = node;
  for (let i = up.length - 1; i >= 0 && COMMANDS.has(up[i].kind); i--) unit = up[i];
  return unit;
}

/**
 * Circuits proposés : les protections terminales (pas un différentiel seul, pas une protection qui alimente
 * d'autres protections ou un tableau), dans l'ordre de l'unifilaire.
 */
export function circuitChoices(roots: ElNode[]): ElNode[] {
  const out: ElNode[] = [];
  for (const { node } of walk(roots))
    if (node.kind === 'protection' && !isRcdOnly(node) && !node.children.some((c) => c.kind === 'protection' || c.kind === 'board')) out.push(node);
  return out;
}
