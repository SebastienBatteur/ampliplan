/** Va-et-vient : ordre du câblage déduit du plan (1er interrupteur → 2e → lampe), à la pose ou au raccordement. */
import { describe, expect, it } from 'vitest';
import { orderCommandGroup } from '../src/plan/commandOrder';
import { createNode, emptyPage, emptyProject, findNode, findParent } from '../src/model/tree';
import type { ElNode, Project, Pt } from '../src/model/types';
import { useStore } from '../src/store';
import { nodeActions } from '../src/ui/nodeActions';

function setup(place: Record<string, Pt>) {
  const lamp = createNode('light');
  const door = createNode('switch', { switchType: 'twoWay' });
  const bed = createNode('switch', { switchType: 'twoWay' });
  const box = createNode('junctionBox');
  // Comme sur le plan de la chambre 1 : le 2e interrupteur et la lampe sous le 1er
  bed.children.push(door, lamp);
  box.children.push(bed);
  const cable = createNode('cable');
  cable.children.push(box);
  const prot = createNode('protection');
  prot.children.push(cable);
  const p0 = emptyProject();
  const ids: Record<string, ElNode> = { lamp, door, bed, box };
  const page = { ...emptyPage('P'), symbols: Object.entries(place).map(([k, pos]) => ({ nodeId: ids[k].id, pos, rotation: 0 })) };
  const p: Project = { ...p0, roots: [{ ...p0.roots[0], children: [...p0.roots[0].children, prot] }], plan: { ...p0.plan, pages: [page] } };
  return { p, lamp, door, bed, box };
}

describe('orderCommandGroup', () => {
  it('1er interrupteur : le plus proche de la boîte posée ; lampe sous le 2e', () => {
    const { p, lamp, door, bed, box } = setup({ box: { x: 0, y: 0 }, door: { x: 100, y: 0 }, bed: { x: 900, y: 0 }, lamp: { x: 500, y: 500 } });
    const q = orderCommandGroup(p, lamp.id);
    expect(q).not.toBe(p);
    expect(findParent(q.roots, door.id)?.id).toBe(box.id);
    expect(findParent(q.roots, bed.id)?.id).toBe(door.id);
    expect(findParent(q.roots, lamp.id)?.id).toBe(bed.id);
    // Déjà rangé : rien ne change
    expect(orderCommandGroup(q, door.id)).toBe(q);
  });

  it('rien posé en amont : le premier actuel reste en tête, la lampe passe sous le 2e', () => {
    const { p, lamp, door, bed } = setup({ door: { x: 100, y: 0 }, bed: { x: 900, y: 0 }, lamp: { x: 500, y: 500 } });
    const q = orderCommandGroup(p, door.id);
    expect(findParent(q.roots, door.id)?.id).toBe(bed.id);
    expect(findParent(q.roots, lamp.id)?.id).toBe(door.id);
  });

  it('interrupteur pas posé ou autre commande : rien ne change', () => {
    const { p, lamp } = setup({ door: { x: 100, y: 0 }, lamp: { x: 500, y: 500 } });
    expect(orderCommandGroup(p, lamp.id)).toBe(p);
    const { p: p2, lamp: lamp2, door: door2 } = setup({ door: { x: 100, y: 0 }, bed: { x: 900, y: 0 }, lamp: { x: 500, y: 500 } });
    const single = { ...p2, roots: p2.roots.map(function fix(n: ElNode): ElNode {
      return { ...n, props: n.id === door2.id ? { ...n.props, switchType: 'single' } : n.props, children: n.children.map(fix) };
    }) };
    expect(orderCommandGroup(single, lamp2.id)).toBe(single);
    expect(findNode(single.roots, lamp2.id)).toBeTruthy();
  });

  it('permutateur placé entre les deux va-et-vient', () => {
    const { p, lamp, door, bed, box } = setup({ box: { x: 0, y: 0 }, door: { x: 100, y: 0 }, bed: { x: 900, y: 0 }, lamp: { x: 500, y: 500 } });
    const mid = createNode('switch', { switchType: 'intermediate' });
    const withMid: Project = {
      ...p,
      roots: p.roots.map(function add(n: ElNode): ElNode {
        return { ...n, children: [...n.children.map(add), ...(n.id === bed.id ? [mid] : [])] };
      }),
      plan: { ...p.plan, pages: [{ ...p.plan.pages[0], symbols: [...p.plan.pages[0].symbols, { nodeId: mid.id, pos: { x: 500, y: 0 }, rotation: 0 }] }] },
    };
    const q = orderCommandGroup(withMid, mid.id);
    expect(findParent(q.roots, door.id)?.id).toBe(box.id);
    expect(findParent(q.roots, mid.id)?.id).toBe(door.id);
    expect(findParent(q.roots, bed.id)?.id).toBe(mid.id);
    expect(findParent(q.roots, lamp.id)?.id).toBe(bed.id);
  });
  it('clic droit : « Ranger automatiquement » seulement si l’ordre change', () => {
    const { p, lamp, door, bed } = setup({ box: { x: 0, y: 0 }, door: { x: 100, y: 0 }, bed: { x: 900, y: 0 }, lamp: { x: 500, y: 500 } });
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(p, 'x.json');
    const label = useStore.getState().t('action.autoOrder');
    const action = nodeActions(findNode(p.roots, lamp.id)!, 'plan').find((a) => a.label === label)!;
    expect(action).toBeTruthy();
    action.run();
    const q = useStore.getState().project;
    expect(findParent(q.roots, bed.id)?.id).toBe(door.id);
    expect(findParent(q.roots, lamp.id)?.id).toBe(bed.id);
    expect(useStore.getState().linkNote?.key).toBe('chain.ordered');
    expect(nodeActions(findNode(q.roots, lamp.id)!, 'plan').some((a) => a.label === label)).toBe(false);
  });
  it('va-et-vient pas encore raccordé à un circuit (non raccordés) : rangé aussi', () => {
    const lamp = createNode('light');
    const door = createNode('switch', { switchType: 'twoWay' });
    const bed = createNode('switch', { switchType: 'twoWay' });
    door.children.push(bed, lamp);
    const p0 = emptyProject();
    const page = { ...emptyPage('P'), symbols: [door, bed, lamp].map((n, i) => ({ nodeId: n.id, pos: { x: i * 100, y: 0 }, rotation: 0 })) };
    const p: Project = { ...p0, loose: [door], plan: { ...p0.plan, pages: [page] } };
    const q = orderCommandGroup(p, door.id);
    expect(q.roots).toBe(p.roots);
    expect(findParent(q.loose, bed.id)?.id).toBe(door.id);
    expect(findParent(q.loose, lamp.id)?.id).toBe(bed.id);
    useStore.getState().loadProject(p, 'x.json');
    const label = useStore.getState().t('action.autoOrder');
    expect(nodeActions(door, 'plan').some((a) => a.label === label)).toBe(true);
  });
});
