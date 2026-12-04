/**
 * Différentiels 30 mA de répartition d'un tableau : en ajouter et y redistribuer les circuits (fonctions pures).
 *
 *  - Réserve : garder 1 ou 2 places libres sur les 8 circuits qu'un 30 mA peut protéger (RGIE 4.2.4.3 b), pour une
 *    évolution future. C'est un choix de l'utilisateur, pas une exigence du RGIE.
 *  - Phases : en triphasé, au moins trois 30 mA monophasés, pour qu'aucune phase ne reste vide.
 *  - Un nouveau 30 mA copie le plus chargé (sans sa phase ni sa lettre). Les circuits passent du groupe le plus chargé
 *    au moins chargé, tant que l'écart dépasse un circuit ; seuls les circuits directement dans le groupe bougent (pas
 *    ceux d'un sous-groupe ni d'une partie relevée). Un nouveau 30 mA resté vide n'est pas gardé.
 *  - Coffret : si sa taille est renseignée, on n'ajoute que les 30 mA qui y trouvent place (voir fitsEnclosure).
 */
import type { ElNode, Project } from '../model/types';
import { findNode, findParent, insertChild, isCircuit, removeNode, uid } from '../model/tree';
import { isSurveyPart } from '../rules';
import { CIRCUITS_PER_RCD30_MAX, RCD_HIGH_SENSITIVITY } from '../regulations/be/values';
import { isThreePhase } from '../calc/phaseSpread';
import { scopeOf } from './roomWiring';
import { autoLayout, boardSize, conventionalLayout, enclosures } from '../board/model';

export interface RegroupGoal {
  /** Places à garder libres par 30 mA (0, 1 ou 2). */
  reserve?: number;
  /** Nombre minimal de 30 mA monophasés (3 en triphasé). */
  minGroups?: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : undefined);
const is30 = (n: ElNode) => n.kind === 'protection' && n.props.device === 'rcd' && (num(n.props.residualCurrent) ?? Infinity) <= RCD_HIGH_SENSITIVITY.value;

export const capFor = (reserve = 0) => Math.max(1, CIRCUITS_PER_RCD30_MAX.value - Math.max(0, reserve));

interface Group {
  rcd: ElNode;
  containerId: string;
  count: number;
  movable: string[];
}

function groupsOf(project: Project, board: ElNode): Group[] {
  return scopeOf(project, board)
    .rcds.filter((r) => r.inBoard && is30(r.node) && !r.enclosing.some((id) => scopeOf(project, board).rcds.some((x) => x.inBoard && x.node.id === id)))
    .map((r) => {
      const rcd = r.node;
      const container = rcd.children.length === 1 && rcd.children[0].kind === 'board' ? rcd.children[0] : rcd;
      const chainOk = (c: ElNode) => !isSurveyPart(project, [...(findParent(project.roots, rcd.id) ? [rcd] : []), container, c]);
      return { rcd, containerId: container.id, count: r.count, movable: container.children.filter((c) => isCircuit(c) && chainOk(c)).map((c) => c.id) };
    });
}

export interface RegroupNeed {
  /** 30 mA à ajouter. */
  add: number;
  /** Des circuits doivent changer de 30 mA. */
  rebalance: boolean;
  /** 30 mA de répartition du tableau. */
  groups: number;
}

export function regroupNeed(project: Project, board: ElNode, goal: RegroupGoal): RegroupNeed {
  const groups = groupsOf(project, board);
  if (!groups.length) return { add: 0, rebalance: false, groups: 0 };
  const cap = capFor(goal.reserve);
  const total = groups.reduce((s, g) => s + g.count, 0);
  const movable = groups.reduce((s, g) => s + g.movable.length, 0);
  const single = groups.filter((g) => !isThreePhase(g.rcd)).length;
  const forReserve = Math.max(0, Math.ceil(total / cap) - groups.length);
  const forPhases = goal.minGroups && single ? Math.max(0, goal.minGroups - single) : 0;
  // Chaque nouveau 30 mA doit recevoir au moins un circuit, sans en vider un autre
  const add = Math.max(0, Math.min(Math.max(forReserve, forPhases), movable - groups.length));
  return { add, rebalance: add > 0 || groups.some((g) => g.count > cap), groups: groups.length };
}

/**
 * Place dans le coffret : vérifiée seulement si sa taille est renseignée (rangées ou modules par rangée). Les appareils
 * tiennent si le rangement habituel (un 30 mA par rangée) ou un rangement serré (ordre de l'arbre) les loge tous.
 */
