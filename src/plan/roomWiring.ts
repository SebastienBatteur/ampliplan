/**
 * Raccordement des éléments ajoutés à une pièce (fonctions pures, testées) : Voltaplan propose pour chaque élément du
 * kit un circuit existant, un nouveau circuit ou « non raccordé », l'utilisateur relit et change, puis on applique.
 *
 * Règles suivies, toutes référencées dans src/regulations/be/values.ts et contrôlées ensuite par le moteur RGIE :
 *  - circuit dédié pour les appareils de la liste de 5.2.1.2 (cuisinière, four, taque, lave-linge, sèche-linge,
 *    lave-vaisselle, borne) et ceux qui peuvent dépasser 2 600 W : un nouveau circuit par appareil ;
 *  - au plus 8 socles par circuit de prises, les appareils fixes comptant comme un socle (5.3.5.2 b, même comptage que
 *    le contrôle) ;
 *  - prises, éclairage, local humide et appareils de lavage sous un différentiel 30 mA (4.2.4.3 b), et au plus 8
 *    circuits terminaux par 30 mA (4.2.4.3 b) ; sinon un nouveau différentiel 30 mA de type A (5.3.5.3 a) ;
 *  - nouveau circuit : section minimale (2,5 mm² ; 1,5 mm² sans socle, 5.2.1.2 et tableau 5.1) et calibre maximal du
 *    disjoncteur pour cette section (tableau 4.11). Circuit dédié : section et calibre laissés vides (ils dépendent
 *    de la puissance de l'appareil). Rien d'autre n'est rempli : les données manquantes restent signalées.
 *
 *  - un disjoncteur resté vide (ses points supprimés) qui porte le nom du nouveau circuit est réutilisé ;
 *  - chute de tension : longueurs estimées d'après le plan (src/calc/cableLength.ts) et même calcul que le contrôle
 *    R-VDROP (src/calc/electrical.ts, limites usuelles de l'IEC 60364-5-52 annexe G) ; un circuit existant qui
 *    dépasserait la limite avec les nouveaux points n'est pas proposé, et un dépassement est signalé avant d'appliquer.
 *
 * Le RGIE ne fixe pas de nombre de points pour l'éclairage : aucune limite n'est appliquée. Un circuit propre au local
 * humide est un choix de Voltaplan, pas une exigence.
 */
import { completeCreated } from '../model/contextProps';
import { ancestors, createNode, findNode, isCircuit, isRcd, uid } from '../model/tree';
import { emptyCircuits } from '../model/cleanup';
import { estimateCableLengths } from '../calc/cableLength';
import { calcCircuit } from '../calc/electrical';
import type { ElNode, PlanPage, Project, Pt } from '../model/types';
import { pointInPolygon } from './roomZone';
import { RCD30_APPLIANCES } from '../model/schema';
import { dedicatedNeed, socketCircuitPoints } from '../rules/be/rgie';
import { CIRCUITS_PER_RCD30_MAX, RCD_HIGH_SENSITIVITY, SECTION_MIN_GENERAL, SECTION_MIN_NO_SOCKET, SOCKETS_PER_CIRCUIT_MAX, TABLE_4_11 } from '../regulations/be/values';

type T = (key: string, params?: Record<string, string | number>) => string;

/** Élément du kit ajouté (non raccordé) : ses racines dans `project.loose`. */
export interface WireItem {
  key: string;
  nodes: ElNode[];
}

export type Category = 'lighting' | 'sockets' | 'dedicated' | 'none';

export interface ItemInfo {
  key: string;
  category: Category;
  /** Points au sens de 5.3.5.2 b (tous les exemplaires). */
  points: number;
  /** Sous un 30 mA (4.2.4.3 b). */
  needs30: boolean;
  /** Type de l'appareil d'un circuit dédié. */
  appliance?: string;
}

/** Cible d'un élément : non raccordé, nouveau circuit, ou circuit existant (`c:<id de la protection>`). */
export type Target = 'loose' | 'new' | `c:${string}`;

const n = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
const all = (xs: ElNode[]): ElNode[] => xs.flatMap((x) => [x, ...all(x.children)]);
export const under30 = (chain: ElNode[]) => chain.some((a) => isRcd(a) && (n(a.props.residualCurrent) ?? Infinity) <= RCD_HIGH_SENSITIVITY.value);

