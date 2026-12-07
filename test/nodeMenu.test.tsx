/**
 * Actions sur un élément au clic droit (arborescence, unifilaire, plan) : monter, descendre, dupliquer, raccorder
 * sous…, supprimer, voir dans l'autre vue ; elles ne sont plus en boutons dans le panneau des propriétés.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createNode, emptyProject, findParent } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { nodeActions } from '../src/ui/nodeActions';
import { PropsPanel } from '../src/ui/PropsPanel';
import { TreePanel } from '../src/ui/TreePanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => {
    useStore.getState().startLinking(null);
    useStore.getState().select(null);
    useStore.getState().setView('unifilar');
  });
});

/** Circuit avec un câble portant deux prises (la première posée sur le plan) et une lampe non raccordée. */
function setup(): { p: Project; a: ElNode; b: ElNode; lamp: ElNode } {
  const p = emptyProject();
  const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
  const circuit = createNode('protection', { device: 'mcb' });
  const cable = createNode('cable');
  const a = createNode('socket');
  const b = createNode('socket');
  cable.children.push(a, b);
  circuit.children.push(cable);
  rcd.children[0].children.push(circuit);
  const lamp = createNode('light');
  p.loose = [lamp];
  p.plan.pages[0].symbols = [{ nodeId: a.id, pos: { x: 0, y: 0 }, rotation: 0 }];
  return { p, a, b, lamp };
}

const labels = (l: { label: string }[]) => l.map((x) => x.label);

describe('nodeActions', () => {
  it('propose selon la place de l’élément et la vue', () => {
    const { p, a, b, lamp } = setup();
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const t = useStore.getState().t;
    // Première prise, posée : voir sur le plan, descendre (pas monter)
    expect(labels(nodeActions(a, 'unifilar'))).toEqual([t('action.showOnPlan'), t('action.attachUnder'), t('action.circuit'), '↓ ' + t('action.moveDown'), t('action.duplicate'), t('action.delete')]);
    // Seconde, pas posée : placer sur le plan, monter
    expect(labels(nodeActions(b, 'unifilar'))).toEqual([t('action.placeOnPlan'), t('action.attachUnder'), t('action.circuit'), '↑ ' + t('action.moveUp'), t('action.duplicate'), t('action.delete')]);
    // Sur le plan : voir dans l'unifilaire ; « Supprimer » laissé au menu du plan
    expect(labels(nodeActions(a, 'plan', { delete: false }))).toEqual([t('action.showOnUnifilar'), t('action.attachUnder'), t('action.circuit'), '↓ ' + t('action.moveDown'), t('action.duplicate')]);
    // Non raccordée : ni monter, ni différentiel, ni descendre, ni dupliquer
    expect(labels(nodeActions(lamp, 'unifilar'))).toEqual([t('action.placeOnPlan'), t('action.attachUnder'), t('action.circuit'), t('action.delete')]);
    expect(nodeActions(p.roots[0], 'unifilar')).toEqual([]);
  });

  it('exécute : descendre, dupliquer, supprimer', () => {
    const { p, a } = setup();
    const st = useStore.getState;
    act(() => st().loadProject(p, 'x.json'));
    const run = (label: string) => act(() => nodeActions(a, 'unifilar').find((x) => x.label.endsWith(label))!.run());
    const t = st().t;
    run(t('action.moveDown'));
    expect(findParent(st().project.roots, a.id)!.children.map((c) => c.id).indexOf(a.id)).toBe(1);
    run(t('action.duplicate'));
    expect(findParent(st().project.roots, a.id)!.children).toHaveLength(3);
    run(t('action.delete'));
    expect(findParent(st().project.roots, a.id)).toBeNull();
  });
});

describe('menu du clic droit dans l’arborescence', () => {
  it('ouvre les actions puis « Ajouter dans » ; « Raccorder sous… » lance le choix', () => {
    const { p, lamp } = setup();
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<TreePanel />));
    const t = useStore.getState().t;
    const row = el.querySelector<HTMLElement>(`[data-id="${lamp.id}"]`)!;
    act(() => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })));
    expect(useStore.getState().selectedId).toBe(lamp.id);
    const menuItems = [...el.querySelectorAll<HTMLButtonElement>('.add-menu [role="menuitem"]')];
    const items = menuItems.map((b) => b.textContent?.trim());
    expect(items.slice(0, 4)).toEqual([t('action.placeOnPlan'), t('action.attachUnder'), t('action.circuit'), t('action.delete')]);
    expect(menuItems[2].querySelector('.lucide-chevron-right')).toBeTruthy(); // sous-menu
    expect(el.querySelector('.add-menu-title')?.textContent).toBe(t('action.addChild'));
    const attach = [...el.querySelectorAll<HTMLButtonElement>('.add-menu [role="menuitem"]')].find((b) => b.textContent === t('action.attachUnder'))!;
    act(() => attach.click());
    expect(useStore.getState().linkingId).toBe(lamp.id);
    expect(el.querySelector('.add-menu')).toBeNull();
  });

  it('touche Menu du clavier sur une ligne', () => {
    const { p, a } = setup();
    act(() => useStore.getState().loadProject(p, 'x.json'));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<TreePanel />));
    const row = el.querySelector<HTMLElement>(`[data-id="${a.id}"]`)!;
    act(() => row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true })));
    expect(el.querySelector('.add-menu [role="menuitem"]')?.textContent).toBe(useStore.getState().t('action.showOnPlan'));
  });
});

describe('panneau des propriétés', () => {
  it('n’a plus les boutons déplacés dans le menu, et l’indique', () => {
    const { p, a } = setup();
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(a.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<PropsPanel />));
    const t = useStore.getState().t;
    const buttons = [...el.querySelectorAll('button')].map((b) => b.textContent);
    for (const k of ['action.duplicate', 'action.delete', 'action.attachUnder', 'action.showOnPlan', 'action.showOnUnifilar']) expect(buttons).not.toContain(t(k));
    expect(buttons).not.toContain('↑');
    expect(el.textContent).toContain(t('props.menuHint'));
  });
});
