/**
 * Circuit d'un élément de ligne : choisi dans les propriétés ou au clic droit (« Raccorder au circuit… »), aussi pour
 * un élément pas encore raccordé ; un va-et-vient change de circuit en entier.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { circuitChoices, circuitOf, circuitRooms, circuitUnit, rankCircuits } from '../src/model/circuitChoice';
import { createNode, emptyPage, emptyProject, findNode, findParent, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { useStore } from '../src/store';
import { groupActions, nodeActions } from '../src/ui/nodeActions';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Deux circuits sous le 30 mA du projet vide (« Salon » avec une prise, « Garage » vide) et un va-et-vient non raccordé. */
function setup() {
  const p0 = emptyProject();
  const group = [...walk(p0.roots)].map((x) => x.node).find((n) => n.kind === 'board' && n.props.name === '30 mA')!;
  const salon = createNode('protection', { device: 'mcb', ratedCurrent: 16, circuitName: 'Salon' });
  const cable = createNode('cable');
  const socket = createNode('socket');
  cable.children.push(socket);
  salon.children.push(cable);
  const garage = createNode('protection', { device: 'mcb', ratedCurrent: 10, circuitName: 'Garage' });
  const door = createNode('switch', { switchType: 'twoWay' });
  const back = createNode('switch', { switchType: 'twoWay' });
  const lamp = createNode('light');
  back.children.push(lamp);
  door.children.push(back);
  const loneSocket = createNode('socket');
  const fix = (n: ElNode): ElNode => ({ ...n, children: [...n.children.map(fix), ...(n.id === group.id ? [salon, garage] : [])] });
  const p: Project = { ...p0, roots: p0.roots.map(fix), loose: [door, loneSocket] };
  return { p, salon, garage, socket, door, back, lamp, loneSocket };
}

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('circuit d’un élément', () => {
  it('circuits proposés, circuit actuel, ce qui bouge avec l’élément', () => {
    const { p, salon, garage, socket, door, lamp } = setup();
    expect(circuitChoices(p.roots).map((n) => n.id)).toEqual([salon.id, garage.id]);
    expect(circuitOf(p.roots, socket.id)?.id).toBe(salon.id);
    expect(circuitUnit(p.roots, p.loose, socket.id)?.id).toBe(socket.id);
    // Non raccordé : tout le va-et-vient
    expect(circuitUnit(p.roots, p.loose, lamp.id)?.id).toBe(door.id);
  });

  it('clic droit sur la lampe d’un va-et-vient non raccordé : tout le groupe va sur le circuit choisi', () => {
    const { p, garage, door, back, lamp } = setup();
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const action = nodeActions(findNode(p.loose, lamp.id)!, 'plan', { delete: false }).find((a) => a.label === t('action.circuit'))!;
    expect(action.sub?.map((s) => s.label)).toEqual([expect.stringContaining('Salon'), expect.stringContaining('Garage')]);
    act(() => action.sub![1].run());
    const q = useStore.getState().project;
    expect(q.loose.some((n) => n.id === door.id)).toBe(false);
    expect(circuitOf(q.roots, lamp.id)?.id).toBe(garage.id);
    expect(findParent(q.roots, back.id)?.id).toBe(door.id);
    expect(findParent(q.roots, door.id)?.kind).toBe('cable');
  });

  it('propriétés : « Pas encore raccordé », puis raccordé au circuit choisi', () => {
    const { p, salon, loneSocket } = setup();
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(loneSocket.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<PropsPanel />));
    const select = [...el.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.textContent === t('circuit.none')))!;
    expect(select.value).toBe('');
    act(() => {
      select.value = salon.id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(circuitOf(useStore.getState().project.roots, loneSocket.id)?.id).toBe(salon.id);
    // Raccordé : son différentiel est affiché aussi
    expect(el.textContent).toContain(t('network.label'));
  });

  it('sélection de plusieurs : raccordés ensemble au même circuit, en une étape', () => {
    const { p, garage, socket, loneSocket } = setup();
    act(() => useStore.getState().setLang('fr'));
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const [circuit] = groupActions([socket.id, loneSocket.id]);
    act(() => circuit.sub!.find((s) => s.label.includes('Garage'))!.run());
    const q = useStore.getState().project;
    expect(circuitOf(q.roots, socket.id)?.id).toBe(garage.id);
    expect(circuitOf(q.roots, loneSocket.id)?.id).toBe(garage.id);
    expect(useStore.getState().past.length).toBe(1);
  });
  it('circuits de la même pièce proposés en tête, sans rien raccorder', () => {
    const { p, salon, garage, loneSocket } = setup();
    // Une prise du Garage déjà sur le circuit « Garage » ; la prise non raccordée est aussi au Garage
    const there = { ...createNode('socket'), location: 'Garage' };
    const cable = { ...createNode('cable'), children: [there] };
    const fix = (n: ElNode): ElNode => (n.id === garage.id ? { ...n, children: [cable] } : { ...n, children: n.children.map(fix) });
    const q: Project = { ...p, roots: p.roots.map(fix), loose: p.loose.map((n) => (n.id === loneSocket.id ? { ...n, location: 'garage ' } : n)) };
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(q, 'x.json'));
    const action = nodeActions(findNode(q.loose, loneSocket.id)!, 'plan').find((a) => a.label === t('action.circuit'))!;
    expect(action.sub!.map((s) => s.label)).toEqual([expect.stringMatching(/Garage \(même pièce\)$/), expect.stringContaining('Salon')]);
    act(() => useStore.getState().select(loneSocket.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<PropsPanel />));
    const groups = [...el.querySelectorAll('.circuit-field optgroup')].map((g) => [g.getAttribute('label'), [...g.querySelectorAll('option')].map((o) => o.getAttribute('value'))]);
    expect(groups).toEqual([
      [t('circuit.sameRoom', { room: 'garage' }), [garage.id]],
      [t('circuit.others'), [salon.id]],
    ]);
    // Rien n'est raccordé d'office
    expect(useStore.getState().project.loose.some((n) => n.id === loneSocket.id)).toBe(true);
  });
  it('nom d’après les pièces alimentées, distance sur le plan, monophasé / triphasé', () => {
    const p0 = emptyProject();
    const group = [...walk(p0.roots)].map((x) => x.node).find((n) => n.kind === 'board' && n.props.name === '30 mA')!;
    const circuit = (poles: string, ...pts: { loc: string; id?: string }[]) => {
      const mcb = createNode('protection', { device: 'mcb', ratedCurrent: 16, poles });
      const cable = createNode('cable');
      for (const x of pts) cable.children.push({ ...createNode('light'), location: x.loc });
      mcb.children.push(cable);
      return mcb;
    };
    const near = circuit('2P', { loc: 'Garage - Chambre 2' }, { loc: 'Chambre 2' });
    const far = circuit('2P', { loc: 'Living' });
    const tri = circuit('4P', { loc: 'Atelier' });
    const fix = (n: ElNode): ElNode => ({ ...n, children: [...n.children.map(fix), ...(n.id === group.id ? [far, tri, near] : [])] });
    const lamp = { ...createNode('light'), location: 'Bureau' };
    const ids = (c: ElNode) => [...walk(c.children)].filter((x) => x.node.kind === 'light').map((x) => x.node.id);
    const page = {
      ...emptyPage('P'),
      symbols: [
        { nodeId: lamp.id, pos: { x: 0, y: 0 }, rotation: 0 },
        { nodeId: ids(near)[1], pos: { x: 3000, y: 4000 }, rotation: 0 },
        { nodeId: ids(far)[0], pos: { x: 9000, y: 0 }, rotation: 0 },
      ],
    };
    const p: Project = { ...p0, roots: p0.roots.map(fix), loose: [lamp], plan: { ...p0.plan, pages: [page] } };
    expect(circuitRooms(p, near)).toBe('Garage - Chambre 2');
    const r = rankCircuits(p, [lamp]);
    expect(r.map((x) => [x.node.id, x.distance, x.phaseMismatch])).toEqual([
      [near.id, 5000, false],
      [far.id, 9000, false],
      [tri.id, undefined, true],
    ]);
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const action = nodeActions(lamp, 'plan').find((a) => a.label === t('action.circuit'))!;
    expect(action.sub!.map((s) => s.label)).toEqual([
      expect.stringMatching(/Disjoncteur 16A — Garage - Chambre 2 \(à 5 m\)$/),
      expect.stringMatching(/Living \(à 9 m\)$/),
      expect.stringMatching(/Atelier \(triphasé\)$/),
    ]);
  });

  it('même pièce : aussi quand l’emplacement d’un circuit en nomme plusieurs', () => {
    const { p, garage, loneSocket } = setup();
    const there = { ...createNode('light'), location: 'Garage - Chambre 2' };
    const fix = (n: ElNode): ElNode => (n.id === garage.id ? { ...n, children: [{ ...createNode('cable'), children: [there] }] } : { ...n, children: n.children.map(fix) });
    const q: Project = { ...p, roots: p.roots.map(fix), loose: p.loose.map((n) => (n.id === loneSocket.id ? { ...n, location: 'Chambre 2' } : n)) };
    expect(rankCircuits(q, [findNode(q.loose, loneSocket.id)!])[0]).toMatchObject({ node: { id: garage.id }, sameRoom: true });
  });
});
