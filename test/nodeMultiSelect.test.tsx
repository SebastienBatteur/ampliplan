/** Unifilaire et tableau : sélection multiple partagée (Ctrl + clic), panneau du groupe, déplacement d'un bloc sur le rail. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { UnifilarView } from '../src/ui/UnifilarView';
import { BoardView } from '../src/ui/BoardView';
import { PropsPanel } from '../src/ui/PropsPanel';
import { useStore } from '../src/store';
import { useNodeGroup } from '../src/ui/nodeGroup';
import { enclosures } from '../src/board/model';
import { createNode, emptyProject, findNode, walk } from '../src/model/tree';
import type { ElNode, Project, Pt } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
beforeAll(() => {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.setPointerCapture ??= () => undefined;
  proto.releasePointerCapture ??= () => undefined;
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  act(() => {
    useStore.getState().select(null);
    useNodeGroup.getState().clear();
  });
});

/** Trois circuits de prises sous le groupe « 30 mA ». */
function sample(): { p: Project; ids: string[] } {
  const p = emptyProject();
  const group = [...walk(p.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === '30 mA')!;
  const ids: string[] = [];
  for (const name of ['A', 'B', 'C']) {
    const cable = createNode('cable', { section: 2.5 });
    cable.children = [createNode('socket', { count: 1 })];
    const prot: ElNode = createNode('protection', { device: 'mcb', ratedCurrent: 20, circuitName: 'Prises ' + name });
    prot.children = [cable];
    group.children.push(prot);
    ids.push(prot.id);
  }
  return { p, ids };
}

function mount(el: JSX.Element) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(el));
  const svg = host.querySelector('svg.canvas') as SVGSVGElement | null;
  if (svg) svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  return svg!;
}
function client(svg: SVGSVGElement, q: Pt) {
  const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const s = Math.max(w / 1000, h / 1000);
  return { clientX: (q.x - x + (1000 * s - w) / 2) / s, clientY: (q.y - y + (1000 * s - h) / 2) / s };
}
function fire(el: Element, type: string, svg: SVGSVGElement, q: Pt, mods: { ctrlKey?: boolean; shiftKey?: boolean } = {}) {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...client(svg, q), ...mods }));
  });
}
const node = (id: string) => host!.querySelector(`[data-node="${id}"]`)!;

function load(p: Project) {
  act(() => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(p, 't.ampliplan');
  });
}

describe('unifilaire et tableau : sélection multiple', () => {
  it('unifilaire : Ctrl + clic sur deux disjoncteurs, panneau du groupe, suppression en une étape', () => {
    const { p, ids } = sample();
    load(p);
    act(() => useStore.getState().setView('unifilar'));
    mount(<UnifilarView />);
    act(() => node(ids[0]).dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })));
    expect(useStore.getState().selectedId).toBe(ids[0]);
    act(() => node(ids[1]).dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })));
    expect(useNodeGroup.getState().ids).toEqual([ids[0], ids[1]]);
    expect(node(ids[0]).getAttribute('class')).toContain('selected');
    // Clic simple sur un autre : sélection habituelle, groupe abandonné
    act(() => node(ids[2]).dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(useNodeGroup.getState().ids).toEqual([]);
    expect(useStore.getState().selectedId).toBe(ids[2]);
    act(() => node(ids[0]).dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })));
    expect(useNodeGroup.getState().ids).toEqual([ids[2], ids[0]]);
    // Panneau des propriétés : le groupe
    act(() => root!.unmount());
    root = createRoot(host!);
    act(() => root!.render(<PropsPanel />));
    expect(host!.textContent).toContain('2 éléments sélectionnés');
    const steps = useStore.getState().past.length;
    const del = [...host!.querySelectorAll('button')].find((b) => b.textContent === 'Supprimer')!;
    act(() => del.click());
    const after = useStore.getState().project;
    expect(findNode(after.roots, ids[0])).toBeFalsy();
    expect(findNode(after.roots, ids[2])).toBeFalsy();
    expect(findNode(after.roots, ids[1])).toBeTruthy();
    expect(useStore.getState().past.length).toBe(steps + 1);
  });

  it('tableau : deux appareils sélectionnés glissés ensemble sur le rail, posés d’un bloc', () => {
    const { p, ids } = sample();
    load(p);
    act(() => useStore.getState().setView('board'));
    const svg = mount(<BoardView />);
    const at = (id: string): Pt => {
      const tr = node(id).getAttribute('transform')!.match(/translate\(([-\d.]+),([-\d.]+)\)/)!;
      return { x: Number(tr[1]) + 5, y: Number(tr[2]) + 20 };
    };
    fire(node(ids[0]), 'pointerdown', svg, at(ids[0]), { ctrlKey: true });
    fire(svg, 'pointerup', svg, at(ids[0]), { ctrlKey: true });
    fire(node(ids[2]), 'pointerdown', svg, at(ids[2]), { ctrlKey: true });
    fire(svg, 'pointerup', svg, at(ids[2]), { ctrlKey: true });
    expect(useNodeGroup.getState().ids).toEqual([ids[0], ids[2]]);
    // Glisser le premier vers le début de la 2e rangée : les deux s'y posent côte à côte
    const enc = enclosures(useStore.getState().project.roots)[0];
    expect(enc.devices.some((d) => d.id === ids[0])).toBe(true);
    const rail = [...host!.querySelectorAll('rect.rail')][1]!;
    const ry = Number(rail.getAttribute('y')) + Number(rail.getAttribute('height')) / 2;
    const rx = Number(rail.getAttribute('x')) + 1; // pointeur juste au début du rail (appareil saisi à 5 du bord)
    const from = at(ids[0]);
    fire(node(ids[0]), 'pointerdown', svg, from);
    fire(svg, 'pointermove', svg, { x: rx + 5, y: ry });
    fire(svg, 'pointerup', svg, { x: rx + 5, y: ry });
    const slots = useStore.getState().project.boards?.[enc.board.id]?.slots ?? {};
    expect(slots[ids[0]]).toEqual({ row: 1, col: 0 });
    // Juste après le premier (disjoncteur 1P+N de 2 modules en gamme standard)
    expect(slots[ids[2]]).toEqual({ row: 1, col: 2 });
    expect(slots[ids[1]]).toBeUndefined();
  });
});
