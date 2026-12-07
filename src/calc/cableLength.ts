/**
 * Longueur des câbles estimée d'après le plan de position (fonction pure, testée), comme le font les logiciels qui
 * estiment « selon le plan » : trajet du tableau aux points du circuit, dans l'ordre du schéma, à angles droits (le
 * long des murs plutôt qu'à vol d'oiseau), plus les montées et descentes, plus une marge de raccordement.
 *
 * Les tracés de câbles dessinés entre deux points (`page.wires`, repris de Condui) sont suivis à la place du trajet à
 * angles droits ; le départ du tableau, rarement tracé, reste estimé.
 *
 * Trajet : chaque point est relié au point qui le précède dans le schéma (sa commande, l'élément dont il dépend) ; les
 * points d'un même départ sont enchaînés du plus proche au suivant le plus proche (pas dans l'ordre du schéma, qui peut
 * faire des allers-retours). Hauteurs de pose comptées avec la hauteur sous plafond de la pièce du point (2,40 m
 * supposés si elle n'est pas indiquée).
 *
 * Deux longueurs : `length`, tout le câble du circuit (liste du matériel), et `farthestLength`, le trajet du tableau
 * jusqu'au point le plus éloigné (chute de tension et court-circuit en bout de circuit, src/calc/electrical.ts).
 *
 * La longueur obtenue est marquée « estimée » (`lengthEstimated`) : une longueur saisie à la main n'est jamais
 * remplacée, et la saisie d'une longueur enlève la marque. Le RGIE n'exige pas la longueur des canalisations sur le
 * schéma d'une installation domestique (3.1.2.2 a) ; elle sert au calcul de la chute de tension et à la liste du
 * matériel.
 */
import { ancestors, circuitContent, isCircuit, walk } from '../model/tree';
import type { ElNode, PlanPage, Project, Pt } from '../model/types';
import { DEFAULT_CEILING_MM, roomAt } from '../plan/bathVolumes';

/**
 * Montée et descente (mm) jusqu'au point, aller et retour, selon sa hauteur de pose courante : un interrupteur à
 * hauteur de main (1,10 m) est alimenté par le plafond, un interrupteur à tirette est en haut près du plafond, une
 * prise basse (0,25 m) est reliée par le bas, un point lumineux au plafond n'ajoute que son raccordement.
 */
function vertical(n: ElNode, ceiling = DEFAULT_CEILING_MM): number {
  const fromCeiling = (h: number) => 2 * Math.max(0, ceiling - h);
  const fromFloor = (h: number) => 2 * h;
  switch (n.kind) {
    case 'switch':
      return n.props.switchType === 'pullCord' ? fromCeiling(Math.min(2300, ceiling)) : fromCeiling(1100);
    case 'pushButton':
      return fromCeiling(1100);
    case 'socket':
      return fromFloor(250);
    case 'light':
      // Applique murale (≈ 1,90 m) ; point au plafond : raccordement dans la boîte
      return n.props.lightType === 'wall' ? fromCeiling(1900) : 300;
    case 'detector':
      return fromCeiling(Math.min(2400, ceiling));
    case 'bell':
      return fromCeiling(2000);
    case 'motor':
      return fromCeiling(Math.min(2300, ceiling)); // volet, porte : moteur en haut
    case 'appliance':
      return fromFloor(600);
    default:
      return 1500;
  }
}
const BOARD_RISE = 1500;
/** Commandes : le courant des points qu'elles commandent passe par elles (descente et remontée). */
const COMMANDS = new Set<string>(['switch', 'pushButton', 'detector', 'relay']);
/** Changement d'étage (hauteur d'étage, montée comprise). */
const FLOOR = 3000;
/** Marge de raccordement et de cheminement. */
const MARGIN = 1.1;

const manhattan = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const polyline = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

/**
 * Point dans l'emprise des murs de la page (page sans murs : partout). « Mettre à jour » range ce qui n'est pas encore
 * placé dans une colonne « à placer » à gauche du plan : un tableau qui y attend n'a pas encore de place.
 */
export function insideWalls(page: PlanPage, p: Pt): boolean {
  const pts = page.walls.flatMap((w) => [w.a, w.b]);
  if (!pts.length) return true;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
}

/** Point posé sur le plan : page et position (mm). */
export interface PlacedAt {
  page: number;
  pos: Pt;
}

/** Distance de pose entre deux points (angles droits ; changement d'étage compté), en mm. */
export function runMm(a: PlacedAt, b: PlacedAt): number {
  return (a.page === b.page ? 0 : FLOOR * Math.abs(a.page - b.page)) + manhattan(a.pos, b.pos);
}