/** Circuit de prises fictif : pour compter les points d'un élément comme le contrôle. */
const pointsOf = (nodes: ElNode[]) => {
  const cable = createNode('cable');
  cable.children = nodes;
  const prot = createNode('protection');
  prot.children = [cable];
  return socketCircuitPoints(prot).points;
};

export function itemInfo(it: WireItem): ItemInfo {
  const nodes = all(it.nodes);
  const appliances = nodes.filter((x) => x.kind === 'appliance' || x.kind === 'motor');
  const dedicated = appliances.find((a) => dedicatedNeed(a) !== 'no');
  const wet = nodes.some((x) => x.props.wetRoom === 'yes');
  const rcd30App = appliances.some((a) => RCD30_APPLIANCES.has(String(a.props.applianceType)));
  const points = pointsOf(it.nodes);
  if (dedicated) return { key: it.key, category: 'dedicated', points, needs30: wet || rcd30App, appliance: String(dedicated.props.applianceType ?? dedicated.kind) };
  // Prise TV, prise de données… : pas un point d'utilisation d'un circuit électrique
  if (!nodes.some((x) => ['socket', 'light', 'appliance', 'motor'].includes(x.kind))) return { key: it.key, category: 'none', points: 0, needs30: false };
  const category = nodes.some((x) => x.kind === 'socket' || x.kind === 'appliance' || x.kind === 'motor') ? 'sockets' : 'lighting';
  return { key: it.key, category, points, needs30: true };
}

// ————— Tableaux et circuits existants —————

/**
 * Tableaux « réels » : un groupe de circuits sous un différentiel d'un tableau (le « 30 mA » d'un projet neuf) n'en est
 * pas un ; un tableau alimenté par un câble (sous-tableau) en est un.
 */
export function realBoards(project: Project): ElNode[] {
  const out: ElNode[] = [];
  const rec = (xs: ElNode[], parent: ElNode | null, inBoard: boolean) => {
    for (const x of xs) {
      const group = x.kind === 'board' && inBoard && !!parent && parent.kind === 'protection';
      if (x.kind === 'board' && !group) out.push(x);
      rec(x.children, x, inBoard || x.kind === 'board');
    }
  };
  rec(project.roots, null, false);
  return out;
}

export interface CircuitInfo {
  id: string;
  name: string;
  kind: 'lighting' | 'sockets' | 'dedicated';
  /** Points au sens de 5.3.5.2 b, et nombre de socles. */
  points: number;
  sockets: number;
  under30: boolean;
  /** Emplacements des points du circuit. */
  rooms: string[];
  /** Points d'utilisation du circuit (ids). */
  loadIds: string[];
}

const is30 = (x: ElNode) => isRcd(x) && (n(x.props.residualCurrent) ?? Infinity) <= RCD_HIGH_SENSITIVITY.value;

interface Rcd30 {
  node: ElNode;
  /** Circuits terminaux qu'il protège (4.2.4.3 b : 8 au plus). */
  count: number;
  /** Différentiels 30 mA qui le contiennent (en amont), dans le tableau ou avant lui. */
  enclosing: string[];
  /** Différentiel de répartition dans le tableau (peut recevoir de nouveaux circuits) ; sinon en amont du tableau. */
  inBoard: boolean;
}

export interface Scope {
  circuits: { node: ElNode; chain: ElNode[] }[];
  rcds: Rcd30[];
}

/**
 * Circuits et 30 mA d'un tableau (sans entrer dans un autre tableau réel). La chaîne commence par l'amont du tableau :
 * un circuit d'un sous-tableau alimenté sous un 30 mA est protégé par lui. Un disjoncteur différentiel (protection d'un
 * seul circuit) ne reçoit jamais de nouveau circuit.
 */
export function scopeOf(project: Project, board: ElNode): Scope {
  const circuits: Scope['circuits'] = [];
  const upstream = ancestors(project.roots, board.id);
  const countOf = (x: ElNode) => all(x.children).filter(isCircuit).length;
  const rcds: Rcd30[] = upstream.filter(is30).map((x, i, arr) => ({ node: x, count: countOf(x), enclosing: arr.slice(0, i).map((y) => y.id), inBoard: false }));
  const rec = (x: ElNode, chain: ElNode[]) => {
    for (const c of x.children) {
      if (c.kind === 'board' && x.kind !== 'protection') continue; // sous-tableau (alimenté par un câble) : hors de ce tableau
      if (isCircuit(c)) circuits.push({ node: c, chain: [...chain, c] });
      else if (is30(c) && c.props.device !== 'rcbo') rcds.push({ node: c, count: countOf(c), enclosing: chain.filter(is30).map((y) => y.id), inBoard: true });
      rec(c, [...chain, c]);
    }
  };
  rec(board, [...upstream, board]);
  return { circuits, rcds };
}

