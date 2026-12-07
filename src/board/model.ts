/**
 * Tableaux électriques : enveloppes, appareils modulaires, disposition sur les rails DIN.
 * Fonctions pures (testées).
 *
 * - Une « enveloppe » est un tableau physique. Dans l'arbre, un tableau placé sous un différentiel du même
 *   tableau (sans canalisation entre les deux) sert seulement à grouper des circuits : il fait partie de la
 *   même enveloppe. Un tableau alimenté par une canalisation est un tableau divisionnaire (autre enveloppe).
 * - Largeur des appareils en modules de 17,5 mm : propriété `modules` si elle est remplie, sinon valeur
 *   usuelle selon l'appareil et le nombre de pôles. Un disjoncteur 1P+N ou 2P fait 2 modules en gamme standard ;
 *   gamme compacte choisie sur le tableau : 1P+N et bipolaire sur 1 module, tétrapolaire sur 2. Un appareil d'une
 *   autre largeur se précise sur lui (`modules`).
 */
import { RCD_HIGH_SENSITIVITY } from '../regulations/be/values';
import type { BoardLayout, ElNode } from '../model/types';

export interface Enclosure {
  board: ElNode;
  /** Appareils modulaires, dans l'ordre de l'arbre (différentiel puis ses disjoncteurs). */
  devices: ElNode[];
}

export function enclosures(roots: ElNode[]): Enclosure[] {
  const out: Enclosure[] = [];
  /**
   * `enc` : tableau courant ; `crossed` : une canalisation a été franchie depuis ce tableau ;
   * `pending` : protections rencontrées depuis la dernière canalisation (ex. différentiel général
   * placé avant la barre du tableau dans le schéma : il est dans le tableau).
   */
  const walk = (n: ElNode, enc: Enclosure | null, crossed: boolean, pending: ElNode[]) => {
    let e = enc;
    let pend = pending;
    if (n.kind === 'board' && (!enc || crossed)) {
      e = { board: n, devices: [...pending] };
      out.push(e);
      crossed = false;
      pend = [];
    }
    if (n.kind === 'protection') {
      if (e && !crossed) e.devices.push(n);
      else pend = [...pend, n];
    } else if (e && isModularInBoard(n)) e.devices.push(n);
    for (const c of n.children) walk(c, e, crossed || n.kind === 'cable', n.kind === 'cable' ? [] : pend);
  };
  for (const r of roots) walk(r, null, false, []);
  return out;
}

/**
 * Éléments autres que les protections montés sur le rail : relais, télérupteur, contacteur, horloge,
 * transformateur, compteur divisionnaire, module domotique… Dans le schéma ils viennent souvent après
 * une canalisation (et un transformateur peut aussi être au plafond) : la case « Dans le tableau »
 * (`inBoard`) décide. Par défaut : relais et compteurs oui, le reste non.
 */
export const BOARD_EXTRA_KINDS = new Set(['relay', 'transformer', 'meter', 'domotic', 'other']);
export function isModularInBoard(n: ElNode): boolean {
  // Interrupteur ou prise modulaire (unité de commande domotique sur rail, prise sur rail) : seulement si coché
  if (n.kind === 'switch' || n.kind === 'socket') return n.props.inBoard === true;
  if (!BOARD_EXTRA_KINDS.has(n.kind)) return false;
  if (typeof n.props.inBoard === 'boolean') return n.props.inBoard;
  return n.kind === 'relay' || n.kind === 'meter';
}

/**
 * Éléments de l'unifilaire de ce tableau qui pourraient être sur le rail mais n'y sont pas comptés
 * (case « Dans le tableau » décochée) : candidats pour un appareil vu sur la photo et absent du projet.
 * Les tableaux divisionnaires (autres enveloppes) ne sont pas parcourus.
 */
export function boardCandidates(enc: Enclosure, all: Enclosure[]): ElNode[] {
  const others = new Set(all.filter((e) => e !== enc).map((e) => e.board.id));
  const out: ElNode[] = [];
  const walk = (n: ElNode) => {
    if (others.has(n.id)) return;
    if (BOARD_EXTRA_KINDS.has(n.kind) && !isModularInBoard(n)) out.push(n);
    n.children.forEach(walk);
  };
  enc.board.children.forEach(walk);
  return out;
}

