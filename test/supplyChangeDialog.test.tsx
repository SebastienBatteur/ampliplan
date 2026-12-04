/** Fenêtre du changement de réseau : ouverte par le choix du réseau, appliquée en une étape, « seulement le réseau ». */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../src/store';
import { createNode, emptyProject, walk } from '../src/model/tree';
import { realBoards } from '../src/plan/roomWiring';
import { mainSwitch } from '../src/plan/supplyChange';
import { useSupplyChange } from '../src/ui/SupplyChangeDialog';
import type { Project } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

function sample(): Project {
  const p = emptyProject();
  const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
  for (let i = 0; i < 4; i++) {
    const prot = createNode('protection', { device: 'mcb', poles: '2P', circuitName: 'C' + i });
    const cable = createNode('cable');
    cable.children.push(createNode('socket'));
    prot.children.push(cable);
    rcd.children[0].children.push(prot);
  }
  return p;
}

let request: (s: string) => void = () => undefined;
function Host() {
  const c = useSupplyChange();
  request = c.request;
  return <>{c.dialog}</>;
}

function mount() {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<Host />));
  return host;
}
const button = (host: HTMLElement, text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;

describe('fenêtre « Changer le réseau d’alimentation »', () => {
  it('passage en 3N × 400 V : propose, applique en une étape et s’annule', () => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(sample(), 'test.json');
    const before = useStore.getState().project;
    const host = mount();
    act(() => request('3N x 400V ~ 50Hz'));
    expect(host.textContent).toContain('Interrupteur général : 2P → 4P');
    expect(host.textContent).toContain('Répartir les différentiels 30 mA et les circuits sur les trois phases');
    act(() => button(host, 'Appliquer').click());
    expect(host.querySelector('.supply-dialog')).toBeNull();
    const after = useStore.getState().project;
    expect(after.meta.supply).toBe('3N x 400V ~ 50Hz');
    expect(mainSwitch(after)!.props.poles).toBe('4P');
    expect([...walk(after.roots)].some((x) => x.node.props.phase === 'L1')).toBe(true);
    act(() => useStore.getState().undo());
    expect(useStore.getState().project.meta.supply).toBe(before.meta.supply);
    expect(useStore.getState().project.roots).toEqual(before.roots);
  });

  it('« Changer seulement le réseau » ne touche à rien d’autre', () => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(sample(), 'test.json');
    const before = useStore.getState().project;
    const host = mount();
    act(() => request('3N x 400V ~ 50Hz'));
    act(() => button(host, 'Changer seulement le réseau').click());
    expect(useStore.getState().project.meta.supply).toBe('3N x 400V ~ 50Hz');
    expect(useStore.getState().project.roots).toEqual(before.roots);
  });
});
