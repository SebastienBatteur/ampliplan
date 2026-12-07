/**
 * Changement de réseau d'alimentation (arrivée de ligne) : ce qui peut suivre, sur demande de l'utilisateur.
 *
 *  - Interrupteur général (première protection après le compteur) : 2P en monophasé (2 × 230 V), 3P en triphasé sans
 *    neutre (3 × 230 V), 4P en triphasé avec neutre (3N × 400 V). 1P+N reste admis en monophasé, 4P en 3 × 230 V,
 *    3P+N en 3N × 400 V.
 *  - Triphasé : différentiels monophasés et circuits répartis sur les trois phases (src/calc/phaseSpread.ts).
 *  - 30 mA du tableau principal (src/plan/rcdGroups.ts) : au moins trois en triphasé, et une réserve de places libres
 *    par 30 mA si l'utilisateur la demande ; des 30 mA sont ajoutés s'il le faut et si le coffret a la place.
 *  - Monophasé : les phases sont retirées ; un différentiel tri- ou tétrapolaire qui ne protège que des circuits
 *    monophasés devient 2P.
 *  - 3 × 230 V (sans neutre) : un disjoncteur 1P+N ou 1P devient 2P (R-POLES-NO-NEUTRAL). Les parties relevées d'une
 *    installation existante ne sont pas modifiées : on ne change pas en silence ce qui a été constaté sur place.
 *  - Éléments qui ne conviennent plus au nouveau réseau : signalés, jamais modifiés d'office (un circuit triphasé en
 *    monophasé, un 3P+N ou un 1P+N sans neutre).
 *
 * Rien n'est présenté comme conforme : le contrôle RGIE repasse ensuite.
 */
import type { ElNode, Project } from '../model/types';
import { ancestors, isCircuit, updateNode, walk } from '../model/tree';
import { isSurveyPart } from '../rules';
import { cablesFollow } from '../model/contextProps';
import { PHASES, type Phase } from '../calc/balance';
import { isThreePhase, phaseGroups, spreadPhases } from '../calc/phaseSpread';
import { realBoards } from './roomWiring';
import { regroupNeed, regroupRcds, type RegroupGoal } from './rcdGroups';

export type SupplyKind = 'mono' | 'tri' | 'tetra';

export function supplyKind(supply: unknown): SupplyKind | undefined {
  const s = String(supply ?? '');
  // Monophasé : 2 × 230 V (deux phases, sans neutre) ou 1N × 230 V (phase et neutre)
  if (/^\s*(?:2|1\s*N)/i.test(s)) return 'mono';
  if (/^\s*(?:3\s*N|.*400\s*V)/i.test(s)) return 'tetra';
  if (/^\s*3/.test(s)) return 'tri';
  return undefined;
}

const MAIN_POLES: Record<SupplyKind, { ok: string[]; to: string }> = {
  mono: { ok: ['2P', '1P+N'], to: '2P' },
  tri: { ok: ['3P', '4P'], to: '3P' },
  tetra: { ok: ['3P+N', '4P'], to: '4P' },
};

const OVERCURRENT = new Set(['mcb', 'rcbo', 'fuse']);
const poles = (n: ElNode) => String(n.props.poles ?? '');
const all = (xs: ElNode[]): ElNode[] => xs.flatMap((x) => [x, ...all(x.children)]);
const withoutPhase = (props: ElNode['props']) => {
  const out = { ...props };
  delete out.phase;
  return out;
};

/** Interrupteur général : première protection après l'origine et le compteur. */
export function mainSwitch(project: Project): ElNode | undefined {
  const rec = (xs: ElNode[]): ElNode | undefined => {
    for (const x of xs) {
      if (x.kind === 'protection') return x;
      if (x.kind === 'origin' || x.kind === 'meter' || x.kind === 'cable') {
        const r = rec(x.children);
        if (r) return r;
      }
    }
    return undefined;
  };
  return rec(project.roots);
}

export interface PoleChange {
  id: string;
  from: string;
  to: string;
}

export interface SupplyOptions {
  main?: boolean;
  spread?: boolean;
  addRcds?: boolean;
  poles?: boolean;
  /** Places à garder libres par 30 mA (0, 1 ou 2), pour une évolution future. */
  reserve?: number;
}

export interface SupplyPlan {
  from?: SupplyKind;
  to?: SupplyKind;
  main?: PoleChange;
  /** Phases à répartir (triphasé) ou à retirer (monophasé). */
  spread: boolean;
  /** Différentiels 30 mA à ajouter au tableau principal (trois phases occupées, réserve gardée). */
  addRcds: number;
  /** Des circuits changent de 30 mA (groupes trop pleins ou nouveaux 30 mA). */
  regroup: boolean;
  /** Différentiels 30 mA de répartition du tableau principal. */
  rcds: number;
  /** Pôles adaptés au nouveau réseau. */
  poles: PoleChange[];
}

function poleChanges(project: Project, to: SupplyKind, main: ElNode | undefined): PoleChange[] {
  const out: PoleChange[] = [];
  for (const { node } of walk(project.roots)) {
    if (node.kind !== 'protection' || node.id === main?.id) continue;
    if (isSurveyPart(project, [...ancestors(project.roots, node.id), node])) continue;
    const p = poles(node);
    if (to === 'tri' && OVERCURRENT.has(String(node.props.device ?? 'mcb')) && (p === '1P+N' || p === '1P')) out.push({ id: node.id, from: p, to: '2P' });
    if (to === 'mono' && node.props.device === 'rcd' && isThreePhase(node)) {
      const below = all(node.children).filter((c) => c.kind === 'protection');
      if (!below.some(isThreePhase)) out.push({ id: node.id, from: p, to: '2P' });
    }
  }
  return out;
}

