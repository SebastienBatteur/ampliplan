/**
 * Sélection multiple : propriétés communes (valeur identique affichée, sinon champ vide avec les valeurs en info-bulle,
 * modification appliquée à tous en une étape) ; élément de ligne ajouté sous un disjoncteur.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../src/store';
import { createNode, emptyProject, findNode } from '../src/model/tree';
import type { Project } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { useNodeGroup } from '../src/ui/nodeGroup';
import { PropsPanel } from '../src/ui/PropsPanel';
import { commonDefs } from '../src/ui/GroupFields';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => useNodeGroup.getState().clear());
});

function sample(): { p: Project; ids: string[] } {
  const p = emptyProject();
  const group = realBoards(p)[0].children.find((c) => c.kind === 'protection')!.children[0];
  const ids = [16, 20, 20].map((a) => {
    const prot = createNode('protection', { device: 'mcb', poles: '2P', curve: 'C', ratedCurrent: a });
    group.children.push(prot);
    return prot.id;
  });
  return { p, ids };
}

const field = (host: HTMLElement, label: string) => [...host.querySelectorAll('label.field')].find((l) => l.querySelector('span')?.textContent?.startsWith(label)) as HTMLLabelElement;

describe('propriétés communes d’une sélection multiple', () => {
  it('valeur identique affichée, valeurs différentes en info-bulle ; une modification pour tous, une étape', () => {
    useStore.getState().setLang('fr');
    const { p, ids } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setView('unifilar'));
    act(() => useNodeGroup.getState().set(ids));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<PropsPanel />));
    expect(host.textContent).toContain('Propriétés communes');
    // Courbe C partout
    expect((field(host, 'Courbe').querySelector('select') as HTMLSelectElement).value).toBe('C');
    // Calibres différents : champ vide, valeurs dans l'info-bulle
    const rated = field(host, 'Calibre');
    expect((rated.querySelector('input') as HTMLInputElement).value).toBe('');
    expect(rated.title).toContain('16 A (1)');
    expect(rated.title).toContain('20 A (2)');
    // Pas de champ propre au différentiel sur des disjoncteurs
    expect(host.textContent).not.toContain('Sensibilité différentielle');
    const steps = useStore.getState().past.length;
    const select = field(host, 'Courbe').querySelector('select') as HTMLSelectElement;
    act(() => {
      select.value = 'B';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(ids.map((id) => findNode(useStore.getState().project.roots, id)!.props.curve)).toEqual(['B', 'B', 'B']);
    expect(useStore.getState().past.length).toBe(steps + 1);
  });

  it('éléments de natures différentes : seules les propriétés de chacun', () => {
    const prot = createNode('protection', { device: 'mcb' });
    const rcd = createNode('protection', { device: 'rcd', residualCurrent: 30 });
    const keys = commonDefs([prot, rcd]).map((d) => d.key);
    expect(keys).toContain('ratedCurrent');
    expect(keys).not.toContain('curve');
    expect(keys).not.toContain('residualCurrent');
    expect(keys).not.toContain('fixedLetter');
    // Protection et prise : seulement ce qu'elles ont toutes deux (local humide, référence)
    expect(commonDefs([prot, createNode('socket')]).map((d) => d.key)).toEqual(['wetRoom', 'reference']);
  });
});

describe('ajout sous un disjoncteur', () => {
  it('une prise va sur le câble du circuit, créé s’il manque', () => {
    useStore.getState().loadProject(emptyProject(), 'test.json');
    const board = realBoards(useStore.getState().project)[0];
    act(() => useStore.getState().addChild(board.id, 'protection'));
    const protId = useStore.getState().selectedId!;
    act(() => useStore.getState().addChild(protId, 'socket'));
    const prot = () => findNode(useStore.getState().project.roots, protId)!;
    expect(prot().children.map((c) => c.kind)).toEqual(['cable']);
    expect(prot().children[0].children.map((c) => c.kind)).toEqual(['socket']);
    expect(prot().children[0].props).toMatchObject({ material: 'Cu', current: 'ac', conductors: 3 });
    act(() => useStore.getState().addChild(protId, 'light'));
    expect(prot().children).toHaveLength(1);
    expect(prot().children[0].children.map((c) => c.kind)).toEqual(['socket', 'light']);
    expect(useStore.getState().selectedId).toBe(prot().children[0].children[1].id);
  });
});
