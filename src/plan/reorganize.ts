/**
 * Réorganisation des circuits d'un tableau d'après le plan (fonction pure, testée) : proposition calculée, montrée avant /
 * après, puis appliquée en une seule étape d'annulation.
 *
 * Ce qui est réorganisé : les points posés sur le plan des circuits d'éclairage et de prises « simples » (un disjoncteur,
 * un câble, des points). Ne bougent pas : une partie existante relevée, un circuit à plusieurs câbles ou à boîtes de
 * dérivation, un point pas encore posé sur le plan (il reste dans son circuit), une prise TV ou de données.
 *
 * Méthode (heuristique « trajet d'abord, découpage ensuite », pas une optimisation exacte), étage par étage :
 *  1. trajet, pièce par pièce : les pièces dans l'ordre le plus court depuis le tableau posé sur le plan, puis les points
 *     de chaque pièce (plus proche voisin à angles droits, comme l'estimation des longueurs, puis 2-opt) ;
 *  2. découpage du trajet en circuits consécutifs : le moins de circuits possible, puis le total de câble le plus court
 *     (chaque circuit repart du tableau), sous ces contraintes :
 *     - au plus 8 points par circuit de prises, les appareils fixes comptant comme un socle (RGIE 5.3.5.2 b) ;
 *     - chute de tension estimée sous la limite du contrôle R-VDROP (src/calc/electrical.ts, limites usuelles de
 *       l'IEC 60364-5-52 annexe G : 5 % prises, 3 % éclairage), au calibre de la protection, section minimale du RGIE
 *       (5.2.1.2, tableau 5.1) et calibre maximal pour cette section (tableau 4.11). Pour l'éclairage, seulement sur
 *       demande : le RGIE ne fixe pas de nombre de points d'éclairage et ce calcul au calibre multiplie les circuits ;
 *     - une pièce n'est partagée entre deux circuits que si elle ne tient pas dans un seul (plus de 8 points, chute) :
 *       quitte à ajouter un circuit ;
 *     - les prises d'un local humide restent sur un circuit à lui (choix de Voltaplan, comme l'équipement des pièces).
 *  3. les disjoncteurs existants sont repris (celui qui contenait déjà le plus de points du nouveau circuit), les vides
 *     retirés ; un nouveau circuit va sous un 30 mA qui en protège moins de 8 (4.2.4.3 b), sinon sous un nouveau 30 mA ;
 *  4. un appareil qui demande un circuit dédié (5.2.1.2) et qui partageait un circuit en reçoit un ;
 *  5. réseau triphasé : chaque circuit (ou groupe sous un différentiel monophasé) reçoit la phase la moins chargée, les
 *     plus puissants d'abord ; une puissance inconnue n'est jamais supposée : les groupes sont alors répartis au nombre
 *     de circuits, et gardent leur phase à charge égale (src/calc/phaseSpread.ts).
 *
 * Le contrôle RGIE habituel repasse sur le résultat ; rien n'est présenté comme conforme.
 */
import type { ElNode, Project } from '../model/types';
import { ancestors, findNode, isRcd, removeNode, updateNode } from '../model/tree';
import { isSurveyPart } from '../rules';
import { estimateCableLengths, insideWalls, runLengthM, runMm, type PlacedAt } from '../calc/cableLength';
import { calcCircuit, conservativeDropPct, VDROP_LIMIT } from '../calc/electrical';
import { circuitPower, imbalance, PHASES, type Phase } from '../calc/balance';
import { isThreePhase, spreadPhases } from '../calc/phaseSpread';
import { regroupRcds } from './rcdGroups';
import { SECTION_MIN_GENERAL, SECTION_MIN_NO_SOCKET, SOCKETS_PER_CIRCUIT_MAX } from '../regulations/be/values';
import { pointInPolygon } from './roomZone';
import { socketCircuitPoints } from '../rules/be/rgie';
import { applyWiring, boardCircuits, breakerFor, emptyOf, itemInfo, placeNewCircuits, realBoards, scopeOf, under30, type NewCircuit } from './roomWiring';