export function fitsEnclosure(project: Project, boardId: string): boolean | undefined {
  const enc = enclosures(project.roots).find((e) => e.board.id === boardId);
  if (!enc || (enc.board.props.rows === undefined && enc.board.props.modulesPerRow === undefined)) return undefined;
  const { rows, perRow } = boardSize(enc.board);
  if (conventionalLayout(enc, rows, perRow).rows <= rows) return true;
  return Object.keys(autoLayout(enc, rows, perRow).slots).length === enc.devices.length;
}

export interface RegroupResult {
  project: Project;
  added: number;
  /** 30 mA voulus mais sans place dans le coffret. */
  noRoom: number;
  /** Taille du coffret non renseignée : la place n'a pas été vérifiée. */
  unchecked: boolean;
  /** Taille du coffret (rangées × modules), si elle est renseignée. */
  size?: { rows: number; perRow: number };
}

function sizeOf(project: Project, boardId: string) {
  const b = enclosures(project.roots).find((e) => e.board.id === boardId)?.board;
  return b && (b.props.rows !== undefined || b.props.modulesPerRow !== undefined) ? boardSize(b) : undefined;
}

export function regroupRcds(project: Project, board: ElNode, goal: RegroupGoal): RegroupResult {
  const need = regroupNeed(project, board, goal);
  if (!need.rebalance) return { project, added: 0, noRoom: 0, unchecked: false };
  // Moins de 30 mA si le coffret n'a pas la place (on ne crée jamais un tableau qui déborde)
  for (let add = need.add; add >= 0; add--) {
    const r = build(project, board, add);
    const fits = fitsEnclosure(r.project, board.id);
    if (fits === undefined) return { ...r, noRoom: 0, unchecked: r.added > 0 };
    if (fits || add === 0) return { ...r, noRoom: need.add - r.added, unchecked: false, size: sizeOf(project, board.id) };
  }
  return { project, added: 0, noRoom: need.add, unchecked: false, size: sizeOf(project, board.id) };
}

function build(project: Project, board: ElNode, add: number): { project: Project; added: number } {
  const need = { add };
  const groups = groupsOf(project, board);
  const singles = groups.filter((g) => !isThreePhase(g.rcd));
  const template = [...(singles.length ? singles : groups)].sort((a, b) => b.count - a.count)[0];
  const parent = findParent(project.roots, template.rcd.id);
  if (!parent) return { project, added: 0 };
  let roots = project.roots;
  const props = { ...template.rcd.props };
  for (const k of ['phase', 'fixedLetter', 'reference', 'circuitName']) delete props[k];
  const container = findNode(roots, template.containerId);
  const fresh: Group[] = Array.from({ length: need.add }, () => {
    const box: ElNode | undefined = container && container.id !== template.rcd.id ? { id: uid(), kind: 'board', props: { name: container.props.name ?? '30 mA' }, children: [] } : undefined;
    const rcd: ElNode = { id: uid(), kind: 'protection', props: { ...props }, children: box ? [box] : [] };
    return { rcd, containerId: box?.id ?? rcd.id, count: 0, movable: [] };
  });
  const last = Math.max(...groups.map((g) => parent.children.findIndex((c) => c.id === g.rcd.id)));
  fresh.forEach((f, i) => (roots = insertChild(roots, parent.id, f.rcd, last + 1 + i)));
  // Du plus chargé au moins chargé, tant que l'écart dépasse un circuit
  const pool = [...groups.map((g) => ({ ...g, movable: [...g.movable] })), ...fresh];
  const moves: { id: string; to: string }[] = [];
  for (let guard = 0; guard < 500; guard++) {
    const donor = pool.filter((g) => g.movable.length).sort((a, b) => b.count - a.count)[0];
    const taker = [...pool].sort((a, b) => a.count - b.count)[0];
    if (!donor || donor === taker || donor.count - taker.count <= 1) break;
    const id = donor.movable.pop()!;
    donor.count--;
    taker.count++;
    moves.push({ id, to: taker.containerId });
  }
  for (const m of moves) {
    const node = findNode(roots, m.id);
    if (node) roots = insertChild(removeNode(roots, m.id), m.to, node);
  }
  let added = 0;
  for (const f of fresh) {
    if (f.count) added++;
    else roots = removeNode(roots, f.rcd.id);
  }
  return { project: { ...project, roots }, added };
}
