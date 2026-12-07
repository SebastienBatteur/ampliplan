/**
 * Valeurs proposées pour un élément créé (à la main, par l'équipement d'une pièce ou par la réorganisation) d'après ce
 * qui l'entoure. En conception seulement : dans un relevé d'installation existante, rien n'est proposé (ADR-0010).
 *
 *  - Disjoncteur : pôles, courbe et pouvoir de coupure des autres disjoncteurs du même tableau (la valeur la plus
 *    fréquente : même gamme) ; à défaut, pôles selon le réseau (1P+N en 3N × 400 V, 2P en 2 × 230 V et 3 × 230 V) et
 *    valeurs par défaut du schéma (courbe C, 3 kA, comme un disjoncteur ajouté à la main).
 *  - Différentiel : intensité, pôles et type des autres 30 mA du tableau ; à défaut 40 A, 2P, type A (5.3.5.3 a).
 *  - Câble : âme en cuivre ; courant continu en aval d'un panneau, d'un onduleur ou d'une batterie, alternatif
 *    sinon ; nombre de conducteurs (terre comprise, comme « 3G2,5 ») d'après les pôles de la protection qui le précède :
 *    3 en monophasé, 4 en 3P, 5 en 3P+N ou 4P ; section d'après le calibre de cette protection : la plus petite du
 *    tableau 4.11 (RGIE 4.4.1.4) qui l'admet, sans descendre sous 2,5 mm² (5.2.1.2), ni sous 1,5 mm² pour un circuit
 *    sans socle de prise (tableau 5.1). En courant continu, ni conducteurs ni section ne sont déduits.
 */
import type { ElNode, Project, PropValue } from './types';
import { ancestors, findNode, isSeries, walk } from './tree';
import { PROP_SCHEMAS } from './schema';
import { SECTION_MIN_GENERAL, SECTION_MIN_NO_SOCKET, TABLE_4_11 } from '../regulations/be/values';

type Props = Record<string, PropValue>;

const schemaDefault = (key: string): PropValue | undefined => PROP_SCHEMAS.protection?.find((d) => d.key === key)?.default;

/** Conducteurs d'un câble (terre comprise) selon les pôles de la protection : 3, 4 ou 5 ; inconnu sinon. */
export function conductorsFor(poles: unknown): number | undefined {
  const p = String(poles ?? '');
  if (p === '1P' || p === '1P+N' || p === '2P') return 3;
  if (p === '3P') return 4;
  if (p === '3P+N' || p === '4P') return 5;
  return undefined;
}

/**
 * Section d'un câble d'après le calibre de sa protection (tableau 4.11 : colonne fusible ou disjoncteur) et le minimum
 * du 5.2.1.2 (`noSocket` : circuit sans socle de prise, connu comme tel). Calibre inconnu ou hors tableau : rien.
 */
export function sectionFor(rated: unknown, device: unknown, noSocket = false): number | undefined {
  const a = Number(rated);
  if (!(a > 0)) return undefined;
  const min = noSocket ? SECTION_MIN_NO_SOCKET.value : SECTION_MIN_GENERAL.value;
  const row = TABLE_4_11.value.find(([s, fuse, mcb]) => s >= min && (device === 'fuse' ? fuse : mcb) >= a);
  return row?.[0];
}

const LOADS = new Set(['socket', 'light', 'appliance', 'motor']);
/** Circuit sans socle de prise : des points d'utilisation connus, aucun socle. */
const noSocketBelow = (cable: ElNode) => {
  const below = [...walk(cable.children)].map((x) => x.node);
  return below.some((x) => LOADS.has(x.kind)) && !below.some((x) => x.kind === 'socket');
};

/** Pôles d'un circuit monophasé selon le réseau. */
export function singlePhasePoles(supply: unknown): string {
  return /^\s*(?:[13]\s*N|.*400\s*V)/i.test(String(supply ?? '')) ? '1P+N' : '2P';
}

const DC_SOURCES = new Set(['solarPanel', 'inverter', 'battery']);