export function boardCircuits(project: Project, boardId: string): CircuitInfo[] {
  const board = realBoards(project).find((b) => b.id === boardId);
  if (!board) return [];
  return scopeOf(project, board).circuits.map(({ node, chain }) => {
    const content = all(node.children);
    const { sockets, points } = socketCircuitPoints(node);
    const ded = content.some((c) => (c.kind === 'appliance' || c.kind === 'motor') && dedicatedNeed(c) === 'yes');
    return {
      id: node.id,
      name: String(node.props.circuitName ?? '').trim(),
      kind: ded ? 'dedicated' : sockets || content.some((c) => c.kind === 'appliance' || c.kind === 'motor') ? 'sockets' : 'lighting',
      points,
      sockets,
      under30: under30(chain),
      rooms: [...new Set(content.map((c) => (c.location ?? '').trim()).filter(Boolean))],
      loadIds: content.filter((c) => c.kind !== 'cable' && c.kind !== 'junctionBox').map((c) => c.id),
    };
  });
}

// ————— Chute de tension —————

/** Chute de tension d'un circuit (valeur comparée par le contrôle R-VDROP) et sa limite, longueurs estimées d'après le plan. */
export function circuitDrop(project: Project, circuitId: string): { pct: number; limit: number } | undefined {
  const est = estimateCableLengths(project).project;
  const c = findNode(est.roots, circuitId);
  if (!c) return undefined;
  const r = calcCircuit(c, est);
  return r.checkDropPct === undefined ? undefined : { pct: r.checkDropPct, limit: r.dropLimit };
}

/** Projet où ces points (non raccordés) sont ajoutés au circuit. */
const withNodes = (project: Project, circuitId: string, nodes: ElNode[]) =>
  applyWiring(project, { boardId: circuitId, moves: [{ nodes, to: circuitId }], newCircuits: [], newRcds: 0, loads: [], warnings: [] });

/** Le circuit reste sous sa limite de chute de tension avec ces points (vrai si elle ne peut pas être calculée). */
const dropOk = (project: Project, circuitId: string, nodes: ElNode[]) => {
  const d = circuitDrop(withNodes(project, circuitId, nodes), circuitId);
  return !d || d.pct <= d.limit;
};

/** Disjoncteurs vides du tableau (sans entrer dans un sous-tableau), avec leur chaîne depuis l'origine. */
export function emptyOf(project: Project, board: ElNode): { node: ElNode; chain: ElNode[] }[] {
  const reals = new Set(realBoards(project).map((b) => b.id));
  return emptyCircuits(project)
    .map((node) => ({ node, chain: [...ancestors(project.roots, node.id), node] }))
    .filter(({ chain }) => [...chain].reverse().find((a) => reals.has(a.id))?.id === board.id);
}

// ————— Proposition —————

export interface RoomCtx {
  name: string;
  wet: boolean;
  /** Installation existante : rien n'est raccordé par défaut (on ne suppose pas le câblage d'un relevé). */
  existing?: boolean;
  /** Page et contour de la pièce : un circuit n'est « de la pièce » humide que si ses points posés y sont. */
  page?: PlanPage;
  polygon?: Pt[];
}