/**
 * Longueur estimée (m) d'un câble qui part du tableau `start` (absent : du premier point) et dessert ces points dans cet
 * ordre : même règle que l'estimation d'après le plan, sans les tracés dessinés.
 */
export function runLengthM(start: PlacedAt | undefined, pts: { node: ElNode; at: PlacedAt }[]): number {
  if (!pts.length) return 0;
  let mm = start ? BOARD_RISE : 0;
  let cur = start ?? pts[0].at;
  for (const p of pts) {
    mm += runMm(cur, p.at) + vertical(p.node);
    cur = p.at;
  }
  return Math.max(1, Math.ceil((mm * MARGIN) / 1000));
}

export interface LengthEstimate {
  project: Project;
  /** Câbles dont la longueur a été (ré)estimée. */
  estimated: number;
  /** Câbles sans longueur et sans point posé sur le plan : impossible d'estimer. */
  notPlaced: number;
  /** Câbles estimés sans le tableau sur le plan : trajet compté depuis le premier point (trop court). */
  noBoard: number;
  /** Câbles dont au moins un tronçon suit un tracé dessiné. */
  traced: number;
}

/**
 * Points d'un câble dans l'ordre du schéma (ordre de pose), précédés du tableau du circuit : le trajet que suit
 * l'estimation (tableau → premier point → suivants, les commandes avant les points qu'elles commandent). Le tableau est
 * le plus proche au-dessus du circuit qui est posé sur le plan : un groupe de circuits sous un différentiel (le
 * « 30 mA » d'un projet neuf) est dans le tableau, il n'a pas de place à lui.
 */
function cableRuns(project: Project, placed: (id: string) => boolean): { cable: ElNode; board?: ElNode; points: ElNode[] }[] {
  const out: { cable: ElNode; board?: ElNode; points: ElNode[] }[] = [];
  for (const { node: circuit } of walk(project.roots)) {
    if (!isCircuit(circuit)) continue;
    const boards = [...ancestors(project.roots, circuit.id)].reverse().filter((n) => n.kind === 'board');
    const board = boards.find((b) => placed(b.id)) ?? boards[0];
    for (const cable of circuitContent(circuit).filter((c) => c.kind === 'cable')) {
      const points: ElNode[] = [];
      const rec = (list: ElNode[]) => {
        for (const c of list) {
          if (c.kind === 'board' || c.kind === 'protection' || c.kind === 'cable') continue;
          points.push(c);
          rec(c.children);
        }
      };
      rec(cable.children);
      out.push({ cable, board, points });
    }
  }
  return out;
}

/**
 * Tracés de câbles créés d'après l'unifilaire, pour un import qui n'en a pas : pour chaque câble, du tableau au
 * premier point puis de point en point dans l'ordre du schéma, à angles droits (un coude), sur une même page. Un
 * câble qui a déjà un tracé (repris de Condui) n'est pas touché. Marqués `auto` ; même longueur que l'estimation.
 */
export function autoWires(project: Project): { project: Project; added: number } {
  const where = new Map<string, { page: number; pos: Pt }>();
  project.plan.pages.forEach((pg, i) => {
    for (const s of pg.symbols) if (!where.has(s.nodeId)) where.set(s.nodeId, { page: i, pos: s.pos });
  });
  const existing = project.plan.pages.map((pg) => pg.wires ?? []);
  const added = project.plan.pages.map((): NonNullable<PlanPage['wires']> => []);
  for (const { board, points } of cableRuns(project, (id) => !!where.get(id) && insideWalls(project.plan.pages[where.get(id)!.page], where.get(id)!.pos))) {
    const seq = [...(board ? [board] : []), ...points].filter((n) => where.has(n.id));
    const ids = new Set(seq.map((n) => n.id));
    if (existing.some((ws) => ws.some((w) => ids.has(w.a) && ids.has(w.b)))) continue;
    for (let i = 1; i < seq.length; i++) {
      const a = where.get(seq[i - 1].id)!;
      const b = where.get(seq[i].id)!;
      if (a.page !== b.page || seq[i - 1].id === seq[i].id) continue;
      const pts = a.pos.x === b.pos.x || a.pos.y === b.pos.y ? [] : [{ x: b.pos.x, y: a.pos.y }];
      added[a.page].push({ a: seq[i - 1].id, b: seq[i].id, pts, auto: true });
    }
  }
  const n = added.reduce((s, l) => s + l.length, 0);
  if (!n) return { project, added: 0 };
  const pages = project.plan.pages.map((pg, i) => (added[i].length ? { ...pg, wires: [...(pg.wires ?? []), ...added[i]] } : pg));
  return { project: { ...project, plan: { ...project.plan, pages } }, added: n };
}

