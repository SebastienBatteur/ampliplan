import { FILE_FORMAT } from '../brand';
import type { ElNode, NodeKind, PlanPage, Project } from './types';
import { ALLOWED_CHILDREN, defaultProps } from './schema';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Nouvel élément avec les valeurs par défaut du schéma. `survey` : élément d'un relevé d'installation existante, sans
 * les valeurs par défaut qui décident d'un résultat de conformité (SURVEY_UNSET, ADR-0010) : elles restent inconnues.
 */
export function createNode(kind: NodeKind, props: ElNode['props'] = {}, opts: { survey?: boolean } = {}): ElNode {
  return { id: uid(), kind, props: { ...defaultProps(kind, opts), ...props }, children: [] };
}

export function* walk(nodes: ElNode[], parent: ElNode | null = null, depth = 0): Generator<{ node: ElNode; parent: ElNode | null; depth: number }> {
  for (const node of nodes) {
    yield { node, parent, depth };
    yield* walk(node.children, node, depth + 1);
  }
}

export function findNode(nodes: ElNode[], id: string): ElNode | undefined {
  for (const { node } of walk(nodes)) if (node.id === id) return node;
  return undefined;
}

/** Chemin des ancêtres (racine → parent direct), sans le nœud lui-même. */
export function ancestors(nodes: ElNode[], id: string): ElNode[] {
  const path: ElNode[] = [];
  const rec = (list: ElNode[]): boolean => {
    for (const n of list) {
      if (n.id === id) return true;
      path.push(n);
      if (rec(n.children)) return true;
      path.pop();
    }
    return false;
  };
  return rec(nodes) ? path : [];
}

export function findParent(nodes: ElNode[], id: string): ElNode | null {
  const a = ancestors(nodes, id);
  return a.length ? a[a.length - 1] : null;
}

/** Copie modifiée de l'arbre (immutabilité simple : les projets restent petits). */
export function mapTree(nodes: ElNode[], fn: (n: ElNode) => ElNode): ElNode[] {
  return nodes.map((n) => {
    const m = fn(n);
    return { ...m, children: mapTree(m.children, fn) };
  });
}

export function updateNode(nodes: ElNode[], id: string, patch: (n: ElNode) => ElNode): ElNode[] {
  return nodes.map((n) => (n.id === id ? patch(n) : { ...n, children: updateNode(n.children, id, patch) }));
}

export function removeNode(nodes: ElNode[], id: string): ElNode[] {
  return nodes.filter((n) => n.id !== id).map((n) => ({ ...n, children: removeNode(n.children, id) }));
}

export function insertChild(nodes: ElNode[], parentId: string, child: ElNode, index?: number): ElNode[] {
  return updateNode(nodes, parentId, (p) => {
    const children = [...p.children];
    children.splice(index ?? children.length, 0, child);
    return { ...p, children };
  });
}

/** Déplace un nœud parmi ses frères (delta = -1 haut, +1 bas). */
export function moveSibling(nodes: ElNode[], id: string, delta: number): ElNode[] {
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx >= 0) {
    const j = idx + delta;
    if (j < 0 || j >= nodes.length) return nodes;
    const copy = [...nodes];
    [copy[idx], copy[j]] = [copy[j], copy[idx]];
    return copy;
  }
  return nodes.map((n) => ({ ...n, children: moveSibling(n.children, id, delta) }));
}

export function cloneWithNewIds(node: ElNode, ids: Map<string, string> = new Map()): ElNode {
  const id = uid();
  ids.set(node.id, id);
  return { ...node, id, props: { ...node.props }, source: undefined, children: node.children.map((c) => cloneWithNewIds(c, ids)) };
}

/**
 * Protection montée en série dans le même circuit (ex. disjoncteur connecté avec mesure derrière le disjoncteur
 * du circuit) : elle fait partie du circuit au-dessus, ne prend pas de lettre et n'en crée pas un nouveau.
 */
export const isSeries = (n: ElNode): boolean => n.kind === 'protection' && n.props.series === true;

/** Éléments en aval d'un nœud, sans descendre dans un sous-tableau ou une autre protection (sauf en série). */
export function circuitContent(circuit: ElNode): ElNode[] {
  const out: ElNode[] = [];
  const rec = (list: ElNode[]) => {
    for (const c of list) {
      if (c.kind === 'board' || (c.kind === 'protection' && !isSeries(c))) continue;
      out.push(c);
      rec(c.children);
    }
  };
  rec(circuit.children);
  return out;
}

/**
 * Un « circuit terminal » = une protection qui alimente une canalisation menant à des points
 * d'utilisation (et pas seulement un câble d'alimentation vers un sous-tableau).
 */