const MAX = SOCKETS_PER_CIRCUIT_MAX.value;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Cible proposée pour chaque élément du kit. */
export function proposeWiring(project: Project, boardId: string | null, items: WireItem[], room: RoomCtx): Record<string, Target> {
  const out: Record<string, Target> = {};
  const infos = items.map(itemInfo);
  const circuits = boardId ? boardCircuits(project, boardId) : [];
  // Même nom de pièce ; pour un local humide, il faut en plus que tous les points posés du circuit, sur toutes les
  // pages, soient dans son contour (deux salles de bain nommées « SDB » ne partagent pas un circuit par erreur).
  // L'éclairage n'est pas concerné : un circuit d'éclairage dessert couramment plusieurs pièces.
  const placedInside = (c: CircuitInfo) => {
    const here = room.page;
    const poly = room.polygon;
    if (!here || !poly || poly.length < 3) return false;
    const ids = new Set(c.loadIds);
    let inside = 0;
    for (const pg of project.plan.pages) {
      const syms = (pg.id === here.id ? here : pg).symbols.filter((x) => ids.has(x.nodeId));
      if (!syms.length) continue;
      if (pg.id !== here.id || !syms.every((x) => pointInPolygon(x.pos, poly))) return false;
      inside += syms.length;
    }
    return inside > 0;
  };
  const ownRoom = (c: CircuitInfo) => c.rooms.length > 0 && c.rooms.every((r) => same(r, room.name)) && (!room.wet || placedInside(c));
  for (const i of infos) out[i.key] = room.existing || i.category === 'none' || !boardId ? 'loose' : 'new';
  if (room.existing || !boardId) return out;

  // Éclairage : un circuit d'éclairage existant (sous 30 mA), celui de la pièce d'abord, sinon le moins chargé
  const lights = circuits.filter((c) => c.kind === 'lighting' && c.under30).sort((a, b) => Number(ownRoom(b)) - Number(ownRoom(a)) || a.points - b.points);
  const lightNodes = items.filter((_, k) => infos[k].category === 'lighting').flatMap((it) => it.nodes);
  const light = lightNodes.length ? lights.find((c) => dropOk(project, c.id, lightNodes)) : undefined;
  for (const i of infos) if (i.category === 'lighting' && light) out[i.key] = `c:${light.id}`;

  // Prises : circuits de la pièce d'abord (élément par élément, 8 points au plus) ; puis, si tout le reste tient dans
  // un seul circuit d'une autre pièce, celui-là (pas pour un local humide : son propre circuit) ; sinon nouveau circuit
  const socks = circuits.filter((c) => c.kind === 'sockets' && c.under30);
  const used = new Map<string, number>();
  const usedNodes = new Map<string, ElNode[]>();
  const nodesOf = new Map(items.map((it) => [it.key, it.nodes]));
  const room1 = socks.filter(ownRoom);
  const rest: ItemInfo[] = [];
  for (const i of infos.filter((x) => x.category === 'sockets')) {
    const mine = nodesOf.get(i.key) ?? [];
    const c = room1.find((x) => x.points + (used.get(x.id) ?? 0) + i.points <= MAX && dropOk(project, x.id, [...(usedNodes.get(x.id) ?? []), ...mine]));
    if (c) {
      out[i.key] = `c:${c.id}`;
      used.set(c.id, (used.get(c.id) ?? 0) + i.points);
      usedNodes.set(c.id, [...(usedNodes.get(c.id) ?? []), ...mine]);
    } else rest.push(i);
  }
  const total = rest.reduce((s, i) => s + i.points, 0);
  if (rest.length && !room.wet) {
    const restNodes = rest.flatMap((i) => nodesOf.get(i.key) ?? []);
    const other = socks
      .filter((c) => !ownRoom(c) && c.points + total <= MAX)
      .sort((a, b) => a.points - b.points)
      .find((c) => dropOk(project, c.id, restNodes));
    if (other) for (const i of rest) out[i.key] = `c:${other.id}`;
  }
  return out;
}

// ————— Plan de raccordement (après relecture) —————

export interface NewCircuit {
  key: string;
  name: string;
  category: Exclude<Category, 'none'>;
  nodes: ElNode[];
  points: number;
  needs30: boolean;
  section?: number;
  rated?: number;
  /** Différentiel 30 mA existant (id), nouveau différentiel (index), ou directement dans le tableau. */
  parent: { rcd: string } | { newRcd: number } | { board: true };
}

export type WireWarning =
  | { code: 'socketMax'; circuit: string; count: number }
  | { code: 'dedicated'; item: string; circuit: string }
  | { code: 'intoDedicated'; item: string; circuit: string }
  | { code: 'rcd30Max'; rcd: string; count: number }
  | { code: 'rcd30'; item: string; circuit: string }
  | { code: 'newRcd'; count: number }
  | { code: 'loose'; count: number }
  | { code: 'vdrop'; id: string; name: string; isNew: boolean; pct: number; limit: number };

export interface Load {
  /** Circuit existant (id) ou nouveau (clé). */
  id: string;
  name: string;
  isNew: boolean;
  before: number;
  after: number;
  /** Limite de points (circuit avec socles), sinon aucune. */
  max?: number;
  /** Disjoncteur resté vide réutilisé pour un nouveau circuit. */
  reused?: boolean;
  /** Chute de tension estimée d'après le plan après raccordement (%) et sa limite. */
  drop?: number;
  dropLimit?: number;
}

