/**
 * Valeurs d'un élément créé d'après son amont : disjoncteur (pôles, courbe, pouvoir de coupure du tableau), câble
 * (cuivre, nature du courant, conducteurs selon les pôles) ; câble qui suit les pôles ; champs propres à un appareil.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ancestors, createNode, emptyProject, findNode } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { cablesFollow, conductorsFor, contextProps, sectionFor } from '../src/model/contextProps';
import { applyWiring, realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => useStore.getState().select(null));
});

function withPeers(supply: string, peer?: Record<string, unknown>): { p: Project; group: ElNode } {
  const p = emptyProject();
  p.meta.supply = supply;
  const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
  const group = rcd.children[0];
  if (peer) {
    for (let i = 0; i < 2; i++) {
      const prot = createNode('protection', { device: 'mcb', ...peer });
      const cable = createNode('cable');
      cable.children.push(createNode('socket'));
      prot.children.push(cable);
      group.children.push(prot);
    }
  }
  return { p, group };
}

const newCircuit = (p: Project, rcdId: string) => {
  const socket = createNode('socket');
  const q = applyWiring(p, {
    boardId: realBoards(p)[0].id,
    moves: [],
    newCircuits: [{ key: 'k', name: 'Prises', category: 'sockets', nodes: [socket], points: 1, needs30: true, section: 2.5, rated: 20, parent: { rcd: rcdId } }],
    newRcds: 0,
    loads: [],
    warnings: [],
  });
  const cable = ancestors(q.roots, socket.id).at(-1)!;
  const prot = ancestors(q.roots, cable.id).at(-1)!;
  return { prot, cable };
};

describe('valeurs d’un élément créé automatiquement', () => {
  it('disjoncteur : pôles, courbe et pouvoir de coupure repris du tableau ; câble en cuivre, alternatif, 3 conducteurs', () => {
    const { p } = withPeers('3N x 400V ~ 50Hz', { poles: '1P+N', curve: 'B', breakingCapacity: 6 });
    const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
    const { prot, cable } = newCircuit(p, rcd.id);
    expect(prot.props).toMatchObject({ device: 'mcb', poles: '1P+N', curve: 'B', breakingCapacity: 6, ratedCurrent: 20 });
    expect(cable.props).toMatchObject({ material: 'Cu', current: 'ac', conductors: 3, section: 2.5 });
  });

  it('sans autre disjoncteur : pôles selon le réseau, courbe C, 3 kA', () => {
    const { p } = withPeers('2 x 230V ~ 50Hz');
    const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
    const { prot } = newCircuit(p, rcd.id);
    expect(prot.props).toMatchObject({ poles: '2P', curve: 'C', breakingCapacity: 3 });
  });

  it('câble en aval d’un onduleur : continu, conducteurs non déduits', () => {
    const p = emptyProject();
    const inv = createNode('inverter');
    const cable = createNode('cable', {}, {});
    const ctx = contextProps(p, [...p.roots, inv], { ...cable, props: {} });
    expect(ctx).toEqual({ material: 'Cu', current: 'dc' });
  });

  it('conducteurs selon les pôles ; le câble suit un changement de pôles s’il n’a pas été changé à la main', () => {
    expect(['1P+N', '2P', '3P', '3P+N', '4P'].map(conductorsFor)).toEqual([3, 3, 4, 5, 5]);
    const prot = createNode('protection', { device: 'mcb', poles: '2P' });
    prot.children = [createNode('cable', { conductors: 3 }), createNode('cable', { conductors: 4 })];
    const next = cablesFollow({ ...prot, props: { ...prot.props, poles: '4P' } }, prot.props);
    expect(next.children.map((c) => c.props.conductors)).toEqual([5, 4]);
  });

  it('ajout à la main sous un disjoncteur 4P : câble à 5 conducteurs ; pôles changés : le câble suit', () => {
    useStore.getState().loadProject(emptyProject(), 'test.json');
    const board = realBoards(useStore.getState().project)[0];
    act(() => useStore.getState().addChild(board.id, 'protection'));
    const protId = useStore.getState().selectedId!;
    act(() => useStore.getState().setProps(protId, { poles: '4P' }));
    act(() => useStore.getState().addChild(protId, 'cable'));
    const cableId = useStore.getState().selectedId!;
    expect(findNode(useStore.getState().project.roots, cableId)!.props).toMatchObject({ conductors: 5, material: 'Cu', current: 'ac' });
    act(() => useStore.getState().setProps(protId, { poles: '1P+N' }));
    expect(findNode(useStore.getState().project.roots, cableId)!.props.conductors).toBe(3);
  });
});

describe('section d’après le calibre (tableau 4.11, minimum du 5.2.1.2)', () => {
  it('plus petite section admise, 2,5 mm² au moins, 1,5 mm² sans socle de prise', () => {
    expect([16, 20, 25, 32, 40].map((a) => sectionFor(a, 'mcb'))).toEqual([2.5, 2.5, 4, 6, 6]);
    expect([10, 16, 20].map((a) => sectionFor(a, 'mcb', true))).toEqual([1.5, 1.5, 2.5]);
    expect(sectionFor(20, 'fuse')).toBe(4);
    expect(sectionFor(160, 'mcb')).toBeUndefined();
    expect(sectionFor(undefined, 'mcb')).toBeUndefined();
  });

  it('ajout à la main : section du calibre ; calibre changé : la section suit, sauf si elle a été changée à la main', () => {
    useStore.getState().loadProject(emptyProject(), 'test.json');
    const board = realBoards(useStore.getState().project)[0];
    act(() => useStore.getState().addChild(board.id, 'protection'));
    const protId = useStore.getState().selectedId!;
    act(() => useStore.getState().setProps(protId, { ratedCurrent: 32 }));
    act(() => useStore.getState().addChild(protId, 'cable'));
    const cableId = useStore.getState().selectedId!;
    const cable = () => findNode(useStore.getState().project.roots, cableId)!.props;
    expect(cable().section).toBe(6);
    act(() => useStore.getState().setProps(protId, { ratedCurrent: 20 }));
    expect(cable().section).toBe(2.5);
    act(() => useStore.getState().setProps(cableId, { section: 10 }));
    act(() => useStore.getState().setProps(protId, { ratedCurrent: 40 }));
    expect(cable().section).toBe(10);
  });
});

describe('panneau des propriétés d’une protection', () => {
  it('disjoncteur : ni sensibilité ni type de différentiel ; différentiel : ni courbe ni pouvoir de coupure', () => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(emptyProject(), 'test.json');
    const board = realBoards(useStore.getState().project)[0];
    act(() => useStore.getState().addChild(board.id, 'protection'));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<PropsPanel />));
    expect(host.textContent).toContain('Courbe');
    expect(host.textContent).not.toContain('Sensibilité différentielle');
    const rcd = board.children.find((c) => c.kind === 'protection')!;
    act(() => useStore.getState().select(rcd.id));
    expect(host.textContent).toContain('Sensibilité différentielle');
    expect(host.textContent).not.toContain('Courbe');
  });
});
