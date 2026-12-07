/**
 * Panneau Contrôle (ADR-0010, décision 3) : sur une partie relevée, le bouton de correction propose la correction
 * sans modifier le relevé ; « Travaux réalisés » l'applique. En conception, la correction reste directe.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { CheckPanel } from '../src/ui/CheckPanel';
import { useStore } from '../src/store';
import { createNode, emptyProject, findNode } from '../src/model/tree';
import type { Project } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

/** Prise sans terre sous le 30 mA du modèle. */
function project(kind: 'existing' | 'new'): { p: Project; socketId: string } {
  const p = emptyProject();
  p.meta.installationKind = kind;
  if (kind === 'existing') p.meta.installationDate = '1998-01-01';
  const board = p.roots[0].children[0].children[0].children[0];
  const socket = createNode('socket', { earth: false, childSafety: true });
  const cable = { ...createNode('cable', { section: 2.5 }), children: [socket] };
  const prot = { ...createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises' }), children: [cable] };
  board.children.find((c) => c.kind === 'protection')!.children[0].children.push(prot);
  return { p, socketId: socket.id };
}

function mount(p: Project) {
  act(() => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(p, 'releve.ampliplan');
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<CheckPanel />));
  return host;
}

const buttons = (el: HTMLElement, text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.includes(text));
const earth = (id: string) => findNode(useStore.getState().project.roots, id)?.props.earth;

describe('Contrôle : corrections d’un relevé', () => {
  it('relevé : « Proposer » ne modifie pas le relevé ; « Travaux réalisés » applique (une étape d’annulation chacun)', () => {
    const { p, socketId } = project('existing');
    const el = mount(p);
    const [propose] = buttons(el, 'Proposer : Prise avec terre');
    expect(propose).toBeDefined();
    const past = useStore.getState().past.length;
    act(() => propose.click());
    expect(earth(socketId)).toBe(false);
    expect(useStore.getState().past.length).toBe(past + 1);
    expect(el.querySelector('.correction-proposed')?.textContent).toContain('Correction proposée : Prise avec terre');
    expect(el.querySelector('.corrections-list h3')?.textContent).toContain('Corrections proposées (1)');
    expect(buttons(el, 'Proposer : Prise avec terre')).toHaveLength(0);
    // Le constat reste tant que les travaux ne sont pas confirmés
    expect(el.textContent).toContain('R-SOCKET-EARTH');
    act(() => buttons(el, 'Travaux réalisés')[0].click());
    expect(earth(socketId)).toBe(true);
    expect(el.querySelector('.correction-proposed')).toBeNull();
    expect(el.textContent).not.toContain('R-SOCKET-EARTH');
  });

  it('relevé : « Retirer la proposition » ne modifie rien', () => {
    const { p, socketId } = project('existing');
    const el = mount(p);
    act(() => buttons(el, 'Proposer : Prise avec terre')[0].click());
    act(() => buttons(el, 'Retirer la proposition')[0].click());
    expect(earth(socketId)).toBe(false);
    expect(el.querySelector('.correction-proposed')).toBeNull();
    expect(buttons(el, 'Proposer : Prise avec terre')).toHaveLength(1);
  });

  it('relevé : proposition périmée affichée « À revoir » avec la raison, sans « Travaux réalisés » (revue du 29/11)', () => {
    const { p, socketId } = project('existing');
    const el = mount(p);
    act(() => buttons(el, 'Proposer : Prise avec terre')[0].click());
    // La terre est renseignée à la main entre-temps : la valeur visée a changé depuis la proposition
    act(() =>
      useStore.getState().applyProject((q) => {
        const r = structuredClone(q);
        findNode(r.roots, socketId)!.props.earth = true;
        return r;
      }),
    );
    expect(el.querySelector('.correction-proposed.stale')?.textContent).toContain('À revoir : une valeur visée a été modifiée');
    expect(buttons(el, 'Travaux réalisés')).toHaveLength(0);
    expect(buttons(el, 'Retirer la proposition')).toHaveLength(1);
  });

  it('conception : la correction reste directe', () => {
    const { p, socketId } = project('new');
    const el = mount(p);
    expect(buttons(el, 'Proposer')).toHaveLength(0);
    act(() => buttons(el, 'Prise avec terre')[0].click());
    expect(earth(socketId)).toBe(true);
  });
});