export interface WirePlan {
  boardId: string | null;
  moves: { nodes: ElNode[]; to: string }[];
  newCircuits: NewCircuit[];
  newRcds: number;
  loads: Load[];
  warnings: WireWarning[];
}

/** Calibre maximal du disjoncteur pour une section (tableau 4.11). */
export const breakerFor = (section: number) => TABLE_4_11.value.find((r) => r[0] === section)?.[2];

export function planWiring(project: Project, boardId: string | null, items: WireItem[], targets: Record<string, Target>, room: RoomCtx, t: T): WirePlan {
  const board = boardId ? realBoards(project).find((b) => b.id === boardId) : undefined;
  const plan: WirePlan = { boardId: board?.id ?? null, moves: [], newCircuits: [], newRcds: 0, loads: [], warnings: [] };
  const circuits = board ? boardCircuits(project, board.id) : [];
  const byId = new Map(circuits.map((c) => [c.id, c]));
  const added = new Map<string, number>();
  let loose = 0;
  const newOf = (cat: NewCircuit['category'], name: string, needs30: boolean): NewCircuit => {
    const nc: NewCircuit = { key: 'n' + plan.newCircuits.length, name, category: cat, nodes: [], points: 0, needs30, parent: { board: true } };
    plan.newCircuits.push(nc);
    return nc;
  };
  let lighting: NewCircuit | null = null;
  let sockets: NewCircuit | null = null;
  for (const it of items) {
    const info = itemInfo(it);
    const tg = board ? targets[it.key] ?? 'loose' : 'loose';
    if (tg === 'loose' || info.category === 'none') {
      loose += it.nodes.length;
      continue;
    }
    if (tg.startsWith('c:')) {
      const c = byId.get(tg.slice(2));
      if (!c) {
        loose += it.nodes.length;
        continue;
      }
      plan.moves.push({ nodes: it.nodes, to: c.id });
      added.set(c.id, (added.get(c.id) ?? 0) + info.points);
      if (info.category === 'dedicated') plan.warnings.push({ code: 'dedicated', item: it.key, circuit: c.id });
      else if (c.kind === 'dedicated') plan.warnings.push({ code: 'intoDedicated', item: it.key, circuit: c.id });
      if (info.needs30 && !c.under30) plan.warnings.push({ code: 'rcd30', item: it.key, circuit: c.id });
      continue;
    }
    // Nouveau circuit
    if (info.category === 'dedicated') {
      for (const node of it.nodes) {
        const name = t('wire.name.dedicated', { appliance: t('enum.applianceType.' + info.appliance), room: room.name });
        const nc = newOf('dedicated', name, info.needs30);
        nc.nodes.push(node);
        nc.points = pointsOf([node]);
      }
      continue;
    }
    if (info.category === 'lighting') {
      lighting ??= newOf('lighting', t('wire.name.lighting', { room: room.name }), true);
      lighting.nodes.push(...it.nodes);
      lighting.points += info.points;
      continue;
    }
    if (!sockets || sockets.points + info.points > MAX) sockets = newOf('sockets', t('wire.name.sockets', { room: room.name }), true);
    sockets.nodes.push(...it.nodes);
    sockets.points += info.points;
  }
  // Deux circuits de prises ou plus pour la pièce : numérotés
  const sockNew = plan.newCircuits.filter((c) => c.category === 'sockets');
  if (sockNew.length > 1) sockNew.forEach((c, i) => (c.name += ` (${i + 1})`));
  const hasSocket = (xs: ElNode[]) => all(xs).some((y) => y.kind === 'socket');
  for (const c of plan.newCircuits) {
    // Section et calibre : seulement quand ils ne dépendent pas d'une puissance (pas pour un circuit dédié) ; selon la
    // présence réelle d'un socle (hotte seule : circuit sans socle)
    if (c.category === 'dedicated') continue;
    c.section = hasSocket(c.nodes) ? SECTION_MIN_GENERAL.value : SECTION_MIN_NO_SOCKET.value;
    c.rated = breakerFor(c.section);
  }
  // Disjoncteur resté vide du même nom (points supprimés, pièce rééquipée…) : réutilisé plutôt qu'un doublon
  const reusedLoads: Load[] = [];
  if (board) {
    const free = emptyOf(project, board);
    plan.newCircuits = plan.newCircuits.filter((c) => {
      const k = free.findIndex((e) => same(String(e.node.props.circuitName ?? ''), c.name) && (!c.needs30 || under30(e.chain)));
      if (k < 0) return true;
      const e = free.splice(k, 1)[0];
      plan.moves.push({ nodes: c.nodes, to: e.node.id });
      reusedLoads.push({ id: e.node.id, name: c.name, isNew: false, reused: true, before: 0, after: c.points, max: hasSocket(c.nodes) ? MAX : undefined });
      return false;
    });
  }
  if (board) {
    const placed = placeNewCircuits(project, board, plan.newCircuits, reusedLoads.map((l) => l.id));
    plan.newRcds = placed.newRcds;
    plan.warnings.push(...placed.warnings);
  }
  for (const [id, a] of added) {
    const c = byId.get(id)!;
    const movedSocket = plan.moves.some((m) => m.to === id && all(m.nodes).some((x) => x.kind === 'socket'));
    // Limite de 8 : seulement pour un circuit qui alimente un socle (déjà, ou avec ce qu'on y ajoute)
    const withSockets = c.sockets > 0 || movedSocket;
    plan.loads.push({ id, name: c.name, isNew: false, before: c.points, after: c.points + a, max: withSockets ? MAX : undefined });
    if (withSockets && c.points + a > MAX) plan.warnings.push({ code: 'socketMax', circuit: id, count: c.points + a });
  }
  plan.loads.push(...reusedLoads);
  for (const c of plan.newCircuits)
    plan.loads.push({ id: c.key, name: c.name, isNew: true, before: 0, after: c.points, max: hasSocket(c.nodes) ? MAX : undefined });
  // Chute de tension après raccordement, longueurs estimées d'après le plan
  if (board && plan.loads.length) {
    const est = estimateCableLengths(applyWiring(project, plan)).project;
    const circuitOf = (l: Load) => {
      if (!l.isNew) return findNode(est.roots, l.id);
      const first = plan.newCircuits.find((c) => c.key === l.id)?.nodes[0];
      return first ? [...ancestors(est.roots, first.id)].reverse().find((a) => a.kind === 'protection' && a.props.device !== 'rcd') : undefined;
    };
    for (const l of plan.loads) {
      const c = circuitOf(l);
      const r = c && calcCircuit(c, est);
      if (r?.checkDropPct === undefined) continue;
      l.drop = r.checkDropPct;
      l.dropLimit = r.dropLimit;
      if (r.checkDropPct > r.dropLimit) plan.warnings.push({ code: 'vdrop', id: l.id, name: l.name, isNew: l.isNew, pct: r.checkDropPct, limit: r.dropLimit });
    }
  }
  if (loose) plan.warnings.push({ code: 'loose', count: loose });
  return plan;
}