type T = (key: string, params?: Record<string, string | number>) => string;
type Cat = 'lighting' | 'sockets';

export interface ReorgOptions {
  /** Limiter aussi la chute de tension de l'éclairage (plus de circuits). */
  lightingDrop?: boolean;
  /** Places à garder libres par 30 mA (0, 1 ou 2) pour une évolution future ; en triphasé, au moins trois 30 mA. */
  reserve?: number;
}

export interface ReorgCircuit {
  /** Protection dans le projet réorganisé. */
  id: string;
  name: string;
  category: Cat | 'dedicated';
  /** `moved` : mêmes points, mais sous un autre 30 mA ou sur une autre phase. */
  status: 'kept' | 'changed' | 'new' | 'moved';
  points: number;
  /** Longueur estimée ou saisie (m), chute de tension (%) et limite. */
  length?: number;
  drop?: number;
  dropLimit?: number;
  phase?: Phase;
}

export interface ReorgSummary {
  circuits: number;
  /** Total des longueurs connues des câbles des circuits (m). */
  lengthM: number;
  /** Circuits au-delà de la limite de chute de tension. */
  overDrop: number;
  /** Déséquilibre des puissances connues (%), réseau triphasé. */
  imbalancePct?: number;
  /** Différentiels 30 mA de répartition du tableau. */
  rcds30: number;
}

export type ReorgNote =
  | { code: 'noBoard' }
  | { code: 'notPlaced'; count: number }
  | { code: 'survey'; count: number }
  | { code: 'complex'; count: number }
  | { code: 'unitDrop'; name: string }
  | { code: 'manualLength'; names: string[] }
  | { code: 'removed'; names: string[] }
  | { code: 'newRcd'; count: number }
  | { code: 'phaseUnknown'; count: number }
  | { code: 'rcdAdded'; count: number }
  | { code: 'rcdNoRoom'; count: number; rows?: number; perRow?: number }
  | { code: 'rcdUnchecked'; count: number };

export interface ReorgResult {
  project: Project;
  before: ReorgSummary;
  after: ReorgSummary;
  circuits: ReorgCircuit[];
  notes: ReorgNote[];
  changed: boolean;
}

interface Unit {
  node: ElNode;
  /** Circuit d'origine. */
  from: string;
  /** Points posés du sous-arbre, dans l'ordre du schéma. */
  pts: { node: ElNode; at: PlacedAt }[];
  points: number;
  room: string;
  wet: boolean;
  cat: Cat;
}

interface Candidate {
  node: ElNode;
  cat: Cat | 'empty';
  under30: boolean;
  /** Points qui restent (pas posés, prise TV…). */
  fixed: number;
}

const MAX = SOCKETS_PER_CIRCUIT_MAX.value;
/** Coût (m) d'un circuit coupé entre deux points d'une même pièce. */
const SPLIT_PENALTY = 150000;
/**
 * Coût d'un circuit de plus, bien au-delà de toute longueur : on ne crée un circuit que si une contrainte l'exige (sans
 * tableau posé sur le plan, découper ne coûterait rien et chaque pièce recevrait le sien).
 */
const CIRCUIT_COST = 100000;
const all = (xs: ElNode[]): ElNode[] => xs.flatMap((x) => [x, ...all(x.children)]);
const num = (v: unknown) => (typeof v === 'number' ? v : Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : undefined);