/**
 * Largeur d'un appareil en modules. Tableau en gamme compacte (`compactDevices`, choix de l'utilisateur selon la marque) :
 * disjoncteur bipolaire sur 1 module, tri- ou tétrapolaire sur 2 ; les différentiels gardent leur largeur usuelle.
 */
export function moduleWidth(n: ElNode, board?: ElNode): number {
  const m = Number(n.props.modules);
  if (m > 0) return Math.round(m);
  if (n.kind === 'relay') return n.props.relayType === 'contactor' || n.props.relayType === 'timer' ? 2 : 1;
  if (n.kind === 'transformer' || n.kind === 'meter') return 2;
  if (n.kind !== 'protection') return 1;
  const device = String(n.props.device ?? 'mcb');
  const poles = String(n.props.poles ?? '1P+N');
  const p = poles.startsWith('4') || poles === '3P+N' ? 4 : poles.startsWith('3') ? 3 : poles.startsWith('2') ? 2 : 1;
  const compact = board?.props.compactDevices === true;
  switch (device) {
    case 'rcd':
      return p >= 3 ? 4 : 2;
    case 'rcbo':
      return p >= 3 ? 4 : 2;
    case 'switch':
      return Math.max(2, p);
    case 'fuse':
      return Math.max(1, p);
    default: // disjoncteur
      if (poles === '1P') return 1;
      // 1P+N : 2 modules en gamme standard (phase et neutre coupés côte à côte), 1 en gamme compacte
      if (poles === '1P+N') return compact ? 1 : 2;
      return compact ? (p >= 3 ? 2 : 1) : p;
  }
}

export interface Placed {
  node: ElNode;
  row: number;
  col: number;
  width: number;
}

/**
 * Taille d'un coffret saisie en une fois : changer le nombre de rangées ou de modules garde l'autre valeur affichée
 * (celle par défaut si elle n'a jamais été saisie), pour que la page Tableau et les propriétés montrent la même taille.
 */
export function boardSizeProps(board: ElNode, patch: { rows?: number; modulesPerRow?: number }): { rows: number; modulesPerRow: number } {
  const size = boardSize(board);
  return { rows: patch.rows ?? size.rows, modulesPerRow: patch.modulesPerRow ?? size.perRow };
}

export function boardSize(board: ElNode): { rows: number; perRow: number } {
  return { rows: Math.max(1, Number(board.props.rows) || 2), perRow: Math.max(4, Number(board.props.modulesPerRow) || 13) };
}

/** Appareils placés (et non placés) selon la disposition enregistrée. */
export function placed(enc: Enclosure, layout: BoardLayout | undefined): { placed: Placed[]; unplaced: ElNode[] } {
  const out: Placed[] = [];
  const un: ElNode[] = [];
  for (const d of enc.devices) {
    const s = layout?.slots[d.id];
    if (s) out.push({ node: d, row: s.row, col: s.col, width: moduleWidth(d, enc.board) });
    else un.push(d);
  }
  return { placed: out, unplaced: un };
}

/** Disposition automatique : ordre de l'arbre, un appareil ne coupe jamais une rangée. */
export function autoLayout(enc: Enclosure, rows: number, perRow: number): BoardLayout {
  const slots: BoardLayout['slots'] = {};
  let row = 0;
  let col = 0;
  for (const d of enc.devices) {
    const w = moduleWidth(d, enc.board);
    if (col + w > perRow) {
      row++;
      col = 0;
    }
    if (row >= rows) break;
    slots[d.id] = { row, col };
    col += w;
  }
  return { slots };
}

/** Différentiel 30 mA (ou moins), tête d'un groupe de circuits. */
export const isRcd30 = (n: ElNode) =>
  n.kind === 'protection' && String(n.props.device ?? '') === 'rcd' && Number(n.props.residualCurrent) > 0 && Number(n.props.residualCurrent) <= RCD_HIGH_SENSITIVITY.value;
const isMultiPhase = (n: ElNode) => /^[34]/.test(String(n.props.poles ?? ''));

