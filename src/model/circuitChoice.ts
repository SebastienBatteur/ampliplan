/**
 * Circuit d'un élément de ligne (prise, interrupteur, point lumineux…) : le disjoncteur qui l'alimente, et le choix
 * d'un autre circuit (« Raccorder sous… » sans devoir cliquer le disjoncteur dans l'unifilaire : il n'est pas sur le
 * plan).
 *
 * Ce qui change de circuit (`circuitUnit`) : un groupe de commande entier (interrupteurs d'un va-et-vient et leur
 * lampe : on remonte tant que le parent est une commande) ; pour un élément pas encore raccordé, tout ce qui a été
 * monté avec lui (le haut de son groupe parmi les éléments non raccordés).
 *
 * Circuits proposés (`rankCircuits`) : nommés d'après les pièces qu'ils alimentent, ceux de la même pièce et les plus
 * proches sur le plan en tête. Une simple proposition : rien n'est raccordé d'office.
 */
import type { ElNode, Project } from './types';
import { pointInPolygon } from '../plan/roomZone';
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

const norm = (s: string | undefined) => (s ?? '').trim().toLocaleLowerCase();
/** Pièces d'un emplacement : « Garage - Chambre 2 » en donne deux. */
const roomsIn = (s: string) => s.split(/\s+[-–—]\s+|[,;/+]/).map(norm).filter(Boolean);

/** Pièce d'un élément : son emplacement, sinon la pièce du plan où son symbole est posé. */
export function roomOf(project: Project, node: ElNode): string {
  if (node.location?.trim()) return node.location.trim();
  for (const page of project.plan.pages) {
    const at = page.symbols.find((s) => s.nodeId === node.id)?.pos;
    if (!at) continue;
    const room = (page.rooms ?? []).find((r) => r.polygon.length >= 3 && pointInPolygon(at, r.polygon));
    if (room?.name?.trim()) return room.name.trim();
  }
  return '';
}

/** Nom d'un circuit pour les listes : son nom, sinon les pièces qu'il alimente (« Garage - Chambre 2 »). */
export function circuitRooms(project: Project, circuit: ElNode): string {
  const name = String(circuit.props.circuitName ?? '').trim();
  if (name) return name;
  const seen = new Map<string, string>();
  for (const { node } of walk(circuit.children))
    if (onLine(node))
      for (const r of roomOf(project, node).split(/\s+[-–—]\s+|[,;/+]/)) if (r.trim() && !seen.has(norm(r))) seen.set(norm(r), r.trim());
  return [...seen.values()].join(' - ');
}

/** Élément (ou groupe) en triphasé : une prise ou un appareil marqué triphasé. */
const needsThree = (unit: ElNode) => [...walk([unit])].some((x) => x.node.props.threePhase === true);
/** Disjoncteur triphasé : 3 ou 4 pôles (src/calc/phaseSpread.ts). */
const isThree = (n: ElNode) => /^[34]/.test(String(n.props.poles ?? ''));

export interface CircuitRank {
  node: ElNode;
  /** Alimente déjà un élément de la même pièce. */
  sameRoom: boolean;
  /** Distance sur le plan (mm) entre l'élément et le plus proche élément posé du circuit, sur la même page. */
  distance?: number;
  /**
   * Monophasé / triphasé différent de l'élément (prise triphasée sur un disjoncteur 2 pôles, ou l'inverse). Nombre
   * de pôles inconnu : rien n'est supposé (false).
   */
  phaseMismatch: boolean;
}

/**
 * Circuits proposés pour `units`, rangés : même monophasé / triphasé d'abord, puis même pièce, puis du plus proche
 * au plus loin sur le plan, puis ordre de l'unifilaire. Une simple proposition : rien n'est raccordé d'office.
 */
export function rankCircuits(project: Project, units: ElNode[]): CircuitRank[] {
  const choices = circuitChoices(project.roots);
  const moving = new Set(units.flatMap((u) => [...walk([u])].map((x) => x.node.id)));
  const rooms = new Set(units.flatMap((u) => [...walk([u])].flatMap((x) => roomsIn(roomOf(project, x.node)))));
  const three = units.some(needsThree);
  const placed = project.plan.pages.map((pg) => new Map(pg.symbols.map((s) => [s.nodeId, s.pos])));
  const mine = placed.map((m) => [...moving].flatMap((id) => (m.has(id) ? [m.get(id)!] : [])));
  const ranks = choices.map((c, order) => {
    let sameRoom = false;
    let distance: number | undefined;
    for (const { node } of walk(c.children)) {
      if (moving.has(node.id) || !onLine(node)) continue;
      if (!sameRoom && roomsIn(roomOf(project, node)).some((r) => rooms.has(r))) sameRoom = true;
      placed.forEach((m, k) => {
        const at = m.get(node.id);
        if (at) for (const q of mine[k]) distance = Math.min(distance ?? Infinity, Math.hypot(at.x - q.x, at.y - q.y));
      });
    }
    const known = String(c.props.poles ?? '').trim() !== '';
    return { node: c, sameRoom, distance, phaseMismatch: known && isThree(c) !== three, order };
  });
  ranks.sort((a, b) => +a.phaseMismatch - +b.phaseMismatch || +b.sameRoom - +a.sameRoom || (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.order - b.order);
  return ranks.map(({ order: _order, ...r }) => r);
}