/** Plus proche voisin depuis `start` (sinon depuis le premier en haut à gauche), puis 2-opt (chemin ouvert, départ fixé). */
function order<X>(items: X[], start: PlacedAt | undefined, first: (x: X) => PlacedAt, last: (x: X) => PlacedAt): X[] {
  if (items.length < 2) return items;
  const left = [...items];
  const out: X[] = [];
  let cur = start;
  if (!cur) {
    left.sort((a, b) => first(a).page - first(b).page || first(a).pos.x + first(a).pos.y - (first(b).pos.x + first(b).pos.y));
    out.push(left.shift()!);
    cur = last(out[0]);
  }
  while (left.length) {
    let k = 0;
    for (let i = 1; i < left.length; i++) if (runMm(cur!, first(left[i])) < runMm(cur!, first(left[k]))) k = i;
    const x = left.splice(k, 1)[0];
    out.push(x);
    cur = last(x);
  }
  const cost = (seq: X[]) => seq.reduce((s, x, i) => s + (i ? runMm(last(seq[i - 1]), first(x)) : start ? runMm(start, first(x)) : 0), 0);
  let best = cost(out);
  let seq = out;
  for (let pass = 0, improved = true; improved && pass < 50; pass++) {
    improved = false;
    for (let i = start ? 0 : 1; i < seq.length - 1; i++)
      for (let j = i + 1; j < seq.length; j++) {
        const next = [...seq.slice(0, i), ...seq.slice(i, j + 1).reverse(), ...seq.slice(j + 1)];
        const c = cost(next);
        if (c < best - 1e-6) {
          best = c;
          seq = next;
          improved = true;
        }
      }
  }
  return seq;
}

/**
 * Ordre de pose, pièce par pièce : les pièces dans l'ordre le plus court depuis le tableau (centre de leurs points),
 * puis les points de chaque pièce depuis la sortie de la précédente. Une pièce est finie avant de passer à la suivante.
 */
function tour(units: Unit[], start: PlacedAt | undefined): Unit[] {
  if (units.length < 2) return units;
  const first = (u: Unit) => u.pts[0].at;
  const last = (u: Unit) => u.pts[u.pts.length - 1].at;
  const byRoom = new Map<string, Unit[]>();
  for (const u of units) {
    const key = u.room ? u.room.toLowerCase() : '#' + u.node.id;
    byRoom.set(key, [...(byRoom.get(key) ?? []), u]);
  }
  const rooms = [...byRoom.values()].map((list) => {
    const at = first(list[0]);
    const here = list.map(first).filter((q) => q.page === at.page);
    return { list, at: { page: at.page, pos: { x: here.reduce((s, q) => s + q.pos.x, 0) / here.length, y: here.reduce((s, q) => s + q.pos.y, 0) / here.length } } };
  });
  const out: Unit[] = [];
  let cur = start;
  for (const r of order(rooms, start, (x) => x.at, (x) => x.at)) {
    const seq = order(r.list, cur, first, last);
    out.push(...seq);
    cur = last(seq[seq.length - 1]);
  }
  return out;
}

/** Découpage du trajet en circuits consécutifs : total le plus court sous les contraintes (voir l'en-tête). */
function split(seq: Unit[], cat: Cat, start: PlacedAt | undefined, upstreamPct: number, opts: ReorgOptions): { chunks: Unit[][]; tooLong: Unit[] } {
  const S = cat === 'lighting' ? SECTION_MIN_NO_SOCKET.value : SECTION_MIN_GENERAL.value;
  const I = breakerFor(S) ?? (cat === 'lighting' ? 16 : 20);
  const limit = cat === 'lighting' ? VDROP_LIMIT.lighting : VDROP_LIMIT.other;
  const useDrop = cat === 'sockets' || !!opts.lightingDrop;
  const n = seq.length;
  const best = new Array<number>(n + 1).fill(Infinity);
  const from = new Array<number>(n + 1).fill(-1);
  best[0] = 0;
  const tooLong: Unit[] = [];
  for (let i = 1; i <= n; i++) {
    let points = 0;
    for (let j = i - 1; j >= 0; j--) {
      points += seq[j].points;
      if (cat === 'sockets' && points > MAX && i - j > 1) break;
      const len = runLengthM(start, seq.slice(j, i).flatMap((u) => u.pts));
      const over = useDrop && upstreamPct + conservativeDropPct(len, S, I) > limit;
      if (over && i - j > 1) continue;
      const cut = j > 0 && seq[j - 1].room !== '' && seq[j - 1].room === seq[j].room ? SPLIT_PENALTY : 0;
      const c = best[j] + CIRCUIT_COST + len + cut;
      if (c < best[i]) {
        best[i] = c;
        from[i] = j;
      }
    }
  }
  const chunks: Unit[][] = [];
  for (let i = n; i > 0; i = from[i]) chunks.unshift(seq.slice(from[i], i));
  for (const ch of chunks)
    if (ch.length === 1 && useDrop && upstreamPct + conservativeDropPct(runLengthM(start, ch[0].pts), S, I) > limit) tooLong.push(ch[0]);
  return { chunks, tooLong };
}

