/**
 * Différentiel d'un élément : vu et changé dans les propriétés, et au clic droit pour un élément ou une sélection.
 * Le circuit entier change de différentiel (dans le groupe du différentiel choisi).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { groupNetwork, moveToNetwork, networkOf, networkTargets } from '../src/model/rcdNetwork';
import { createNode, emptyProject, findNode, findParent, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { useStore } from '../src/store';
import { groupActions, nodeActions } from '../src/ui/nodeActions';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Tableau du projet vide (300 mA en tête, un 30 mA avec son groupe) + un second 30 mA, et deux circuits. */
function setup() {
  const p0 = emptyProject();
  const all = [...walk(p0.roots)].map((x) => x.node);
  const board = all.find((n) => n.kind === 'board' && n.props.name === 'Tableau principal')!;
  const group1 = all.find((n) => n.kind === 'board' && n.props.name === '30 mA')!;
  const rcd1 = findParent(p0.roots, group1.id)!;
  const rcd2 = createNode('protection', { device: 'rcd', ratedCurrent: 40, residualCurrent: 30, circuitName: 'Cuisine' });
  const group2 = createNode('board', { name: '30 mA' });
  rcd2.children.push(group2);
  const circuit = (name: string) => {
    const mcb = createNode('protection', { device: 'mcb', ratedCurrent: 16, circuitName: name });
    const cable = createNode('cable');
    const socket = createNode('socket');
    cable.children.push(socket);
    mcb.children.push(cable);
    return { mcb, socket };
  };
  const a = circuit('Salon');
  const b = circuit('Chambre');
  const fix = (n: ElNode): ElNode => ({
    ...n,
    children: [
      ...n.children.map(fix),
      ...(n.id === group1.id ? [a.mcb, b.mcb] : []),
      ...(n.id === board.id ? [rcd2] : []),
    ],
  });
  const p: Project = { ...p0, roots: p0.roots.map(fix) };
  return { p, board, rcd1, rcd2, group2, a, b };
}

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('réseau d’un élément', () => {
  it('différentiel qui protège une prise, circuit qui bouge avec elle, différentiels proposés', () => {
    const { p, board, rcd1, rcd2, a } = setup();
    const net = networkOf(p.roots, a.socket.id)!;
    expect(net.unit.id).toBe(a.mcb.id);
    expect(net.parent.id).toBe(rcd1.id);
    expect(net.board.id).toBe(board.id);
    expect(net.protectedBy?.id).toBe(rcd1.id);
    expect(networkTargets(net.board, [net.unit]).map((n) => n.id)).toEqual([board.id, rcd1.id, rcd2.id]);
    // Un différentiel : son amont (le tableau ou un autre différentiel, pas lui-même)
    const own = networkOf(p.roots, rcd2.id)!;
    expect(own.unit.id).toBe(rcd2.id);
    expect(networkTargets(own.board, [own.unit]).map((n) => n.id)).toEqual([board.id, rcd1.id]);
  });

  it('changer de différentiel : tout le circuit va dans le groupe du différentiel choisi', () => {
    const { p, rcd2, group2, a } = setup();
    const q = moveToNetwork(p, a.mcb.id, rcd2.id);
    expect(findParent(q.roots, a.mcb.id)?.id).toBe(group2.id);
    expect(findParent(q.roots, a.socket.id)).toBeTruthy();
    expect(networkOf(q.roots, a.socket.id)?.protectedBy?.id).toBe(rcd2.id);
    expect(moveToNetwork(q, a.mcb.id, rcd2.id)).toBe(q);
  });

  it('propriétés : différentiel du disjoncteur affiché et changé ; pour une prise, seulement affiché', () => {
    const { p, rcd2, group2, a } = setup();
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(a.socket.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<PropsPanel />));
    expect(el.querySelector('.network-field')!.textContent).toContain('30mA');
    expect(el.querySelector('.network-field select')).toBeNull();
    act(() => useStore.getState().select(a.mcb.id));
    const box = el.querySelector('.network-field')!;
    expect(box.textContent).toContain(t('network.label'));
    expect(box.textContent).toContain('30mA');
    const select = box.querySelector('select')!;
    expect(select.options.length).toBe(3);
    act(() => {
      select.value = rcd2.id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(findParent(useStore.getState().project.roots, a.mcb.id)?.id).toBe(group2.id);
    expect(el.querySelector('.network-field')!.textContent).toContain('Cuisine');
  });

  it('clic droit : un élément, puis une sélection de plusieurs', () => {
    const { p, rcd2, group2, a, b } = setup();
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    // Une prise : son circuit se choisit, pas son différentiel
    expect(nodeActions(findNode(p.roots, a.socket.id)!, 'unifilar').some((x) => x.label === t('action.network'))).toBe(false);
    const action = nodeActions(findNode(p.roots, a.mcb.id)!, 'unifilar').find((x) => x.label === t('action.network'))!;
    expect(action.sub?.map((s) => s.label)).toEqual([t('network.board'), expect.stringMatching(/^✓ .*30mA/), expect.stringContaining('Cuisine')]);
    // Sélection : les deux circuits passent ensemble sur le second 30 mA
    expect(groupNetwork(p.roots, [a.socket.id, b.socket.id])?.units.map((u) => u.id)).toEqual([a.mcb.id, b.mcb.id]);
    expect(groupActions([a.socket.id, b.socket.id]).some((x) => x.label === t('action.network'))).toBe(false);
    const group = groupActions([a.mcb.id, b.mcb.id]).find((x) => x.label === t('action.network'))!;
    act(() => group.sub!.find((s) => s.label.includes('Cuisine'))!.run());
    const q = useStore.getState().project;
    expect(findNode(q.roots, group2.id)!.children.map((c) => c.id)).toEqual([a.mcb.id, b.mcb.id]);
    expect(findParent(q.roots, rcd2.id)).toBeTruthy();
  });
});