/**
 * Trajet (mm, sans la marge) du tableau au point le plus éloigné, le long d'un arbre : chaque point est raccordé au plus
 * proche des points déjà atteints (le tableau, ou la boîte au-dessus d'un point déjà desservi), comme par des boîtes de
 * dérivation. Le point le plus éloigné ne paie donc pas le tour des autres points, comme dans l'enchaînement qui sert à
 * la longueur totale. Les points commandés partent de leur commande (descente et remontée) ; une commande laisse
 * passer l'alimentation permanente au plafond, un autre point la renvoie par lui (descente et remontée).
 */
function farthestReach(
  from: PlacedAt,
  start: number,
  group: ElNode[],
  placedIn: (list: ElNode[]) => ElNode[],
  at: (id: string) => PlacedAt,
  ceilingAt: (id: string) => number,
): number {
  let far = 0;
  // Points d'attache d'un groupe : position et trajet déjà parcouru jusqu'à la boîte au plafond
  const grow = (seeds: { at: PlacedAt; trunk: number }[], pending: ElNode[]) => {
    const rest = [...pending];
    const later: { seed: { at: PlacedAt; trunk: number }; group: ElNode[] }[] = [];
    while (rest.length) {
      let best = { k: 0, s: seeds[0], run: Infinity };
      rest.forEach((n, k) => {
        for (const s of seeds) {
          const run = runMm(s.at, at(n.id));
          if (run < best.run) best = { k, s, run };
        }
      });
      const n = rest.splice(best.k, 1)[0];
      const w = at(n.id);
      const v = vertical(n, ceilingAt(n.id));
      const box = best.s.trunk + best.run;
      far = Math.max(far, box + v / 2);
      seeds.push({ at: w, trunk: COMMANDS.has(n.kind) ? box : box + v });
      later.push({ seed: { at: w, trunk: box + v }, group: placedIn(n.children) });
    }
    for (const l of later) if (l.group.length) grow([l.seed], l.group);
  };
  grow([{ at: from, trunk: start }], group);
  return far;
}

