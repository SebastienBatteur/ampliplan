/**
 * Interrupteur dans un cadre (tableau 2.23 E/F et J) : case « Dans le tableau » qui montre la propriété, repère
 * dessiné au-dessus de la partie supérieure (types de commande domotique).
 */
import { describe, expect, it } from 'vitest';
import { enclosures, isModularInBoard } from '../src/board/model';
import { computeNumbering, createNode } from '../src/model/tree';
import type { ElNode } from '../src/model/types';
import { layoutUnifilar, type LabelFn } from '../src/unifilar/layout';
import { symbolSize, symbolTop } from '../src/unifilar/symbols';

describe('case « Dans le tableau »', () => {
  it('interrupteur et prise : la propriété ; éléments sur rail : la valeur par défaut selon le type', () => {
    expect(isModularInBoard(createNode('switch', { inBoard: true }))).toBe(true);
    expect(isModularInBoard(createNode('switch', {}))).toBe(false);
    expect(isModularInBoard(createNode('socket', { inBoard: true }))).toBe(true);
    const relay = createNode('relay', {});
    delete relay.props.inBoard;
    expect(isModularInBoard(relay)).toBe(true);
    expect(isModularInBoard(createNode('relay', { inBoard: false }))).toBe(false);
    expect(isModularInBoard(createNode('domotic', { inBoard: true }))).toBe(true);
  });
});

describe('repère d’une unité de commande domotique', () => {
  const L: LabelFn = { ref: (id) => (id === sw.id ? 'O1' : undefined), protection: () => [], cable: () => 'XVB 3G1,5', title: (n) => n.kind };
  const sw: ElNode = createNode('switch', { ctlPush: true, ctlWireless: true, ctlTimer: true, inBoard: true });

  it('au-dessus du cadre, pas sur les types de commande', () => {
    sw.children = [createNode('light')];
    const cable = createNode('cable');
    cable.children = [sw];
    const prot = createNode('protection', { device: 'mcb', ratedCurrent: 16 });
    prot.children = [cable];
    const board = createNode('board');
    board.children = [prot];
    const { prims } = layoutUnifilar([board], L);
    const sym = prims.find((p) => p.t === 'sym' && p.node.id === sw.id);
    const label = prims.find((p) => p.t === 'text' && p.nodeId === sw.id && p.text === 'O1');
    if (sym?.t !== 'sym' || label?.t !== 'text') throw new Error('symbole ou repère absent');
    const frameTop = sym.y - symbolTop(sw, 'h');
    expect(symbolTop(sw, 'h')).toBeGreaterThan(symbolSize(sw, 'h').h / 2);
    expect(label.y).toBeLessThanOrEqual(frameTop - 3);
  });

  it('deux lampes sous le cadre : la colonne de dérivation relie les deux branches', () => {
    const two = createNode('switch', { ctlPush: true });
    const a = createNode('light');
    const b = createNode('light');
    two.children = [a, b];
    const cable = createNode('cable');
    cable.children = [two];
    const { prims } = layoutUnifilar([cable], L);
    const stubs = prims.filter((p) => p.t === 'line' && p.y1 === p.y2 && (p.n === a.id || p.n === b.id));
    const column = prims.find((p) => p.t === 'line' && p.x1 === p.x2 && p.n === two.id);
    if (column?.t !== 'line' || stubs.length !== 2) throw new Error('colonne ou branches absentes');
    const top = Math.min(column.y1, column.y2);
    const bottom = Math.max(column.y1, column.y2);
    for (const st of stubs) if (st.t === 'line') expect(st.y1 >= top && st.y1 <= bottom).toBe(true);
  });
});

describe('tableau : unités domotiques et lettre imposée d’un départ', () => {
  /** Tableau principal → C32 « M » → câble → sous-tableau → C16 → câble → unité domotique (dans le tableau) → lampe. */
  function garage(inBoard: boolean) {
    const lamp = createNode('light');
    const unit = createNode('switch', { ctlPush: true, inBoard });
    unit.children = [lamp];
    const c2 = createNode('cable');
    c2.children = [unit];
    const o = createNode('protection', { device: 'mcb', ratedCurrent: 16 });
    o.children = [c2];
    const sub = createNode('board', { name: 'Garage' });
    sub.children = [o];
    const c1 = createNode('cable');
    c1.children = [sub];
    const m = createNode('protection', { device: 'mcb', ratedCurrent: 32, fixedLetter: 'm' });
    m.children = [c1];
    const main = createNode('board');
    main.children = [m];
    return { roots: [main], m, o, unit, sub };
  }

  it('interrupteur coché « Dans le tableau » : module du tableau où arrive son circuit ; décoché : absent', () => {
    const on = garage(true);
    const encs = enclosures(on.roots);
    expect(encs.find((e) => e.board.id === on.sub.id)?.devices.map((d) => d.id)).toEqual([on.o.id, on.unit.id]);
    const off = garage(false);
    expect(enclosures(off.roots).find((e) => e.board.id === off.sub.id)?.devices.map((d) => d.id)).toEqual([off.o.id]);
  });

  it('départ vers un sous-tableau avec une lettre imposée : la lettre est son repère, sans décaler les circuits', () => {
    const g = garage(true);
    const num = computeNumbering(g.roots);
    expect(num.get(g.m.id)).toBe('M');
    expect(num.get(g.o.id)).toBe('A');
    const plain = garage(true);
    delete plain.m.props.fixedLetter;
    expect(computeNumbering(plain.roots).get(plain.m.id)).toBeUndefined();
  });
});