/** Valeur la plus fréquente de `key` parmi les nœuds. */
function mostCommon(nodes: ElNode[], key: string): PropValue | undefined {
  const counts = new Map<string, { v: PropValue; n: number }>();
  for (const x of nodes) {
    const v = x.props[key];
    if (v === undefined || v === '') continue;
    const k = String(v);
    counts.set(k, { v, n: (counts.get(k)?.n ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.v;
}

/** Protections du même tableau (le plus proche au-dessus, groupes « 30 mA » compris), hors `exclude`. */
function boardPeers(chain: ElNode[], exclude: Set<string>): ElNode[] {
  // Tableau réel : le plus haut des tableaux consécutifs sans câble entre eux (un groupe « 30 mA » est dans son tableau)
  let board: ElNode | undefined;
  for (let i = chain.length - 1; i >= 0; i--) {
    const a = chain[i];
    if (a.kind === 'cable') break;
    if (a.kind === 'board') board = a;
  }
  if (!board) return [];
  const out: ElNode[] = [];
  const rec = (xs: ElNode[]) => {
    for (const x of xs) {
      if (exclude.has(x.id) || x.kind === 'cable') continue;
      if (x.kind === 'protection' && !isSeries(x)) out.push(x);
      rec(x.children);
    }
  };
  rec(board.children);
  return out;
}

/**
 * Propriétés proposées pour `node`, placé sous la chaîne `chain` (de l'origine à son parent). `exclude` : autres
 * éléments créés en même temps (ils ne servent pas de modèle).
 */
export function contextProps(project: Project, chain: ElNode[], node: ElNode, exclude: Set<string> = new Set()): Props {
  const out: Props = {};
  if (node.kind === 'protection') {
    const device = String(node.props.device ?? 'mcb');
    const peers = boardPeers(chain, exclude).filter((x) => String(x.props.device ?? 'mcb') === device);
    if (device === 'mcb' || device === 'rcbo') {
      const single = peers.filter((x) => !/^[34]/.test(String(x.props.poles ?? '')));
      out.poles = mostCommon(single, 'poles') ?? singlePhasePoles(project.meta.supply);
      out.curve = mostCommon(peers, 'curve') ?? schemaDefault('curve');
      out.breakingCapacity = mostCommon(peers, 'breakingCapacity') ?? schemaDefault('breakingCapacity');
    }
    if (device === 'rcd') {
      const same = peers.filter((x) => String(x.props.residualCurrent) === String(node.props.residualCurrent ?? ''));
      out.ratedCurrent = mostCommon(same, 'ratedCurrent') ?? 40;
      out.poles = mostCommon(same.filter((x) => !/^[34]/.test(String(x.props.poles ?? ''))), 'poles') ?? '2P';
      out.rcdType = mostCommon(same, 'rcdType') ?? 'A';
    }
  }
  if (node.kind === 'cable') {
    out.material = 'Cu';
    const dc = chain.some((a) => DC_SOURCES.has(a.kind));
    out.current = dc ? 'dc' : 'ac';
    if (!dc) {
      const prot = [...chain].reverse().find((a) => a.kind === 'protection' && a.props.device !== 'rcd');
      const c = conductorsFor(prot?.props.poles);
      if (c !== undefined) out.conductors = c;
      const s = sectionFor(prot?.props.ratedCurrent, prot?.props.device ?? 'mcb', noSocketBelow(node));
      if (s !== undefined) out.section = s;
    }
  }
  return out;
}

/**
 * Complète les éléments `ids` créés automatiquement : chaque propriété absente reçoit la valeur proposée (celles déjà
 * écrites, comme la section ou le calibre, sont gardées). Parents d'abord : le câble suit les pôles de son disjoncteur.
 */
export function completeCreated(project: Project, ids: Set<string>): Project {
  if (!ids.size) return project;
  let roots = project.roots;
  const order = [...walk(roots)].filter((x) => ids.has(x.node.id)).map((x) => x.node.id);
  for (const id of order) {
    const node = findNode(roots, id);
    if (!node) continue;
    const chain = ancestors(roots, id);
    const ctx = contextProps({ ...project, roots }, chain, node, ids);
    const missing = Object.fromEntries(Object.entries(ctx).filter(([k]) => node.props[k] === undefined || node.props[k] === ''));
    if (!Object.keys(missing).length) continue;
    roots = replace(roots, id, { ...node, props: { ...node.props, ...missing } });
  }
  return roots === project.roots ? project : { ...project, roots };
}

function replace(nodes: ElNode[], id: string, next: ElNode): ElNode[] {
  return nodes.map((n) => (n.id === id ? next : n.children.length ? { ...n, children: replace(n.children, id, next) } : n));
}

/**
 * Pôles ou calibre d'une protection changés : les câbles qui en partent (directement sous elle, en alternatif) suivent,
 * pour le nombre de conducteurs comme pour la section, s'ils avaient la valeur déduite des anciennes données ou aucune
 * (une valeur changée à la main est gardée). `before` : propriétés de la protection avant le changement.
 */
export function cablesFollow(node: ElNode, before: Props): ElNode {
  const was = { conductors: conductorsFor(before.poles), section: undefined as number | undefined };
  const now = { conductors: conductorsFor(node.props.poles), section: undefined as number | undefined };
  const children = node.children.map((c) => {
    if (c.kind !== 'cable' || c.props.current === 'dc') return c;
    const noSocket = noSocketBelow(c);
    was.section = sectionFor(before.ratedCurrent, before.device ?? 'mcb', noSocket);
    now.section = sectionFor(node.props.ratedCurrent, node.props.device ?? 'mcb', noSocket);
    const props = { ...c.props };
    for (const k of ['conductors', 'section'] as const) {
      if (now[k] === undefined || was[k] === now[k]) continue;
      if (props[k] === undefined || Number(props[k]) === was[k]) props[k] = now[k];
    }
    return props.conductors === c.props.conductors && props.section === c.props.section ? c : { ...c, props };
  });
  return children.every((c, i) => c === node.children[i]) ? node : { ...node, children };
}