/** Résumé d'un projet pour un tableau : circuits, longueurs, chutes au-delà de la limite, déséquilibre. */
function summarize(project: Project, boardId: string): ReorgSummary {
  const board = realBoards(project).find((b) => b.id === boardId);
  const out: ReorgSummary = { circuits: 0, lengthM: 0, overDrop: 0, rcds30: 0 };
  if (!board) return out;
  out.rcds30 = scopeOf(project, board).rcds.filter((r) => r.inBoard).length;
  const perPhase: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
  let unassigned = false;
  for (const { node, chain } of scopeOf(project, board).circuits) {
    out.circuits++;
    for (const c of all(node.children)) if (c.kind === 'cable') out.lengthM += num(c.props.length) ?? 0;
    const r = calcCircuit(node, project);
    if (r.checkDropPct !== undefined && r.checkDropPct > r.dropLimit) out.overDrop++;
    const w = circuitPower(node).w;
    if (isThreePhase(node)) for (const p of PHASES) perPhase[p] += w / 3;
    else {
      const ph = [...chain].reverse().find((a) => a.kind === 'protection' && PHASES.includes(a.props.phase as Phase))?.props.phase as Phase | undefined;
      if (ph) perPhase[ph] += w;
      else if (w > 0) unassigned = true;
    }
  }
  if (/^\s*3/.test(String(project.meta.supply ?? '')) && !unassigned) out.imbalancePct = imbalance(perPhase);
  return out;
}

/** Place du tableau sur le plan, s'il y est vraiment posé (pas dans la colonne « à placer », voir insideWalls). */
export function boardOnPlan(project: Project, boardId: string): PlacedAt | undefined {
  for (const [i, pg] of project.plan.pages.entries()) {
    const s = pg.symbols.find((x) => x.nodeId === boardId);
    if (s) return insideWalls(pg, s.pos) ? { page: i, pos: s.pos } : undefined;
  }
  return undefined;
}