/**
 * Rangement habituel d'un tableau (pratique des installateurs, pas une exigence du RGIE) :
 *  - chaque différentiel 30 mA monophasé ouvre une rangée, suivi de ses disjoncteurs ; la place restante sert de
 *    réserve ; un groupe trop long continue sur la rangée suivante ;
 *  - une rangée « principale », en haut ou en bas, porte l'interrupteur ou le différentiel général et tout ce qui
 *    n'est pas derrière un 30 mA ; un différentiel 30 mA triphasé et ses disjoncteurs s'y ajoutent s'il reste la
 *    place, sinon ils ont leur propre rangée.
 * Renvoie la disposition et le nombre de rangées nécessaires (au moins `rows`).
 */
export function conventionalLayout(enc: Enclosure, rows: number, perRow: number, mainRow: 'top' | 'bottom' = 'top'): { slots: BoardLayout['slots']; rows: number } {
  const inEnc = new Set(enc.devices.map((d) => d.id));
  const grouped = new Set<string>();
  const groups: { head: ElNode; members: ElNode[] }[] = [];
  for (const d of enc.devices) {
    if (grouped.has(d.id) || !isRcd30(d)) continue;
    const ids = new Set<string>();
    const walk = (n: ElNode) => {
      ids.add(n.id);
      n.children.forEach(walk);
    };
    walk(d);
    const members = enc.devices.filter((x) => x !== d && ids.has(x.id) && inEnc.has(x.id));
    [d, ...members].forEach((x) => grouped.add(x.id));
    groups.push({ head: d, members });
  }
  const main = enc.devices.filter((d) => !grouped.has(d.id));
  type Row = ElNode[];
  const fill = (items: ElNode[], start: Row[] = []): Row[] => {
    const out = start.length ? start : [[]];
    for (const it of items) {
      const cur = out[out.length - 1];
      const used = cur.reduce((a, x) => a + moduleWidth(x, enc.board), 0);
      if (cur.length && used + moduleWidth(it, enc.board) > perRow) out.push([it]);
      else cur.push(it);
    }
    return out;
  };
  let mainRows: Row[] = main.length ? fill(main) : [];
  const groupRows: Row[] = [];
  for (const g of groups) {
    const items = [g.head, ...g.members];
    const width = items.reduce((a, x) => a + moduleWidth(x, enc.board), 0);
    const last = mainRows[mainRows.length - 1];
    const free = last ? perRow - last.reduce((a, x) => a + moduleWidth(x, enc.board), 0) : 0;
    if (isMultiPhase(g.head) && last && width <= free) last.push(...items);
    else if (isMultiPhase(g.head)) mainRows = [...mainRows, ...fill(items)];
    else groupRows.push(...fill(items));
  }
  const need = Math.max(rows, mainRows.length + groupRows.length);
  const ordered: { row: Row; at: number }[] =
    mainRow === 'top'
      ? [...mainRows, ...groupRows].map((row, i) => ({ row, at: i }))
      : [...groupRows.map((row, i) => ({ row, at: i })), ...mainRows.map((row, i) => ({ row, at: need - mainRows.length + i }))];
  const slots: BoardLayout['slots'] = {};
  for (const { row, at } of ordered) {
    let col = 0;
    for (const d of row) {
      slots[d.id] = { row: at, col };
      col += moduleWidth(d, enc.board);
    }
  }
  return { slots, rows: need };
}

/**
 * Place (ou déplace) un appareil à (row, col). Les appareils de la rangée situés à droite sont poussés
 * pour faire de la place. Renvoie null si la rangée déborde.
 */
export function placeDevice(enc: Enclosure, layout: BoardLayout, id: string, row: number, col: number, perRow: number): BoardLayout | null {
  const dev = enc.devices.find((d) => d.id === id);
  if (!dev) return null;
  const w = moduleWidth(dev, enc.board);
  if (col < 0 || col + w > perRow) return null;
  const slots = { ...layout.slots };
  delete slots[id];
  // Appareils de la rangée, triés
  const inRow = enc.devices
    .filter((d) => slots[d.id]?.row === row)
    .map((d) => ({ id: d.id, col: slots[d.id].col, w: moduleWidth(d, enc.board) }))
    .sort((a, b) => a.col - b.col);
  // Ceux qui chevauchent ou suivent la position choisie sont poussés vers la droite.
  let end = col + w;
  for (const d of inRow) {
    if (d.col + d.w <= col) continue; // entièrement à gauche
    if (d.col < col) {
      // chevauche par la gauche : on place le nouvel appareil juste après
      return placeDevice(enc, layout, id, row, d.col + d.w, perRow);
    }
    if (d.col < end) {
      d.col = end;
    }
    end = Math.max(end, d.col + d.w);
    if (d.col + d.w > perRow) return null;
    slots[d.id] = { row, col: d.col };
  }
  slots[id] = { row, col };
  return { ...layout, slots };
}

