/**
 * Anciens projets : disposition du tableau gardée en gamme compacte.
 *
 * Jusqu'au 2026-12-04, un disjoncteur 1P+N comptait 1 module ; il en compte maintenant 2 en gamme standard et 1 en
 * gamme compacte (`compactDevices`, src/board/model.ts). Un tableau rangé avant ce changement, sans réglage de gamme,
 * montrait ses appareils les uns sur les autres (essai réel du 2026-12-09). À l'ouverture : si sa disposition
 * enregistrée se chevauche en gamme standard mais tient en gamme compacte, la gamme compacte est cochée et une
 * remarque l'annonce. Un tableau dont la gamme a déjà été choisie (case cochée ou décochée) n'est jamais modifié.
 */
import type { MigrationWarning } from '../model/migrate';
import type { BoardLayout, ElNode, Project } from '../model/types';
import { boardSize, enclosures, placed, type Enclosure } from './model';

/** La disposition tient-elle : aucun appareil sur un autre, aucun hors des rangées ou au-delà de leur longueur ? */
export function layoutFits(enc: Enclosure, layout: BoardLayout): boolean {
  const { rows: rowCount, perRow } = boardSize(enc.board);
  const rows = new Map<number, { col: number; end: number }[]>();
  for (const p of placed(enc, layout).placed) {
    if (p.row < 0 || p.row >= rowCount || p.col < 0 || p.col + p.width > perRow) return false;
    const row = rows.get(p.row) ?? [];
    if (row.some((o) => p.col < o.end && o.col < p.col + p.width)) return false;
    row.push({ col: p.col, end: p.col + p.width });
    rows.set(p.row, row);
  }
  return true;
}

export function keepCompactLayouts(project: Project): MigrationWarning[] {
  const warnings: MigrationWarning[] = [];
  for (const enc of enclosures(project.roots)) {
    const board = enc.board;
    const layout = project.boards?.[board.id];
    if (!layout || board.props.compactDevices !== undefined || layoutFits(enc, layout)) continue;
    const compact: ElNode = { ...board, props: { ...board.props, compactDevices: true } };
    if (!layoutFits({ ...enc, board: compact }, layout)) continue;
    board.props.compactDevices = true;
    warnings.push({ key: 'board.compactKept', params: { name: board.props.name ? ' ' + String(board.props.name) : '' } });
  }
  return warnings;
}