export function reorganize(project: Project, boardId: string, t: T, opts: ReorgOptions = {}): ReorgResult {
  const board = realBoards(project).find((b) => b.id === boardId);
  const estimatedBefore = estimateCableLengths(project).project;
  const before = summarize(estimatedBefore, boardId);
  const none: ReorgResult = { project, before, after: before, circuits: [], notes: [], changed: false };
  if (!board) return none;
  const notes: ReorgNote[] = [];

  const where = new Map<string, PlacedAt>();
  project.plan.pages.forEach((pg, i) => {
    for (const s of pg.symbols) if (!where.has(s.nodeId)) where.set(s.nodeId, { page: i, pos: s.pos });
  });
  const start = boardOnPlan(project, board.id);
  if (!start) notes.push({ code: 'noBoard' });
  const roomAt = (at: PlacedAt) => (project.plan.pages[at.page]?.rooms ?? []).find((r) => r.polygon.length >= 3 && pointInPolygon(at.pos, r.polygon));

  // ——— Circuits du tableau : ce qui bouge, ce qui reste ———
  const scope = scopeOf(project, board);
  const kinds = new Map(boardCircuits(project, board.id).map((c) => [c.id, c.kind]));
  const units: Unit[] = [];
  const dedicatedUnits: { node: ElNode; from: string; room: string; needs30: boolean; appliance: string }[] = [];
  const candidates: Candidate[] = [];
  let survey = 0;
  let complex = 0;
  let notPlaced = 0;
  for (const { node, chain } of scope.circuits) {
    if (isSurveyPart(project, chain)) {
      survey++;
      continue;
    }
    const cable = node.children.length === 1 && node.children[0].kind === 'cable' ? node.children[0] : null;
    // Circuit dédié à un seul appareil : seulement sa phase ; partagé avec d'autres points : un circuit de prises
    const k0 = kinds.get(node.id);
    if (k0 === 'dedicated' && (!cable || cable.children.length <= 1)) continue;
    const kind: Cat = k0 === 'lighting' ? 'lighting' : 'sockets';
    if (!cable || cable.children.some((c) => ['cable', 'junctionBox', 'protection', 'board'].includes(c.kind))) {
      complex++;
      continue;
    }
    let fixed = 0;
    for (const u of cable.children) {
      const info = itemInfo({ key: u.id, nodes: [u] });
      const pts = all([u])
        .filter((x) => where.has(x.id))
        .map((x) => ({ node: x, at: where.get(x.id)! }));
      if (!pts.length || info.category === 'none') {
        if (!pts.length && info.category !== 'none') notPlaced++;
        fixed++;
        continue;
      }
      const room = (u.location ?? '').trim() || roomAt(pts[0].at)?.name?.trim() || '';
      const r = roomAt(pts[0].at);
      const wet = all([u]).some((x) => x.props.wetRoom === 'yes') || r?.wetRoom === 'yes' || (r?.wetRoom === undefined && r?.type === 'bathroom');
      if (info.category === 'dedicated') {
        dedicatedUnits.push({ node: u, from: node.id, room, needs30: info.needs30, appliance: info.appliance ?? 'other' });
        continue;
      }
      units.push({ node: u, from: node.id, pts, points: info.points, room, wet, cat: info.category });
    }
    candidates.push({ node, cat: kind, under30: under30(chain), fixed });
  }
  for (const e of emptyOf(project, board)) if (!isSurveyPart(project, e.chain)) candidates.push({ node: e.node, cat: 'empty', under30: under30(e.chain), fixed: 0 });
  if (survey) notes.push({ code: 'survey', count: survey });
  if (complex) notes.push({ code: 'complex', count: complex });
  if (notPlaced) notes.push({ code: 'notPlaced', count: notPlaced });

  // ——— Groupes (étage ; prises d'un local humide à part), trajet, découpage ———
  const upstreamPct = scope.circuits.length ? (calcCircuit(scope.circuits[0].node, project).upstreamDropPct ?? 0) : 0;
  const pools = new Map<string, Unit[]>();
  for (const u of units) {
    const page = u.pts[0].at.page;
    const key = u.cat === 'lighting' ? `L:${page}` : u.wet ? `W:${page}:${u.room.toLowerCase()}` : `S:${page}`;
    pools.set(key, [...(pools.get(key) ?? []), u]);
  }
  const chunks: { cat: Cat; units: Unit[]; page: number }[] = [];
  for (const [key, list] of [...pools].sort(([a], [b]) => a.localeCompare(b))) {
    const cat: Cat = key.startsWith('L') ? 'lighting' : 'sockets';
    const r = split(tour(list, start), cat, start, upstreamPct, opts);
    for (const u of r.tooLong) notes.push({ code: 'unitDrop', name: u.room || t('kind.' + u.node.kind) });
    for (const c of r.chunks) chunks.push({ cat, units: c, page: list[0].pts[0].at.page });
  }

  // ——— Disjoncteurs repris : le plus de points communs, puis un libre de même usage, puis un vide ———
  const target = new Map<number, Candidate>();
  const taken = new Set<string>();
  const pairs: { k: number; c: Candidate; overlap: number }[] = [];
  chunks.forEach((ch, k) => {
    for (const c of candidates) {
      if (c.cat !== ch.cat || !c.under30) continue;
      const overlap = ch.units.filter((u) => u.from === c.node.id).length;
      if (overlap) pairs.push({ k, c, overlap });
    }
  });
  pairs.sort((a, b) => b.overlap - a.overlap);
  for (const p of pairs)
    if (!target.has(p.k) && !taken.has(p.c.node.id)) {
      target.set(p.k, p.c);
      taken.add(p.c.node.id);
    }
  chunks.forEach((ch, k) => {
    if (target.has(k)) return;
    const c =
      candidates.find((x) => !taken.has(x.node.id) && x.cat === ch.cat && x.under30 && !x.fixed) ??
      candidates.find((x) => !taken.has(x.node.id) && x.cat === 'empty' && x.under30);
    if (c) {
      target.set(k, c);
      taken.add(c.node.id);
    }
  });

  // ——— Noms ———
  const pageName = (i: number) => project.plan.pages[i]?.name ?? '';
  const multiPage = new Set(chunks.map((c) => c.page)).size > 1;
  const nameOf = (ch: { cat: Cat; units: Unit[]; page: number }) => {
    const rooms = [...new Set(ch.units.map((u) => u.room).filter(Boolean))];
    const label = rooms.length ? rooms.slice(0, 3).join(', ') + (rooms.length > 3 ? '…' : '') : multiPage ? pageName(ch.page) : '';
    return ch.cat === 'lighting' ? [t('wire.name.lighting'), label].filter(Boolean).join(' ') : t('wire.name.sockets', { room: label }).trim();
  };
  const names = chunks.map(nameOf);
  const seen = new Map<string, number>();
  names.forEach((n) => seen.set(n, (seen.get(n) ?? 0) + 1));
  const idx = new Map<string, number>();
  const finalNames = names.map((n) => (seen.get(n)! > 1 ? `${n} (${idx.set(n, (idx.get(n) ?? 0) + 1).get(n)})` : n));

  // ——— Application ———
  const moving = [...units.map((u) => u.node), ...dedicatedUnits.map((d) => d.node)];
  let roots = project.roots;
  for (const n of moving) roots = removeNode(roots, n.id);
  let p: Project = { ...project, roots, loose: [...project.loose, ...moving] };
  // Disjoncteurs ni repris ni encore utilisés : retirés
  const removed: string[] = [];
  for (const c of candidates)
    if (!taken.has(c.node.id) && !c.fixed) {
      removed.push(String(c.node.props.circuitName ?? '').trim() || t('wire.unnamed'));
      p = { ...p, roots: removeNode(p.roots, c.node.id) };
    }
  if (removed.length) notes.push({ code: 'removed', names: removed });
  // Repris : les points dans l'ordre de pose, renommés si leur contenu change
  const kept = new Set<string>();
  const moves = chunks.flatMap((ch, k) => {
    const c = target.get(k);
    if (!c) return [];
    const was = units.filter((u) => u.from === c.node.id).map((u) => u.node.id);
    const same = was.length === ch.units.length && ch.units.every((u, i) => u.node.id === was[i]);
    if (same) kept.add(c.node.id);
    else p = { ...p, roots: updateNode(p.roots, c.node.id, (n) => ({ ...n, props: { ...n.props, circuitName: finalNames[k] } })) };
    return [{ nodes: ch.units.map((u) => u.node), to: c.node.id }];
  });
  p = applyWiring(p, { boardId: board.id, moves, newCircuits: [], newRcds: 0, loads: [], warnings: [] });
  // Nouveaux circuits : prises, éclairage, puis appareils qui demandent un circuit dédié
  const fresh: NewCircuit[] = [];
  chunks.forEach((ch, k) => {
    if (target.has(k)) return;
    const S = ch.cat === 'lighting' ? SECTION_MIN_NO_SOCKET.value : SECTION_MIN_GENERAL.value;
    const nodes = ch.units.map((u) => u.node);
    fresh.push({ key: 'r' + k, name: finalNames[k], category: ch.cat, nodes, points: ch.units.reduce((s, u) => s + u.points, 0), needs30: true, section: S, rated: breakerFor(S), parent: { board: true } });
  });
  for (const d of dedicatedUnits)
    fresh.push({ key: 'd' + d.node.id, name: t('wire.name.dedicated', { appliance: t('enum.applianceType.' + d.appliance), room: d.room }).trim(), category: 'dedicated', nodes: [d.node], points: 1, needs30: d.needs30, parent: { board: true } });
  if (fresh.length) {
    const placed = placeNewCircuits(p, board, fresh);
    if (placed.newRcds) notes.push({ code: 'newRcd', count: placed.newRcds });
    p = applyWiring(p, { boardId: board.id, moves: [], newCircuits: fresh, newRcds: placed.newRcds, loads: [], warnings: [] });
  }
  // 30 mA : réserve de places libres et, en triphasé, trois groupes ; seulement si le coffret a la place
  const three = /^\s*3/.test(String(p.meta.supply ?? ''));
  if (opts.reserve || three) {
    const rb = realBoards(p).find((b) => b.id === board.id);
    if (rb) {
      const rg = regroupRcds(p, rb, { reserve: opts.reserve ?? 0, minGroups: three ? 3 : 0 });
      p = rg.project;
      if (rg.added) notes.push({ code: rg.unchecked ? 'rcdUnchecked' : 'rcdAdded', count: rg.added });
      if (rg.noRoom) notes.push({ code: 'rcdNoRoom', count: rg.noRoom, rows: rg.size?.rows, perRow: rg.size?.perRow });
    }
  }
  // Phases (réseau triphasé)
  if (three) {
    const ph = spreadPhases(p, realBoards(p).find((b) => b.id === board.id) ?? board, (chain) => isSurveyPart(p, chain));
    p = ph.project;
    if (ph.unknown) notes.push({ code: 'phaseUnknown', count: ph.unknown });
  }
  p = estimateCableLengths(p).project;

  // ——— Résultat ———
  const newIds = new Map<string, string>();
  for (const c of fresh) {
    const q = [...ancestors(p.roots, c.nodes[0].id)].reverse().find((a) => a.kind === 'protection' && a.props.device !== 'rcd');
    if (q) newIds.set(q.id, c.category);
  }
  const reBoard = realBoards(p).find((b) => b.id === board.id) ?? board;
  // 30 mA et phase de chaque circuit avant : un circuit gardé tel quel mais passé sous un autre 30 mA ou sur une autre
  // phase est « déplacé »
  const placeOf = (roots: ElNode[], id: string) => {
    const up = [...ancestors(roots, id)].reverse();
    return up.find((a) => isRcd(a) && a.props.device !== 'rcbo')?.id ?? '';
  };
  const phaseIn = (roots: ElNode[], id: string, self?: ElNode) =>
    [...(self ? [self] : []), ...[...ancestors(roots, id)].reverse()].find((a) => a.kind === 'protection' && PHASES.includes(a.props.phase as Phase))?.props.phase ?? '';
  const circuits: ReorgCircuit[] = [];
  const manual: string[] = [];
  for (const { node, chain } of scopeOf(p, reBoard).circuits) {
    if (isSurveyPart(p, chain)) continue;
    const r = calcCircuit(node, p);
    const kind = newIds.get(node.id) ?? boardCircuits(p, reBoard.id).find((c) => c.id === node.id)?.kind ?? 'sockets';
    const was = findNode(project.roots, node.id);
    const moved = !!was && (placeOf(project.roots, node.id) !== placeOf(p.roots, node.id) || phaseIn(project.roots, node.id, was) !== phaseIn(p.roots, node.id, node));
    const status: ReorgCircuit['status'] = newIds.has(node.id) ? 'new' : taken.has(node.id) && !kept.has(node.id) ? 'changed' : moved ? 'moved' : 'kept';
    const name = String(node.props.circuitName ?? '').trim() || t('wire.unnamed');
    if (status === 'changed' && all(node.children).some((c) => c.kind === 'cable' && num(c.props.length) && c.props.lengthEstimated !== true)) manual.push(name);
    circuits.push({
      id: node.id,
      name,
      category: kind as ReorgCircuit['category'],
      status,
      points: kind === 'lighting' ? all(node.children).filter((c) => c.kind !== 'cable').length : socketCircuitPoints(node).points,
      length: r.length,
      drop: r.checkDropPct,
      dropLimit: r.dropLimit,
      phase: [node, ...[...chain].reverse()].find((a) => a.kind === 'protection' && PHASES.includes(a.props.phase as Phase))?.props.phase as Phase | undefined,
    });
  }
  if (manual.length) notes.push({ code: 'manualLength', names: manual });
  const after = summarize(p, boardId);
  const changed = JSON.stringify(p.roots) !== JSON.stringify(estimatedBefore.roots) || p.loose.length !== project.loose.length;
  return { project: changed ? p : project, before, after, circuits, notes, changed };
}