/**
 * Groupes de circuits sous un différentiel dans un tableau (le « 30 mA » d'un projet neuf) : des tableaux dans l'arbre,
 * mais pas des tableaux réels. Ils n'ont pas de place sur le plan. Un tableau alimenté par un câble (sous-tableau) en est
 * un vrai.
 */
export function boardGroups(roots: ElNode[]): Set<string> {
  const out = new Set<string>();
  const rec = (xs: ElNode[], parent: ElNode | null, inBoard: boolean) => {
    for (const x of xs) {
      if (x.kind === 'board' && inBoard && parent?.kind === 'protection') out.add(x.id);
      rec(x.children, x, inBoard || x.kind === 'board');
    }
  };
  rec(roots, null, false);
  return out;
}

export function isCircuit(n: ElNode): boolean {
  if (n.kind !== 'protection' || isSeries(n)) return false;
  const content = circuitContent(n);
  return content.some((c) => c.kind === 'cable') && content.some((c) => c.kind !== 'cable' && c.kind !== 'protection');
}

/**
 * Insère une protection en série sous `parentId` : elle reprend les enfants du parent qu'elle peut porter
 * (câbles, sous-tableaux, protections) ; le parent ne garde que les autres. Le circuit ne change pas.
 */
export function insertInSeries(nodes: ElNode[], parentId: string, child: ElNode): ElNode[] {
  return updateNode(nodes, parentId, (p) => {
    const allowed = new Set<string>(['cable', 'board', 'protection']);
    const moved = p.children.filter((c) => allowed.has(c.kind));
    return { ...p, children: [...p.children.filter((c) => !allowed.has(c.kind)), { ...child, children: [...child.children, ...moved] }] };
  });
}

export function isRcd(n: ElNode): boolean {
  return n.kind === 'protection' && (n.props.device === 'rcd' || n.props.device === 'rcbo' || Number(n.props.residualCurrent) > 0);
}

