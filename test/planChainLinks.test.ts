/** Plan : traits entre l'élément sélectionné et les éléments posés qui lui sont reliés (amont et aval). */
import { describe, expect, it } from 'vitest';
import { chainLinks } from '../src/plan/chainLinks';
import { chainIds, createNode, emptyPage } from '../src/model/tree';

describe('chainLinks', () => {
  it('va-et-vient : interrupteur → interrupteur → lampe, en sautant ce qui n’est pas posé', () => {
    const lamp = createNode('light');
    const s2 = createNode('switch', { switchType: 'twoWay' });
    const s1 = createNode('switch', { switchType: 'twoWay' });
    const cable = createNode('cable');
    const other = createNode('socket');
    s2.children.push(lamp);
    s1.children.push(s2);
    cable.children.push(s1, other);
    const circuit = createNode('protection');
    circuit.children.push(cable);
    const page = { ...emptyPage('P'), symbols: [s1, s2, lamp, other].map((n, i) => ({ nodeId: n.id, pos: { x: i, y: 0 }, rotation: 0 })) };
    const nodes = [circuit];
    // Lampe sélectionnée : ses deux interrupteurs ; la prise du même câble n'est pas reliée à elle
    expect(chainLinks(nodes, page, chainIds(nodes, lamp.id))).toEqual(expect.arrayContaining([{ from: s1.id, to: s2.id }, { from: s2.id, to: lamp.id }]));
    expect(chainLinks(nodes, page, chainIds(nodes, lamp.id))).toHaveLength(2);
    // 2e interrupteur non posé : le 1er est relié directement à la lampe
    const without = { ...page, symbols: page.symbols.filter((s) => s.nodeId !== s2.id) };
    expect(chainLinks(nodes, without, chainIds(nodes, lamp.id))).toEqual([{ from: s1.id, to: lamp.id }]);
    // Prise seule sur son câble : aucun trait
    expect(chainLinks(nodes, page, chainIds(nodes, other.id))).toEqual([]);
  });
  it('va-et-vient dont le 2e interrupteur et la lampe sont sous le 1er : le groupe entier, quel que soit le clic', () => {
    const lamp = createNode('light');
    const s2 = createNode('switch', { switchType: 'twoWay' });
    const s1 = createNode('switch', { switchType: 'twoWay' });
    const other = createNode('socket');
    s1.children.push(s2, lamp);
    const cable = createNode('cable');
    cable.children.push(s1, other);
    const circuit = createNode('protection');
    circuit.children.push(cable);
    const nodes = [circuit];
    const page = { ...emptyPage('P'), symbols: [s1, s2, lamp, other].map((n, i) => ({ nodeId: n.id, pos: { x: i, y: 0 }, rotation: 0 })) };
    const links = [{ from: s1.id, to: s2.id }, { from: s1.id, to: lamp.id }];
    for (const id of [s1.id, s2.id, lamp.id]) {
      expect(chainLinks(nodes, page, chainIds(nodes, id))).toEqual(expect.arrayContaining(links));
      expect(chainLinks(nodes, page, chainIds(nodes, id))).toHaveLength(2);
      expect(chainIds(nodes, id).has(other.id)).toBe(false);
    }
  });
  it('pas de trait depuis le tableau vers les éléments de ses circuits', () => {
    const lamp = createNode('light');
    const socket = createNode('socket');
    const cable = createNode('cable');
    cable.children.push(lamp, socket);
    const circuit = createNode('protection');
    circuit.children.push(cable);
    const board = createNode('board');
    board.children.push(circuit);
    const nodes = [board];
    const page = { ...emptyPage('P'), symbols: [board, lamp, socket].map((n, i) => ({ nodeId: n.id, pos: { x: i, y: 0 }, rotation: 0 })) };
    expect(chainLinks(nodes, page, chainIds(nodes, board.id))).toEqual([]);
    expect(chainLinks(nodes, page, chainIds(nodes, lamp.id))).toEqual([]);
  });
});
