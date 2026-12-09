/**
 * Ancien tableau rangé avec des disjoncteurs 1P+N d'un module (avant le 2026-12-04) : à l'ouverture, la gamme
 * compacte est cochée si elle seule garde la disposition sans chevauchement (essai réel du 2026-12-09).
 */
import { describe, expect, it } from 'vitest';
import { keepCompactLayouts } from '../src/board/legacyCompact';
import { parseProjectChecked } from '../src/io/storage';
import { createNode, emptyProject } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';

function project(boardProps: Record<string, unknown>, cols: number[], poles = '1P+N'): { p: Project; board: ElNode } {
  const n = (kind: ElNode['kind'], kids: ElNode[] = [], props = {}) => {
    const x = createNode(kind, props);
    x.children = kids;
    return x;
  };
  const mcbs = cols.map(() => n('protection', [n('cable', [n('socket')])], { device: 'mcb', poles }));
  const board = n('board', mcbs, { rows: 1, modulesPerRow: 8, ...boardProps });
  // Tableau d'avant l'option « gamme compacte » : pas de réglage enregistré (un nouveau tableau porte `false`)
  if (!('compactDevices' in boardProps)) delete board.props.compactDevices;
  const p = emptyProject();
  p.roots = [n('origin', [n('cable', [n('meter', [n('cable', [board])])])])];
  p.boards = { [board.id]: { slots: Object.fromEntries(mcbs.map((m, i) => [m.id, { row: 0, col: cols[i] }])) } };
  return { p, board };
}

describe('ancien tableau en disjoncteurs 1P+N d’un module', () => {
  it('chevauchement en gamme standard, tient en compacte : case cochée et remarque', () => {
    const { p, board } = project({ name: 'Garage' }, [0, 1, 2, 3]);
    expect(keepCompactLayouts(p)).toEqual([{ key: 'board.compactKept', params: { name: ' Garage' } }]);
    expect(board.props.compactDevices).toBe(true);
  });

  it('sans chevauchement : rien ne change', () => {
    const { p, board } = project({}, [0, 2, 4]);
    expect(keepCompactLayouts(p)).toEqual([]);
    expect(board.props.compactDevices).toBeUndefined();
  });

  it('gamme déjà choisie (même décochée) : jamais modifiée', () => {
    const { p, board } = project({ compactDevices: false }, [0, 1, 2]);
    expect(keepCompactLayouts(p)).toEqual([]);
    expect(board.props.compactDevices).toBe(false);
  });

  it('ne tient pas non plus en compacte : rien ne change', () => {
    // Deux disjoncteurs tétrapolaires (2 modules en compacte) à une colonne d'écart
    const { p, board } = project({}, [0, 1], '4P');
    expect(keepCompactLayouts(p)).toEqual([]);
    expect(board.props.compactDevices).toBeUndefined();
  });

  it('appareils sur une rangée absente du tableau : rien ne change', () => {
    const { p, board } = project({}, [0, 1]);
    for (const slot of Object.values(p.boards![board.id].slots)) slot.row = 1;
    expect(keepCompactLayouts(p)).toEqual([]);
    expect(board.props.compactDevices).toBeUndefined();
  });

  it('à l’ouverture d’un fichier : remarque jointe aux autres', () => {
    const { p } = project({ name: 'Garage' }, [0, 1, 2]);
    const r = parseProjectChecked(JSON.stringify(p));
    const board = r.project.roots[0].children[0].children[0].children[0].children[0];
    expect(board.props.compactDevices).toBe(true);
    expect(r.warnings.some((w) => w.key === 'board.compactKept')).toBe(true);
  });
});
