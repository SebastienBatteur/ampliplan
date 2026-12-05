/**
 * Réseau d'un élément : le différentiel qui le protège, et le choix d'un autre différentiel du même tableau.
 *
 * Un circuit ne se partage pas entre deux différentiels : changer le différentiel d'une prise, d'un point lumineux…
 * déplace tout son circuit (le disjoncteur avec ce qui est en dessous). L'élément qui change de place (`unit`) est
 * celui qui est juste sous un différentiel ou sous le tableau, en remontant depuis l'élément : le circuit, ou le
 * différentiel lui-même (son amont : un autre différentiel ou la ligne d'entrée du tableau).
 *
 * Un tableau placé directement sous un différentiel du même tableau ne fait que grouper ses circuits (même
 * enveloppe, voir src/board/model.ts) : un circuit mis sur ce différentiel va dans ce groupe.
 *
 * Un disjoncteur différentiel (device 'rcbo') protège son propre circuit : il compte comme différentiel de ce qui
 * est en dessous, mais il ne reçoit pas d'autres circuits ; seuls les différentiels « seuls » sont proposés.
 */
import type { ElNode, Project } from './types';
import type { HistoryEntry } from '../assist/evidence';
import { ALLOWED_CHILDREN } from './schema';
import { ancestors, findNode, insertChild, isRcd, removeNode } from './tree';

/** Différentiel qui peut porter des circuits (pas un disjoncteur différentiel). */
export const isRcdOnly = (n: ElNode) => isRcd(n) && n.props.device !== 'rcbo';

/** Tableau qui groupe les circuits d'une protection du même tableau (`up` : ses ancêtres, depuis la racine). */
const isGrouping = (n: ElNode, up: ElNode[]) =>
  n.kind === 'board' && up.length > 1 && up[up.length - 1].kind === 'protection' && up.slice(0, -1).some((a) => a.kind === 'board');

export interface Network {
  /** Ce qui change de différentiel avec l'élément : son circuit, ou l'élément lui-même. */
  unit: ElNode;
  /** Où est `unit` : l'identifiant de son différentiel (même s'il est dans son groupe), ou du tableau. */
  parent: ElNode;
  /** Tableau (enveloppe) dont les différentiels sont proposés. */
  board: ElNode;
  /** Différentiel qui protège l'élément (le plus proche en amont), disjoncteur différentiel compris. */
  protectedBy?: ElNode;
}

/** Réseau de l'élément `id` (dans l'installation raccordée) ; rien s'il n'est pas sous un tableau. */
export function networkOf(roots: ElNode[], id: string): Network | undefined {
  const node = findNode(roots, id);
  if (!node) return undefined;
  const up = ancestors(roots, id);
  const path = [...up, node];
  for (let i = path.length - 1; i > 0; i--) {
    const parent = path[i - 1];
    const grouping = isGrouping(parent, path.slice(0, i - 1));
    if (parent.kind !== 'board' && !isRcdOnly(parent)) continue;
    // Dans le groupe d'un différentiel : c'est ce différentiel
    const where = grouping && isRcdOnly(path[i - 2]) ? path[i - 2] : parent;
    let b = path.indexOf(where);
    while (b >= 0 && (path[b].kind !== 'board' || isGrouping(path[b], path.slice(0, b)))) b--;
    if (b < 0) return undefined;
    return { unit: path[i], parent: where, board: path[b], protectedBy: [...up].reverse().find(isRcd) };
  }
  return undefined;
}

/** Où mettre un circuit « sur » `target` : dans le groupe du différentiel s'il en a un, sinon dessous. */
const insertPoint = (target: ElNode) => (target.kind === 'board' ? target : (target.children.find((c) => c.kind === 'board') ?? target));

/**
 * Différentiels du tableau qui peuvent recevoir les circuits `units` (pas ceux d'un tableau divisionnaire, ni ceux
 * qui sont dans un des circuits), précédés du tableau lui-même (« directement sur le tableau ») s'il peut les porter.
 */