/**
 * Place plusieurs appareils (sélection multiple) côte à côte sur une rangée à partir de `col`, dans l'ordre donné ;
 * les appareils qui suivent sont poussés comme pour un seul. Renvoie null si la rangée déborde.
 */
export function placeGroup(enc: Enclosure, layout: BoardLayout, ids: string[], row: number, col: number, perRow: number): BoardLayout | null {
  const slots = { ...layout.slots };
  for (const id of ids) delete slots[id];
  let next: BoardLayout | null = { ...layout, slots };
  let c = col;
  for (const id of ids) {
    const dev = enc.devices.find((d) => d.id === id);
    if (!dev) continue;
    next = placeDevice(enc, next, id, row, c, perRow);
    if (!next) return null;
    c = next.slots[id].col + moduleWidth(dev, enc.board);
  }
  return next;
}

/** Ordre d'un groupe d'appareils : ceux du rail rangée par rangée, de gauche à droite, puis ceux de la réserve. */
export function groupOrder(enc: Enclosure, layout: BoardLayout | undefined, ids: string[]): string[] {
  const set = new Set(ids);
  const devs = enc.devices.filter((d) => set.has(d.id));
  const at = (id: string) => layout?.slots[id];
  return devs
    .map((d, i) => ({ id: d.id, i, s: at(d.id) }))
    .sort((a, b) => (a.s && b.s ? a.s.row - b.s.row || a.s.col - b.s.col : a.s ? -1 : b.s ? 1 : a.i - b.i))
    .map((x) => x.id);
}

/** Retire un appareil du tableau (il retourne dans la réserve). */
export function unplaceDevice(layout: BoardLayout, id: string): BoardLayout {
  const slots = { ...layout.slots };
  delete slots[id];
  return { ...layout, slots };
}

/**
 * Comparaison avec la photo : `isBoundary(p)` dit si la photo montre une séparation entre deux appareils
 * à la position entière p (en modules). Un bord n'est exigé que là où il est vérifiable : pas à gauche du
 * premier appareil d'une rangée ni à côté d'un emplacement vide du projet (cache, réserve).
 *  - « width » : séparation au milieu de l'appareil (plusieurs appareils plus étroits sur la photo),
 *    ou séparation absente à un bord (appareil plus large sur la photo) ;
 *  - « ok » : bords vérifiables présents, pas de séparation intérieure.
 */
export function compareRow(devices: Placed[], isBoundary: (p: number) => boolean | undefined, perRow: number): Map<string, 'ok' | 'width' | 'unsure'> {
  const occupied = new Set<number>();
  for (const d of devices) for (let i = d.col; i < d.col + d.width; i++) occupied.add(i);
  const res = new Map<string, 'ok' | 'width' | 'unsure'>();
  for (const d of devices) {
    const left = d.col === 0 || !occupied.has(d.col - 1) ? true : isBoundary(d.col);
    const right = d.col + d.width >= perRow || !occupied.has(d.col + d.width) ? true : isBoundary(d.col + d.width);
    let inside = false;
    for (let p = d.col + 1; p < d.col + d.width; p++) if (isBoundary(p)) inside = true;
    if (left === undefined || right === undefined) res.set(d.node.id, 'unsure');
    else res.set(d.node.id, inside || !left || !right ? 'width' : 'ok');
  }
  return res;
}