/** Estime la longueur des câbles des circuits dont les points sont posés sur le plan (sans toucher aux saisies). */
export function estimateCableLengths(project: Project): LengthEstimate {
  const where = new Map<string, { page: number; pos: Pt }>();
  project.plan.pages.forEach((pg: PlanPage, i) => {
    for (const s of pg.symbols) if (!where.has(s.nodeId)) where.set(s.nodeId, { page: i, pos: s.pos });
  });
  // Tracés dessinés : longueur de chaque tronçon entre deux points posés sur la même page
  const wires: { a: string; b: string; mm: number }[] = [];
  project.plan.pages.forEach((pg, i) => {
    for (const w of pg.wires ?? []) {
      const a = where.get(w.a);
      const b = where.get(w.b);
      if (a?.page === i && b?.page === i && w.a !== w.b) wires.push({ a: w.a, b: w.b, mm: polyline([a.pos, ...w.pts, b.pos]) });
    }
  });
  let traced = 0;
  const lengths = new Map<string, { total: number; farthest?: number }>();
  // Hauteur sous plafond de la pièce où le point est posé (2,40 m supposés)
  const ceilingAt = (id: string) => {
    const w = where.get(id);
    return (w && roomAt(project.plan.pages[w.page], w.pos)?.ceilingHeight) || DEFAULT_CEILING_MM;
  };
  let notPlaced = 0;
  let noBoard = 0;
  for (const { cable, board, points: pts } of cableRuns(project, (id) => !!where.get(id) && insideWalls(project.plan.pages[where.get(id)!.page], where.get(id)!.pos))) {
    // Départ : le tableau qui contient la protection du circuit, s'il est posé dans le bâtiment
    const at = board ? where.get(board.id) : undefined;
    const start = at && insideWalls(project.plan.pages[at.page], at.pos) ? at : undefined;
    {
      if (Number(cable.props.length) > 0 && cable.props.lengthEstimated !== true) continue;
      const placed = pts.filter((p) => where.has(p.id));
      if (!placed.length) {
        if (!(Number(cable.props.length) > 0)) notPlaced++;
        continue;
      }
      // Tronçons tracés entre points de ce câble : groupes de points reliés (union-find)
      const ids = new Set(placed.map((p) => p.id));
      const mine = wires.filter((w) => ids.has(w.a) && ids.has(w.b));
      const root = new Map<string, string>();
      const up = (x: string): string => (root.get(x) ?? x) === x ? x : up(root.get(x)!);
      for (const w of mine) root.set(up(w.a), up(w.b));
      const tracedOf = new Map<string, number>();
      for (const w of mine) tracedOf.set(up(w.a), (tracedOf.get(up(w.a)) ?? 0) + w.mm);
      if (mine.length) traced++;
      const reached = new Set<string>();
      let mm = 0;
      let cur = start ?? where.get(placed[0].id)!;
      if (start) mm += BOARD_RISE;
      else noBoard++;
      if (mine.length) {
        // Tracés repris (Condui) : chaque groupe tracé suit son tracé ; trajet le plus éloigné inconnu (longueur totale)
        for (const p of placed) {
          const w = where.get(p.id)!;
          const g = up(p.id);
          // Premier point d'un groupe tracé : on y va (angles droits), puis tout le groupe suit son tracé
          if (!reached.has(g)) {
            mm += w.page === cur.page ? manhattan(cur.pos, w.pos) : FLOOR * Math.abs(w.page - cur.page) + manhattan(cur.pos, w.pos);
            mm += tracedOf.get(g) ?? 0;
            reached.add(g);
          }
          mm += vertical(p, ceilingAt(p.id));
          cur = w;
        }
        lengths.set(cable.id, { total: Math.max(1, Math.ceil((mm * MARGIN) / 1000)) });
        continue;
      }
      // Points posés qui dépendent directement de `list` (un élément non posé laisse passer ses enfants)
      const placedIn = (list: ElNode[]): ElNode[] =>
        list.flatMap((c) => (c.kind === 'board' || c.kind === 'protection' || c.kind === 'cable' ? [] : where.has(c.id) ? [c] : placedIn(c.children)));
      let chainFar = 0;
      // Enchaîne un groupe de points depuis `from` : du plus proche au suivant le plus proche. `leave` : câble parcouru
      // depuis le tableau par le courant de ces points (par l'interrupteur pour les points qu'il commande) ; `trunk` :
      // par l'alimentation permanente (boîte au plafond), d'où partent les groupes suivants. Descente vers chaque
      // point, remontée pour continuer ; une commande renvoie le courant commuté vers ses points, pas vers la suite.
      const chain = (from: PlacedAt, leave: number, trunk: number, group: ElNode[]) => {
        let at = from;
        const rest = [...group];
        while (rest.length) {
          let k = 0;
          rest.forEach((n, m) => {
            if (runMm(at, where.get(n.id)!) < runMm(at, where.get(rest[k].id)!)) k = m;
          });
          const n = rest.splice(k, 1)[0];
          const w = where.get(n.id)!;
          const v = vertical(n, ceilingAt(n.id));
          const run = runMm(at, w);
          mm += run + v;
          const reach = leave + run + v / 2;
          chainFar = Math.max(chainFar, reach);
          if (COMMANDS.has(n.kind)) {
            chain(w, reach + v / 2, trunk + run, placedIn(n.children));
            leave = trunk = trunk + run;
          } else {
            const out = trunk + run + v;
            chain(w, out, out, placedIn(n.children));
            leave = trunk = out;
          }
          at = w;
        }
      };
      const tree = farthestReach(cur, mm, placedIn(cable.children), placedIn, (id) => where.get(id)!, ceilingAt);
      chain(cur, mm, mm, placedIn(cable.children));
      // Point le plus éloigné : le plus court des deux trajets possibles, enchaînement ou arbre (farthestReach)
      const far = Math.min(chainFar, tree);
      const m = (x: number) => Math.max(1, Math.ceil((x * MARGIN) / 1000));
      lengths.set(cable.id, { total: m(mm), farthest: Math.min(m(mm), m(far)) });
    }
  }
  if (!lengths.size) return { project, estimated: 0, notPlaced, noBoard, traced };
  // Copie seulement des câbles modifiés et de leurs parents : les autres nœuds restent les mêmes objets
  const upd = (list: ElNode[]): ElNode[] => {
    let changed = false;
    const out = list.map((n) => {
      const kids = upd(n.children);
      const L = lengths.get(n.id);
      if (L === undefined && kids === n.children) return n;
      changed = true;
      if (L === undefined) return { ...n, children: kids };
      const { farthestLength: _old, ...rest } = n.props;
      return { ...n, props: { ...rest, length: L.total, lengthEstimated: true, ...(L.farthest !== undefined ? { farthestLength: L.farthest } : {}) }, children: kids };
    });
    return changed ? out : list;
  };
  return { project: { ...project, roots: upd(project.roots) }, estimated: lengths.size, notPlaced, noBoard, traced };
}