export function letterFor(i: number): string {
  let s = '';
  i += 1;
  while (i > 0) {
    const r = (i - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

/**
 * Numérotation belge : chaque circuit reçoit une lettre (A, B, C…), chaque élément
 * du circuit un numéro (A1, A2…). Ce repère est affiché sur l'unifilaire ET sur le plan.
 */
/** Éléments numérotés sur l'unifilaire et le plan (RGIE 3.1.2.1). */
const NUMBERED = new Set(['socket', 'light', 'appliance', 'domotic', 'motor', 'bell', 'detector', 'other']);
/** Commandes : elles prennent le numéro du point qu'elles commandent. */
const COMMANDS = new Set(['switch', 'pushButton', 'relay']);

export function computeNumbering(roots: ElNode[]): Map<string, string> {
  const labels = new Map<string, string>();
  let next = 0;
  const used = new Set<string>();
  for (const { node } of walk(roots)) {
    const fl = String(node.props.fixedLetter ?? '').trim();
    if (fl) used.add(fl.toUpperCase());
  }
  /**
   * RGIE 3.1.2.1 : chaque point lumineux, socle de prise et unité de commande reçoit un numéro dans l'ordre
   * où on le rencontre depuis la protection. Un interrupteur (ou bouton-poussoir, télérupteur) porte
   * la lettre du circuit et le numéro du point qu'il commande.
   *
   * Un appareil branché sur une prise n'est pas un point au sens du RGIE : il prend le numéro de sa prise suivi d'un
   * suffixe (prise A1, appareil A1-1, un 2e appareil A1-2), sans décaler la numérotation des points (choix de
   * l'utilisateur, 5/12/2026).
   */
  const numberCircuit = (circuit: ElNode, letter: string) => {
    labels.set(circuit.id, letter);
    const sep = /\d$/.test(letter) ? '.' : '';
    let k = 0;
    const commands: ElNode[] = [];
    const sub = new Map<string, number>();
    const rec = (list: ElNode[], parent?: ElNode) => {
      for (const c of list) {
        if (c.kind === 'board' || (c.kind === 'protection' && c !== circuit && !isSeries(c))) continue; // sous-tableau : numérotation propre
        const socket = c.kind === 'appliance' && parent?.kind === 'socket' ? labels.get(parent.id) : undefined;
        if (socket) {
          const j = (sub.get(parent!.id) ?? 0) + 1;
          sub.set(parent!.id, j);
          labels.set(c.id, `${socket}-${j}`);
        } else if (NUMBERED.has(c.kind)) labels.set(c.id, `${letter}${sep}${++k}`);
        else if (COMMANDS.has(c.kind)) commands.push(c);
        rec(c.children, c);
      }
    };
    rec(circuit.children);
    // Commandes : numéro du premier point commandé (à travers les va-et-vient, télérupteurs…)
    const firstPoint = (n: ElNode): string | undefined => {
      for (const c of n.children) {
        if (labels.has(c.id) && NUMBERED.has(c.kind)) return labels.get(c.id);
        if (COMMANDS.has(c.kind) || c.kind === 'cable' || c.kind === 'junctionBox' || c.kind === 'transformer') {
          const r = firstPoint(c);
          if (r) return r;
        }
      }
      return undefined;
    };
    for (const c of commands) {
      const r = firstPoint(c);
      labels.set(c.id, r ?? `${letter}${sep}${++k}`);
    }
  };
  for (const { node } of walk(roots)) {
    const fl = String(node.props.fixedLetter ?? '').trim().toUpperCase();
    // Départ vers un sous-tableau (pas un circuit terminal) : seulement la lettre imposée, sans points numérotés
    if (!isCircuit(node)) {
      if (fl && node.kind === 'protection' && !isSeries(node)) labels.set(node.id, fl);
      continue;
    }
    let letter = fl;
    if (!letter) {
      do letter = letterFor(next++);
      while (used.has(letter));
    }
    numberCircuit(node, letter);
  }
  return labels;
}

export function emptyPage(name: string): PlanPage {
  return { id: uid(), name, walls: [], openings: [], rects: [], images: [], symbols: [], labels: [] };
}

/**
 * Numéro de dossier proposé automatiquement (RGIE 3.1.2 : « numéro, version et date de la version ») : c'est
 * l'installateur qui le donne, pas l'organisme agréé. Date du projet + 3 caractères au hasard (ex. 2026-11-25-K7Q),
 * modifiable dans l'onglet Projet.
 */
/** Date du jour au format AAAA-MM-JJ, à l'heure locale (et non UTC : un projet créé à 0 h 30 garde sa date). */
export function localIsoDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function autoDocNumber(date: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = new Uint8Array(3);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(rnd);
  else for (let i = 0; i < rnd.length; i++) rnd[i] = Math.floor(Math.random() * 256);
  const day = /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : localIsoDate();
  return day + '-' + [...rnd].map((b) => chars[b % chars.length]).join('');
}

export function emptyProject(): Project {
  const origin = createNode('origin');
  const meter = createNode('meter');
  const main = createNode('protection', { device: 'rcd', ratedCurrent: 40, residualCurrent: 300, poles: '2P', rcdType: 'A' });
  const board = createNode('board', { name: 'Tableau principal' });
  // RGIE 4.2.4.3 b (depuis le 1/6/2023) : prises et éclairage derrière un différentiel 30 mA ; un premier 30 mA
  // est donc prévu, avec son groupe de circuits (même tableau).
  const rcd30 = createNode('protection', { device: 'rcd', ratedCurrent: 40, residualCurrent: 30, poles: '2P', rcdType: 'A' });
  rcd30.children.push(createNode('board', { name: '30 mA' }));
  board.children.push(rcd30);
  // Installation neuve : la prise de terre est à prévoir (barrette de terre au tableau principal et prise de terre),
  // comme dans le modèle « maison type » ; un relevé d'installation existante part d'un tableau vide (newExistingProject)
  const earthBar = createNode('earthBar');
  earthBar.children.push(createNode('earth'));
  board.children.push(earthBar);
  main.children.push(board);
  meter.children.push(main);
  origin.children.push(meter);
  return {
    format: FILE_FORMAT,
    version: 2,
    meta: {
      title: 'Nouveau projet',
      client: { address: { country: 'Belgique' } },
      site: { country: 'Belgique' },
      installer: { address: {} },
      date: localIsoDate(),
      docNumber: autoDocNumber(localIsoDate()),
      supply: '2 x 230V ~ 50Hz',
      earthing: 'TT',
      installationKind: 'new',
      rgieVersion: 'new',
      // Projet créé avec le suivi de la provenance : aucune valeur n'est « historique » (ADR-0010)
      provenanceSince: new Date().toISOString(),
    },
    roots: [origin],
    loose: [],
    plan: { pages: [emptyPage('Rez-de-chaussée')], width: 20000, height: 15000 },
    measurements: {},
  };
}

/** Commandes : ce qui allume ou coupe ce qui est raccordé dessous (interrupteur, bouton-poussoir, télérupteur…). */
const COMMAND_KINDS = new Set<string>(['switch', 'pushButton', 'relay', 'detector']);

/**
 * Chaîne d'un élément : tout ce qui l'alimente (jusqu'à l'origine) et tout ce qu'il alimente.
 * Pour un élément d'un groupe de commande (ex. va-et-vient : 1er interrupteur, 2e interrupteur, lampe), tout le
 * groupe, depuis la première commande : cliquer l'un des trois montre les trois.
 * Sert à mettre la chaîne en évidence quand on sélectionne un élément.
 */
export function chainIds(nodes: ElNode[], id: string | null): Set<string> {
  const out = new Set<string>();
  if (!id) return out;
  const node = findNode(nodes, id);
  if (!node) return out;
  const up = ancestors(nodes, id);
  // Première commande du groupe : on remonte tant que le parent est une commande
  let top = node;
  for (let i = up.length - 1; i >= 0 && COMMAND_KINDS.has(up[i].kind); i--) top = up[i];
  for (const a of up) out.add(a.id);
  for (const { node: n } of walk([top])) out.add(n.id);
  return out;
}

/** Où déposer des éléments par rapport à une cible : sous elle (dernier enfant), juste avant ou juste après elle. */
export type DropWhere = 'in' | 'before' | 'after';

/**
 * Éléments de `ids` sans ceux dont un ancêtre est aussi dans `ids` (un descendant sélectionné suit son parent), dans
 * l'ordre de l'arbre.
 */
export function topLevelIds(nodes: ElNode[], ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const out: string[] = [];
  const rec = (list: ElNode[]) => {
    for (const n of list) {
      if (set.has(n.id)) out.push(n.id);
      else rec(n.children);
    }
  };
  rec(nodes);
  return out;
}

/** Raison d'un dépôt refusé (clé de traduction et paramètres), ou null s'il est permis. */
export interface DropRefusal {
  key: 'drop.self' | 'drop.root' | 'drop.kind' | 'drop.none';
  child?: NodeKind;
  parent?: NodeKind;
}

/**
 * Dépôt de `kinds` (types des éléments déplacés ou collés) par rapport à `targetId` : parent qui les recevra et
 * raison d'un refus. `moved` : éléments déplacés (un élément ne va ni dans lui-même ni dans ses descendants).
 */
export function dropCheck(
  nodes: ElNode[],
  kinds: NodeKind[],
  targetId: string,
  where: DropWhere,
  moved: string[] = [],
): { parent: ElNode | null; refusal: DropRefusal | null } {
  if (!kinds.length) return { parent: null, refusal: { key: 'drop.none' } };
  const target = findNode(nodes, targetId);
  if (!target) return { parent: null, refusal: { key: 'drop.none' } };
  const parent = where === 'in' ? target : findParent(nodes, targetId);
  if (!parent) return { parent: null, refusal: { key: 'drop.root' } };
  for (const id of moved) {
    const m = findNode(nodes, id);
    if (!m) continue;
    if (!findParent(nodes, id)) return { parent, refusal: { key: 'drop.root' } };
    // Ni dans lui-même ni dans un de ses descendants (ni à côté de lui-même)
    if (findNode([m], parent.id) || (where !== 'in' && id === targetId)) return { parent, refusal: { key: 'drop.self' } };
  }
  const bad = kinds.find((k) => !ALLOWED_CHILDREN[parent.kind].includes(k));
  if (bad) return { parent, refusal: { key: 'drop.kind', child: bad, parent: parent.kind } };
  return { parent, refusal: null };
}

/**
 * Déplace les éléments `ids` (dans l'ordre de l'arbre, sous-arbres entiers) sous la cible ou à côté d'elle. Les
 * vérifications sont celles de `dropCheck` (faites avant) ; ici, seulement le déplacement.
 */
export function moveNodes(nodes: ElNode[], ids: string[], targetId: string, where: DropWhere): ElNode[] {
  const top = topLevelIds(nodes, ids);
  const moving = top.map((id) => findNode(nodes, id)).filter((n): n is ElNode => !!n);
  if (!moving.length) return nodes;
  let rest = nodes;
  for (const n of moving) rest = removeNode(rest, n.id);
  return insertAt(rest, moving, targetId, where);
}

/** Insère `items` sous la cible (en dernier) ou juste avant / après elle. */
export function insertAt(nodes: ElNode[], items: ElNode[], targetId: string, where: DropWhere): ElNode[] {
  if (where === 'in') return updateNode(nodes, targetId, (p) => ({ ...p, children: [...p.children, ...items] }));
  const parent = findParent(nodes, targetId);
  if (!parent) return nodes;
  return updateNode(nodes, parent.id, (p) => {
    const children = [...p.children];
    const i = children.findIndex((c) => c.id === targetId);
    children.splice(where === 'before' ? i : i + 1, 0, ...items);
    return { ...p, children };
  });
}
