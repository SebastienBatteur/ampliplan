/** Fenêtre « Réorganiser les circuits » : aperçu avant / après, puis application en une étape d'annulation. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ReorganizeDialog } from '../src/ui/ReorganizeDialog';
import { useStore } from '../src/store';
import { createNode, emptyProject, walk } from '../src/model/tree';
import type { ElNode, PlanPage, Project } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { rectPolygon } from '../src/plan/roomZone';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

/** Deux circuits de prises mélangés entre le salon et la cuisine, et un disjoncteur vide. */
function sample(): Project {
  const p = emptyProject();
  p.meta.installationKind = 'new';
  const rooms = [
    { id: 'r1', name: 'Salon', polygon: rectPolygon({ x0: 0, y0: 0, x1: 6000, y1: 4000 }) },
    { id: 'r2', name: 'Cuisine', polygon: rectPolygon({ x0: 6000, y0: 0, x1: 12000, y1: 4000 }) },
  ];
  const page: PlanPage = { ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [], rooms };
  const q: Project = { ...p, plan: { ...p.plan, pages: [page] } };
  const board = realBoards(q)[0];
  page.symbols.push({ nodeId: board.id, pos: { x: 100, y: 100 }, rotation: 0 });
  const group = [...walk(q.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === '30 mA')!;
  const socket = (x: number) => {
    const s = createNode('socket', { count: 1 });
    page.symbols.push({ nodeId: s.id, pos: { x, y: 500 }, rotation: 0 });
    return s;
  };
  const circuit = (name: string, pts: ElNode[]) => {
    const cable = createNode('cable', { section: 2.5 });
    cable.children = pts;
    const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, circuitName: name });
    prot.children = [cable];
    group.children.push(prot);
  };
  circuit('Prises A', [socket(1000), socket(7000), socket(3000)]);
  circuit('Prises B', [socket(9000), socket(5000), socket(11000)]);
  circuit('Prises Salon', []);
  return q;
}

describe('fenêtre « Réorganiser les circuits »', () => {
  it('montre l’avant / après, applique en une étape et s’annule', () => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(sample(), 'test.json');
    const before = useStore.getState().project;
    let closed = false;
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<ReorganizeDialog onClose={() => (closed = true)} />));
    const text = host.textContent ?? '';
    expect(text).toContain('Prises Salon');
    expect(text).toContain('Disjoncteurs retirés');
    const apply = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Appliquer')!;
    expect(apply.disabled).toBe(false);
    act(() => apply.click());
    expect(closed).toBe(true);
    const after = useStore.getState().project;
    expect(after).not.toBe(before);
    const names = [...walk(after.roots)].map((x) => x.node.props.circuitName).filter(Boolean);
    expect(names).not.toContain('Prises A');
    act(() => useStore.getState().undo());
    expect(useStore.getState().project.roots).toEqual(before.roots);
  });

  it('tableau pas posé sur le plan : rien n’est calculé, on propose de le poser', () => {
    useStore.getState().setLang('fr');
    const p = sample();
    const board = realBoards(p)[0];
    p.plan.pages[0].symbols = p.plan.pages[0].symbols.filter((x) => x.nodeId !== board.id);
    useStore.getState().loadProject(p, 'test.json');
    let closed = false;
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<ReorganizeDialog onClose={() => (closed = true)} />));
    expect(host.textContent).toContain('Posez d’abord le tableau à sa place sur le plan');
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Appliquer')).toBe(false);
    const place = [...host.querySelectorAll('button')].find((b) => b.textContent === useStore.getState().t('action.placeOnPlan'))!;
    act(() => place.click());
    expect(closed).toBe(true);
    expect(useStore.getState().view).toBe('plan');
    expect(useStore.getState().placingId).toBe(board.id);
  });

  it('tableau rangé dans la colonne « à placer » (hors des murs) : pas encore posé', () => {
    useStore.getState().setLang('fr');
    const p = sample();
    const board = realBoards(p)[0];
    const page = p.plan.pages[0];
    page.walls = [
      { a: { x: 0, y: 0 }, b: { x: 12000, y: 0 }, thickness: 200 },
      { a: { x: 12000, y: 0 }, b: { x: 12000, y: 4000 }, thickness: 200 },
    ];
    page.symbols = page.symbols.map((x) => (x.nodeId === board.id ? { ...x, pos: { x: -900, y: 0 } } : x));
    useStore.getState().loadProject(p, 'test.json');
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<ReorganizeDialog onClose={() => undefined} />));
    expect(host.textContent).toContain('Posez d’abord le tableau à sa place sur le plan');
    // Dans le bâtiment : la proposition est calculée
    act(() => root!.unmount());
    root = null;
    useStore.getState().loadProject({ ...p, plan: { ...p.plan, pages: [{ ...page, symbols: page.symbols.map((x) => (x.nodeId === board.id ? { ...x, pos: { x: 100, y: 100 } } : x)) }] } }, 'test.json');
    const host2 = document.createElement('div');
    document.body.append(host2);
    root = createRoot(host2);
    act(() => root!.render(<ReorganizeDialog onClose={() => undefined} />));
    expect(host2.textContent).toContain('Appliquer');
  });
});