/** Ce qui peut suivre le passage au réseau `supply` (rien n'est encore modifié). */
export function planSupplyChange(project: Project, supply: string, reserve = 0): SupplyPlan {
  const from = supplyKind(project.meta.supply);
  const to = supplyKind(supply);
  const out: SupplyPlan = { from, to, spread: false, addRcds: 0, regroup: false, rcds: 0, poles: [] };
  if (!to) return out;
  const main = mainSwitch(project);
  // Monophasé avec neutre (1N) : interrupteur général 1P+N plutôt que 2P
  const mainTo = to === 'mono' && /^\s*1\s*N/i.test(supply) ? '1P+N' : MAIN_POLES[to].to;
  if (main && !MAIN_POLES[to].ok.includes(poles(main))) out.main = { id: main.id, from: poles(main), to: mainTo };
  if (to === 'mono') out.spread = all(project.roots).some((n) => n.kind === 'protection' && PHASES.includes(n.props.phase as Phase));
  else out.spread = realBoards(project).some((b) => phaseGroups(project, b).length > 0);
  const board = realBoards(project)[0];
  if (board) {
    const need = regroupNeed(project, board, goalFor(to, reserve));
    out.addRcds = need.add;
    out.regroup = need.rebalance;
    out.rcds = need.groups;
  }
  out.poles = poleChanges(project, to, main);
  return out;
}

const goalFor = (to: SupplyKind, reserve: number): RegroupGoal => ({ reserve, minGroups: to === 'mono' ? 0 : 3 });

export interface SupplyApplied {
  project: Project;
  /** 30 mA ajoutés, voulus mais sans place dans le coffret, et coffret de taille inconnue. */
  added: number;
  noRoom: number;
  unchecked: boolean;
  size?: { rows: number; perRow: number };
  /** Répartition au nombre de circuits (puissances inconnues). */
  byCount: boolean;
}

/** Passe au réseau `supply` et applique ce que l'utilisateur a coché (une seule étape d'annulation côté interface). */
export function applySupplyChange(project: Project, supply: string, opts: SupplyOptions): SupplyApplied {
  const reserve = opts.reserve ?? 0;
  const plan = planSupplyChange(project, supply, reserve);
  let p: Project = { ...project, meta: { ...project.meta, supply } };
  let byCount = false;
  let added = 0;
  let noRoom = 0;
  let unchecked = false;
  let size: SupplyApplied['size'];
  // Le câble qui part de la protection suit ses pôles (conducteurs)
  const setPoles = (id: string, to: string) => (p = { ...p, roots: updateNode(p.roots, id, (n) => cablesFollow({ ...n, props: { ...n.props, poles: to } }, n.props)) });
  if (opts.main && plan.main) setPoles(plan.main.id, plan.main.to);
  if (opts.poles) for (const c of plan.poles) setPoles(c.id, c.to);
  // Après les pôles : un interrupteur général passé en 4P prend aussi de la place dans le coffret
  const board = realBoards(p)[0];
  if (opts.addRcds && plan.regroup && plan.to && board) {
    const r = regroupRcds(p, board, goalFor(plan.to, reserve));
    ({ added, noRoom, unchecked, size } = r);
    p = r.project;
  }
  if (plan.to === 'mono') {
    if (opts.spread && plan.spread) {
      p = {
        ...p,
        roots: all(p.roots)
          .filter((n) => n.kind === 'protection' && n.props.phase !== undefined)
          .reduce((roots, n) => updateNode(roots, n.id, (x) => ({ ...x, props: withoutPhase(x.props) })), p.roots),
      };
    }
  } else if (plan.to) {
    if (opts.spread) {
      for (const b of realBoards(p)) {
        const r = spreadPhases(p, b, (chain) => isSurveyPart(p, chain));
        p = r.project;
        byCount ||= r.byCount;
      }
    }
  }
  return { project: p, byCount, added, noRoom, unchecked, size };
}

export type Incompatibility = { id: string; code: 'threePhase' | 'needsNeutral' | 'noNeutral' };

/** Éléments qui ne conviennent pas au réseau du projet (signalés, jamais modifiés d'office). */
export function incompatibilities(project: Project): Incompatibility[] {
  const to = supplyKind(project.meta.supply);
  const out: Incompatibility[] = [];
  for (const { node } of walk(project.roots)) {
    if (node.kind !== 'protection') continue;
    const p = poles(node);
    if (to === 'mono' && isThreePhase(node)) out.push({ id: node.id, code: 'threePhase' });
    if (to === 'tri' && p === '3P+N') out.push({ id: node.id, code: 'needsNeutral' });
    if (to === 'tri' && OVERCURRENT.has(String(node.props.device ?? 'mcb')) && (p === '1P+N' || p === '1P')) out.push({ id: node.id, code: 'noNeutral' });
  }
  return out;
}

/** Circuits monophasés par phase, et circuits triphasés (aperçu de la répartition). */
export function phaseCounts(project: Project): Record<Phase | 'none' | 'three', number> {
  const out = { L1: 0, L2: 0, L3: 0, none: 0, three: 0 };
  for (const { node } of walk(project.roots)) {
    if (!isCircuit(node)) continue;
    if (isThreePhase(node)) {
      out.three++;
      continue;
    }
    const chain = [node, ...[...ancestors(project.roots, node.id)].reverse()];
    const ph = chain.find((a) => a.kind === 'protection' && PHASES.includes(a.props.phase as Phase))?.props.phase as Phase | undefined;
    out[ph ?? 'none']++;
  }
  return out;
}