/**
 * Place de nouveaux circuits dans le tableau (modifie `parent`) : différentiels 30 mA de répartition existants tant
 * qu'eux et ceux qui les contiennent protègent moins de 8 circuits (4.2.4.3 b), puis nouveaux différentiels. Un circuit
 * ajouté compte pour chaque 30 mA en amont ; `reused` : disjoncteurs vides qui redeviennent des circuits.
 */
export function placeNewCircuits(project: Project, board: ElNode, circuits: NewCircuit[], reused: string[] = []): { newRcds: number; warnings: WireWarning[] } {
  const warnings: WireWarning[] = [];
  const LIM = CIRCUITS_PER_RCD30_MAX.value;
  const rcds = scopeOf(project, board).rcds.map((r) => ({ ...r }));
  const byRcd = new Map(rcds.map((r) => [r.node.id, r]));
  const upstream = rcds.filter((r) => !r.inBoard);
  const bump = (ids: string[]) => ids.forEach((id) => byRcd.get(id) && byRcd.get(id)!.count++);
  for (const id of reused) bump(ancestors(project.roots, id).map((a) => a.id));
  const fresh: number[] = [];
  for (const c of circuits) {
    if (!c.needs30) {
      bump(upstream.map((u) => u.node.id));
      continue;
    }
    const r = rcds.find((x) => x.inBoard && x.count < LIM && x.enclosing.every((id) => (byRcd.get(id)?.count ?? 0) < LIM));
    if (r) {
      bump([r.node.id, ...r.enclosing]);
      c.parent = { rcd: r.node.id };
      continue;
    }
    bump(upstream.map((u) => u.node.id));
    let k = fresh.findIndex((cnt) => cnt < LIM);
    if (k < 0) {
      fresh.push(0);
      k = fresh.length - 1;
    }
    fresh[k]++;
    c.parent = { newRcd: k };
  }
  if (fresh.length) warnings.push({ code: 'newRcd', count: fresh.length });
  // 30 mA en amont du tableau déjà plein : un nouveau différentiel dans le tableau n'y change rien
  for (const u of upstream) if (u.count > LIM) warnings.push({ code: 'rcd30Max', rcd: u.node.id, count: u.count });
  return { newRcds: fresh.length, warnings };
}

