/** Unifilaire : glisser-déposer des éléments, couper, copier, coller (une étape d'annulation, règles d'ajout). */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { UnifilarView } from '../src/ui/UnifilarView';
import { useStore } from '../src/store';
import { useNodeGroup } from '../src/ui/nodeGroup';
import { copyNow, cutNow, pasteNow } from '../src/ui/clip';
import { createNode, dropCheck, emptyProject, findNode, findParent, moveNodes, walk } from '../src/model/tree';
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
    useStore.setState({ clipboard: null, dropNote: null });
    useNodeGroup.getState().clear();
  });
});

/** Trois circuits de prises (A, B, C) sous le groupe « 30 mA », une prise chacun. */
function sample(): { p: Project; prot: string[]; cables: string[]; sockets: string[]; group: string } {
  const p = emptyProject();
  const group = [...walk(p.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === '30 mA')!;
  const prot: string[] = [];
  const cables: string[] = [];
  const sockets: string[] = [];
  for (const name of ['A', 'B', 'C']) {
    const socket = createNode('socket', { count: 1 });
    const cable = createNode('cable', { section: 2.5 });
    cable.children = [socket];
    const pr: ElNode = createNode('protection', { device: 'mcb', ratedCurrent: 20, circuitName: 'Prises ' + name });
    pr.children = [cable];
    group.children.push(pr);
    prot.push(pr.id);
    cables.push(cable.id);
    sockets.push(socket.id);
  }
  return { p, prot, cables, sockets, group: group.id };
}

function load(p: Project) {
  act(() => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(p, 't.voltaplan');
    useStore.getState().setView('unifilar');
  });
}
const roots = () => useStore.getState().project.roots;
const childIds = (id: string) => findNode(roots(), id)!.children.map((c) => c.id);

function mount() {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<UnifilarView />));
  const svg = host.querySelector('svg.canvas') as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  return svg;
}
function client(svg: SVGSVGElement, q: Pt) {
  const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const s = Math.max(w / 1000, h / 1000);
  return { clientX: (q.x - x + (1000 * s - w) / 2) / s, clientY: (q.y - y + (1000 * s - h) / 2) / s };
}
function fire(el: Element, type: string, svg: SVGSVGElement, q: Pt, mods: { ctrlKey?: boolean } = {}) {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...client(svg, q), ...mods }));
  });
}
const node = (id: string) => host!.querySelector(`[data-node="${id}"]`)!;
/** Point du dessin dans le cadre de l'élément : fx, fy de 0 à 1 (0,5 : le milieu). */
function at(id: string, fx = 0.5, fy = 0.5): Pt {
  const g = node(id);
  const tr = g.getAttribute('transform')!.match(/translate\(([-\d.]+),([-\d.]+)\)/)!;
  const r = g.querySelector('rect.hitbox')!;
  const n = (a: string) => Number(r.getAttribute(a));
  return { x: Number(tr[1]) + n('x') + n('width') * fx, y: Number(tr[2]) + n('y') + n('height') * fy };
}
/** Clic complet (appui, relâché, clic) sur un élément. */
function click(svg: SVGSVGElement, id: string, mods: { ctrlKey?: boolean } = {}) {
  fire(node(id), 'pointerdown', svg, at(id), mods);
  fire(node(id), 'pointerup', svg, at(id), mods);
  act(() => node(id).dispatchEvent(new MouseEvent('click', { bubbles: true, ...mods })));
}
/** Glisse l'élément `id` jusqu'au point `to` ; `drop` : relâcher (sinon le glisser reste en cours). */
function dragTo(svg: SVGSVGElement, id: string, to: Pt, drop = true) {
  const from = at(id);
  fire(node(id), 'pointerdown', svg, from);
  fire(svg, 'pointermove', svg, { x: from.x + 20, y: from.y + 20 });
  fire(svg, 'pointermove', svg, to);
  if (drop) fire(svg, 'pointerup', svg, to);
}