export function networkTargets(board: ElNode, units: ElNode[]): ElNode[] {
  const inside = new Set<string>();
  const mark = (n: ElNode) => (inside.add(n.id), n.children.forEach(mark));
  units.forEach(mark);
  const fits = (target: ElNode) => units.every((u) => ALLOWED_CHILDREN[insertPoint(target).kind].includes(u.kind));
  const out: ElNode[] = fits(board) ? [board] : [];
  const visit = (list: ElNode[], parent: ElNode) => {
    for (const n of list) {
      if (inside.has(n.id)) continue;
      // Tableau divisionnaire : une autre enveloppe (seuls les groupes sous une protection en font partie)
      if (n.kind === 'board' && parent.kind !== 'protection') continue;
      if (n.kind === 'cable') continue;
      if (isRcdOnly(n) && fits(n)) out.push(n);
      visit(n.children, n);
    }
  };
  visit(board.children, board);
  return out;
}

/**
 * Réseau commun de plusieurs éléments (clic droit sur une sélection) : leurs circuits, sans doublon, s'ils sont
 * tous sous le même tableau ; rien sinon.
 */
export function groupNetwork(roots: ElNode[], ids: string[]): { board: ElNode; units: ElNode[]; parents: Set<string> } | undefined {
  const nets = ids.flatMap((id) => {
    const n = networkOf(roots, id);
    return n ? [n] : [];
  });
  if (!nets.length || nets.some((n) => n.board.id !== nets[0].board.id)) return undefined;
  // Un élément dont le circuit est dans le circuit d'un autre élément choisi bouge avec lui
  const ids0 = new Set(nets.map((n) => n.unit.id));
  const units = [...new Map(nets.map((n) => [n.unit.id, n.unit])).values()].filter((u) => !ancestors(roots, u.id).some((a) => ids0.has(a.id)));
  return { board: nets[0].board, units, parents: new Set(nets.map((n) => n.parent.id)) };
}

/**
 * Met le circuit (ou le différentiel) `unitId` sur `targetId` (un différentiel, dans son groupe s'il en a un, ou le
 * tableau), à la fin de ses éléments. Le même projet si rien ne change ou si ce n'est pas permis. Dans un relevé, un
 * amont déjà suivi (assistant de relevé) devient une saisie de l'utilisateur, avec sa trace dans l'historique.
 */
export function moveToNetwork(project: Project, unitId: string, targetId: string, now = new Date().toISOString()): Project {
  const roots = project.roots;
  const unit = findNode(roots, unitId);
  const target = findNode(roots, targetId);
  if (!unit || !target || unitId === targetId) return project;
  const at = insertPoint(target);
  if (at.children.some((c) => c.id === unitId)) return project;
  if ([...ancestors(roots, at.id), at].some((a) => a.id === unitId) || !ALLOWED_CHILDREN[at.kind].includes(unit.kind)) return project;
  const next = { ...project, roots: insertChild(removeNode(roots, unitId), at.id, unit) };
  const e0 = project.evidence;
  if (!e0?.provenance.some((x) => x.nodeId === unitId && x.prop === '@parent')) return next;
  const before = ancestors(roots, unitId).at(-1)?.id ?? null;
  const provenance = e0.provenance.map((x) => {
    if (x.nodeId !== unitId || x.prop !== '@parent') return x;
    const { origin: _origin, by: _by, ...rest } = x;
    return { ...rest, basis: 'manual' as const, at: now };
  });
  const history: HistoryEntry[] = [...e0.history, { at: now, actor: 'user', action: 'edit', refs: { nodeId: unitId, prop: '@parent' }, before, after: at.id }];
  return { ...next, evidence: { ...e0, provenance, history } };
}

/** Plusieurs circuits sur le même différentiel (ou le tableau), en une seule étape. */
export function moveManyToNetwork(project: Project, unitIds: string[], targetId: string): Project {
  return unitIds.reduce((p, id) => moveToNetwork(p, id, targetId), project);
}