/** Applique le plan : nouveaux différentiels et circuits créés, éléments déplacés de « non raccordés » vers leur circuit. */
export function applyWiring(project: Project, plan: WirePlan): Project {
  if (!plan.boardId || (!plan.moves.length && !plan.newCircuits.length)) return project;
  const movedIds = new Set([...plan.moves.flatMap((m) => m.nodes), ...plan.newCircuits.flatMap((c) => c.nodes)].map((x) => x.id));
  // Nœuds créés avec les valeurs établies ci-dessus, puis complétés d'après leur tableau et leur amont (pôles, courbe,
  // pouvoir de coupure, cuivre, nature du courant, conducteurs : src/model/contextProps.ts) ; le reste est à compléter.
  const created = new Set<string>();
  const make = (kind: ElNode['kind'], props: ElNode['props'], children: ElNode[] = []): ElNode => {
    const node = { id: uid(), kind, props, children };
    created.add(node.id);
    return node;
  };
  // Nouveaux différentiels 30 mA (type A au moins, 5.3.5.3 a), avec leur groupe de circuits comme dans un projet neuf ;
  // intensité nominale et pôles repris des autres 30 mA du tableau (completeCreated)
  const rcdGroups = Array.from({ length: plan.newRcds }, () => {
    const group = make('board', { name: '30 mA' });
    return { rcd: make('protection', { device: 'rcd', residualCurrent: RCD_HIGH_SENSITIVITY.value, rcdType: 'A' }, [group]), group };
  });
  const circuitNode = (c: NewCircuit) => {
    const cable = make('cable', c.section ? { section: c.section } : {}, c.nodes);
    return make('protection', { device: 'mcb', circuitName: c.name, ...(c.rated ? { ratedCurrent: c.rated } : {}) }, [cable]);
  };
  const toBoard: ElNode[] = [];
  const toRcd = new Map<string, ElNode[]>();
  for (const c of plan.newCircuits) {
    const node = circuitNode(c);
    if ('rcd' in c.parent) toRcd.set(c.parent.rcd, [...(toRcd.get(c.parent.rcd) ?? []), node]);
    else if ('newRcd' in c.parent) rcdGroups[c.parent.newRcd].group.children.push(node);
    else toBoard.push(node);
  }
  const toCircuit = new Map(plan.moves.map((m) => [m.to, [] as ElNode[]]));
  for (const m of plan.moves) toCircuit.get(m.to)!.push(...m.nodes);

  const rebuild = (xs: ElNode[]): ElNode[] =>
    xs.map((x) => {
      let children = rebuild(x.children);
      if (x.id === plan.boardId) children = [...children, ...rcdGroups.map((g) => g.rcd), ...toBoard];
      const forRcd = toRcd.get(x.id);
      if (forRcd) {
        // Groupe de circuits du différentiel (tableau « 30 mA » d'un projet neuf), sinon directement sous lui
        const gi = children.findIndex((c) => c.kind === 'board');
        if (gi >= 0) children = children.map((c, i) => (i === gi ? { ...c, children: [...c.children, ...forRcd] } : c));
        else children = [...children, ...forRcd];
      }
      const forCircuit = toCircuit.get(x.id);
      if (forCircuit) {
        // Sous le câble du circuit (le premier), sinon sous la protection
        const ci = children.findIndex((c) => c.kind === 'cable');
        if (ci >= 0) children = children.map((c, i) => (i === ci ? { ...c, children: [...c.children, ...forCircuit] } : c));
        else children = [...children, ...forCircuit];
      }
      return { ...x, children };
    });
  return completeCreated({ ...project, roots: rebuild(project.roots), loose: project.loose.filter((x) => !movedIds.has(x.id)) }, created);
}