describe('arbre : vérification et déplacement', () => {
  it('refuse une prise sous un tableau, un élément sous ses descendants ; déplace en gardant l’ordre', () => {
    const { p, prot, cables, sockets, group } = sample();
    expect(dropCheck(p.roots, ['socket'], group, 'in').refusal).toEqual({ key: 'drop.kind', child: 'socket', parent: 'board' });
    expect(dropCheck(p.roots, ['protection'], cables[0], 'in', [prot[0]]).refusal?.key).toBe('drop.self');
    expect(dropCheck(p.roots, ['meter'], p.roots[0].id, 'after', [p.roots[0].children[0].id]).refusal?.key).toBe('drop.root');
    expect(dropCheck(p.roots, ['socket'], sockets[0], 'after').refusal).toBeNull();
    const moved = moveNodes(p.roots, [sockets[2], sockets[1]], cables[0], 'in');
    expect(findNode(moved, cables[0])!.children.map((c) => c.id)).toEqual(sockets);
  });
});

describe('unifilaire : glisser-déposer', () => {
  it('change l’ordre des circuits sous le même groupe (bord de l’élément), en une étape d’annulation', () => {
    const { p, prot, group } = sample();
    load(p);
    const svg = mount();
    const steps = useStore.getState().past.length;
    dragTo(svg, prot[2], at(prot[0], 0.05, 0.5), false);
    expect(host!.querySelector('[data-drop]')?.getAttribute('data-drop')).toBe('before');
    expect(node(prot[2]).getAttribute('class')).toContain('cut');
    fire(svg, 'pointerup', svg, at(prot[0], 0.05, 0.5));
    expect(childIds(group)).toEqual([prot[2], prot[0], prot[1]]);
    expect(useStore.getState().past.length).toBe(steps + 1);
    act(() => useStore.getState().undo());
    expect(childIds(group)).toEqual(prot);
  });

  it('passe une prise sous le câble d’un autre circuit ; la sélection multiple suit d’un bloc', () => {
    const { p, cables, sockets } = sample();
    load(p);
    const svg = mount();
    dragTo(svg, sockets[1], at(cables[0]));
    expect(childIds(cables[0])).toEqual([sockets[0], sockets[1]]);
    expect(childIds(cables[1])).toEqual([]);
    // Deux prises sélectionnées (Ctrl + clic) : glisser l'une emmène les deux
    click(svg, sockets[0]);
    click(svg, sockets[1], { ctrlKey: true });
    dragTo(svg, sockets[0], at(cables[2]));
    expect(childIds(cables[2])).toEqual([sockets[2], sockets[0], sockets[1]]);
    expect(useNodeGroup.getState().ids).toEqual([sockets[0], sockets[1]]);
  });

  it('dépôt interdit : marque rouge, raison affichée, rien ne change ; Échap abandonne le glisser', () => {
    const { p, prot, sockets, group } = sample();
    load(p);
    const svg = mount();
    const before = useStore.getState().project;
    // Une prise sur la barre d'un tableau
    const bus = host!.querySelector(`g[data-node="${group}"] rect.hitbox`)!;
    const q = { x: Number(bus.getAttribute('x')) + Number(bus.getAttribute('width')) / 2, y: Number(bus.getAttribute('y')) + 6 };
    dragTo(svg, sockets[0], q, false);
    expect(host!.querySelector('.drop-mark.bad')).toBeTruthy();
    expect(svg.getAttribute('class')).toContain('no-drop');
    fire(svg, 'pointerup', svg, q);
    expect(useStore.getState().project).toBe(before);
    expect(host!.querySelector('.drop-note')!.textContent).toContain('« Prise » ne peut pas aller directement sous « Tableau »');
    // Un circuit sur sa propre prise : pas de cible
    dragTo(svg, prot[0], at(sockets[0]), false);
    expect(host!.querySelector('[data-drop]')).toBeNull();
    // Échap : abandon, la sélection reste
    act(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(host!.querySelector('[data-drop]')).toBeNull();
    fire(svg, 'pointerup', svg, at(sockets[0]));
    expect(useStore.getState().project).toBe(before);
    expect(useStore.getState().selectedId).toBe(prot[0]);
  });

  it('au milieu d’une prise (rien ne va dessous) : la prise va à côté d’elle', () => {
    const { p, cables, sockets } = sample();
    load(p);
    const svg = mount();
    dragTo(svg, sockets[2], at(sockets[0]));
    expect(childIds(cables[0]).sort()).toEqual([sockets[0], sockets[2]].sort());
  });

  it('un appareil qui change de tableau y perd sa place ; dans le même tableau, il la garde', () => {
    const { p, prot, group } = sample();
    const sub = createNode('board', { name: 'Garage' });
    const feed = createNode('protection', { device: 'mcb', ratedCurrent: 32 });
    const cable = createNode('cable', { section: 6 });
    cable.children = [sub];
    feed.children = [cable];
    findNode(p.roots, group)!.children.push(feed);
    const main = [...walk(p.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === 'Tableau principal')!;
    p.boards = { [main.id]: { slots: { [prot[0]]: { row: 0, col: 0 }, [prot[1]]: { row: 0, col: 1 } } } };
    load(p);
    act(() => useStore.getState().moveTo([prot[1]], prot[0], 'before'));
    expect(useStore.getState().project.boards![main.id].slots[prot[1]]).toEqual({ row: 0, col: 1 });
    act(() => useStore.getState().moveTo([prot[0]], sub.id, 'in'));
    expect(findParent(roots(), prot[0])!.id).toBe(sub.id);
    expect(useStore.getState().project.boards![main.id].slots[prot[0]]).toBeUndefined();
  });
});

describe('unifilaire : couper, copier, coller', () => {
  it('copier puis coller : copie avec de nouveaux identifiants sous l’élément visé, sinon à côté', () => {
    const { p, cables, sockets } = sample();
    load(p);
    act(() => useStore.getState().select(sockets[0]));
    act(() => copyNow());
    act(() => useStore.getState().select(cables[1]));
    act(() => void pasteNow());
    const kids = childIds(cables[1]);
    expect(kids).toHaveLength(2);
    expect(kids[1]).not.toBe(sockets[0]);
    expect(findNode(roots(), kids[1])!.kind).toBe('socket');
    expect(useStore.getState().selectedId).toBe(kids[1]);
    // Collé sur une prise (rien ne va dessous) : juste après elle
    act(() => useStore.getState().select(sockets[2]));
    act(() => void pasteNow());
    expect(childIds(cables[2])).toHaveLength(2);
    expect(childIds(cables[2])[0]).toBe(sockets[2]);
    // Sur un tableau : refusé, avec la raison
    const steps = useStore.getState().past.length;
    act(() => useStore.getState().select(findParent(roots(), findParent(roots(), cables[0])!.id)!.id));
    expect(pasteNow()).toBe(false);
    expect(useStore.getState().dropNote?.key).toBe('drop.kind');
    expect(useStore.getState().past.length).toBe(steps);
  });

  it('couper puis coller déplace les éléments (mêmes identifiants, symbole du plan gardé), en une étape', () => {
    const { p, cables, sockets } = sample();
    p.plan.pages[0].symbols.push({ nodeId: sockets[0], pos: { x: 100, y: 100 }, rotation: 0 });
    load(p);
    act(() => useStore.getState().select(sockets[0]));
    act(() => cutNow());
    expect(useStore.getState().clipboard).toEqual({ mode: 'cut', ids: [sockets[0]] });
    act(() => useStore.getState().select(cables[1]));
    const steps = useStore.getState().past.length;
    act(() => void pasteNow());
    expect(childIds(cables[1])).toEqual([sockets[1], sockets[0]]);
    expect(childIds(cables[0])).toEqual([]);
    expect(useStore.getState().project.plan.pages[0].symbols.some((s) => s.nodeId === sockets[0])).toBe(true);
    expect(useStore.getState().past.length).toBe(steps + 1);
    expect(useStore.getState().clipboard).toBeNull();
  });

  it('clic droit : Couper, Copier, puis Coller une fois quelque chose copié', () => {
    const { p, sockets } = sample();
    load(p);
    mount();
    const menu = () => [...document.querySelectorAll('.add-menu button')].map((b) => b.textContent);
    act(() => node(sockets[0]).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    expect(menu()).toEqual(expect.arrayContaining(['Couper', 'Copier']));
    expect(menu()).not.toContain('Coller');
    const copy = [...document.querySelectorAll<HTMLButtonElement>('.add-menu button')].find((b) => b.textContent === 'Copier')!;
    act(() => copy.click());
    act(() => node(sockets[1]).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    expect(menu()).toContain('Coller');
  });
});
