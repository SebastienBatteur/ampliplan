/**
 * Répartition des circuits monophasés d'un tableau sur les trois phases (fonction pure).
 *
 *  - Un circuit sous un différentiel monophasé du tableau (le « 30 mA » d'un projet neuf, 2P) suit ce différentiel : tout
 *    le groupe reçoit une seule phase. Un circuit sous un différentiel tétrapolaire, ou sans différentiel dans le
 *    tableau, est réparti seul.
 *  - Puissance connue pour tous les groupes : les plus puissants d'abord, chacun sur la phase la moins chargée. Sinon,
 *    aucune puissance n'est supposée : les groupes sont répartis au nombre de circuits (un groupe de 7 circuits pèse 7).
 *  - À charge égale, un groupe garde sa phase actuelle : rien ne change sans raison.
 *  - Les circuits triphasés (3P, 3P+N, 4P) chargent les trois phases également : ils n'entrent pas dans le calcul.
 */
import type { ElNode, Project } from '../model/types';
import { updateNode } from '../model/tree';
import { scopeOf } from '../plan/roomWiring';
import { circuitPower, PHASES, type Phase } from './balance';

export const isThreePhase = (n: ElNode): boolean => /^[34]/.test(String(n.props.poles ?? ''));

export interface PhaseGroup {
  /** Différentiel monophasé du groupe, s'il y en a un. */
  rcd?: ElNode;
  circuits: ElNode[];
  w: number;
}

/** Groupes de circuits monophasés d'un tableau (voir l'en-tête). `skip` écarte un circuit (partie relevée, par exemple). */
export function phaseGroups(project: Project, board: ElNode, skip?: (chain: ElNode[]) => boolean): PhaseGroup[] {
  const groups = new Map<string, PhaseGroup>();
  for (const { node, chain } of scopeOf(project, board).circuits) {
    if (isThreePhase(node) || skip?.(chain)) continue;
    const inBoard = chain.slice(chain.findIndex((a) => a.id === board.id) + 1);
    const rcd = inBoard.find((a) => a.kind === 'protection' && a.props.device === 'rcd' && !isThreePhase(a));
    const key = rcd?.id ?? node.id;
    const g = groups.get(key) ?? { rcd, circuits: [], w: 0 };
    g.circuits.push(node);
    g.w += circuitPower(node).w;
    groups.set(key, g);
  }
  return [...groups.values()];
}

const phaseOf = (n: ElNode | undefined): Phase | undefined => (PHASES.includes(n?.props.phase as Phase) ? (n!.props.phase as Phase) : undefined);

export interface SpreadResult {
  project: Project;
  /** Répartition au nombre de circuits (une puissance au moins est inconnue). */
  byCount: boolean;
  /** Circuits dont le groupe n'a aucune puissance connue. */
  unknown: number;
}

export function spreadPhases(project: Project, board: ElNode, skip?: (chain: ElNode[]) => boolean): SpreadResult {
  const groups = phaseGroups(project, board, skip);
  const byCount = groups.some((g) => !(g.w > 0));
  const weight = (g: PhaseGroup) => (byCount ? g.circuits.length : g.w);
  const order = groups.map((g, i) => ({ g, i })).sort((a, b) => weight(b.g) - weight(a.g) || a.i - b.i);
  const load: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
  const assigned = new Map<string, Phase>();
  for (const { g } of order) {
    const current = phaseOf(g.rcd) ?? phaseOf(g.circuits[0]);
    const min = Math.min(...PHASES.map((p) => load[p]));
    const p = current && load[current] === min ? current : PHASES.find((x) => load[x] === min)!;
    load[p] += weight(g);
    if (g.rcd) assigned.set(g.rcd.id, p);
    for (const c of g.circuits) assigned.set(c.id, p);
  }
  let roots = project.roots;
  for (const [id, p] of assigned) roots = updateNode(roots, id, (n) => (n.props.phase === p ? n : { ...n, props: { ...n.props, phase: p } }));
  const unknown = groups.filter((g) => !(g.w > 0)).reduce((s, g) => s + g.circuits.length, 0);
  return { project: roots === project.roots ? project : { ...project, roots }, byCount, unknown };
}