/**
 * Disposition proposée d'après la photo (sans IA), rangée par rangée (voir RowAnalysis, src/board/photo.ts).
 *  0. un appareil déjà placé (à la main, ou par la lecture de l'IA) garde sa place si la photo y montre des
 *     modules occupés : relancer la disposition ne défait pas un tableau déjà juste ;
 *  1. appareils de 2 modules ou plus, dans l'ordre de l'arbre : premier emplacement (rangée par rangée, de gauche
 *     à droite) entièrement occupé sur la photo, bordé de deux bords francs, sans séparation franche à l'intérieur
 *     (la jointure entre pôles est faible). Une suite de disjoncteurs d'un module ne passe donc pas pour un 4P.
 *  2. appareils d'un module, dans l'ordre de l'arbre : modules occupés restants, de gauche à droite.
 * Les protections passent avant les autres éléments du rail (relais, modules domotiques…), moins sûrs d'y être :
 * un module coché « Dans le tableau » par erreur ne décale pas toute une rangée de disjoncteurs.
 * Ce qui ne trouve pas de place reste en réserve ; les modules occupés sur la photo sans appareil sont signalés.
 * C'est une proposition : la photo ne dit ni le calibre ni le type ; à vérifier et corriger à la souris.
 */
export function layoutFromPhotoRows(
  devices: ElNode[],
  rows: { occupied: boolean[]; force: number[] }[],
  current: BoardLayout['slots'] = {},
): { slots: BoardLayout['slots']; unplaced: ElNode[]; extra: { row: number; col: number; width: number }[] } {
  const used = rows.map((r) => r.occupied.map(() => false));
  const slots: BoardLayout['slots'] = {};
  const unplaced: ElNode[] = [];
  const fits = (r: number, s: number, w: number) => {
    const { occupied, force } = rows[r];
    if (s + w > occupied.length) return false;
    for (let c = s; c < s + w; c++) if (!occupied[c] || used[r][c]) return false;
    const edge = Math.min(force[s] ?? 0, force[s + w] ?? 0);
    let inner = 0;
    for (let c = s + 1; c < s + w; c++) inner = Math.max(inner, force[c] ?? 0);
    return edge >= 6 && inner < 0.5 * edge;
  };
  const take = (d: ElNode, r: number, s: number, w: number) => {
    slots[d.id] = { row: r, col: s };
    for (let c = s; c < s + w; c++) used[r][c] = true;
  };
  // Protections d'abord (ordre de l'arbre conservé dans chaque groupe)
  devices = [...devices.filter((d) => d.kind === 'protection'), ...devices.filter((d) => d.kind !== 'protection')];
  // 0. Places actuelles confirmées par la photo
  const kept = new Set<string>();
  for (const d of devices) {
    const cur = current[d.id];
    const w = moduleWidth(d);
    const row = cur ? rows[cur.row] : undefined;
    if (!cur || !row || cur.col + w > row.occupied.length) continue;
    let ok = true;
    for (let c = cur.col; c < cur.col + w; c++) if (!row.occupied[c] || used[cur.row][c]) ok = false;
    if (!ok) continue;
    take(d, cur.row, cur.col, w);
    kept.add(d.id);
  }
  devices = devices.filter((d) => !kept.has(d.id));
  for (const d of devices.filter((x) => moduleWidth(x) >= 2)) {
    const w = moduleWidth(d);
    let done = false;
    for (let r = 0; r < rows.length && !done; r++)
      for (let s = 0; s + w <= rows[r].occupied.length && !done; s++)
        if (fits(r, s, w)) {
          take(d, r, s, w);
          done = true;
        }
    if (!done) unplaced.push(d);
  }
  for (const d of devices.filter((x) => moduleWidth(x) < 2)) {
    let done = false;
    for (let r = 0; r < rows.length && !done; r++)
      for (let c = 0; c < rows[r].occupied.length && !done; c++)
        if (rows[r].occupied[c] && !used[r][c]) {
          take(d, r, c, 1);
          done = true;
        }
    if (!done) unplaced.push(d);
  }
  const extra: { row: number; col: number; width: number }[] = [];
  rows.forEach((r, ri) => {
    for (let c = 0; c < r.occupied.length; c++) {
      if (!r.occupied[c] || used[ri][c]) continue;
      const last = extra[extra.length - 1];
      if (last && last.row === ri && last.col + last.width === c) last.width++;
      else extra.push({ row: ri, col: c, width: 1 });
    }
  });
  return { slots, unplaced: [...new Set(unplaced)], extra };
}
