/**
 * « Raccorder sous… » : un élément existant (et ce qui est en dessous) passe sous un autre, par exemple pour monter
 * un va-et-vient à partir de symboles déjà posés sur le plan.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { attachUnder } from '../src/model/attach';
import { createNode, emptyProject, findNode, findParent } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => {
    useStore.getState().startLinking(null);
    useStore.getState().select(null);
  });
});

/** Projet avec un circuit (protection sans câble) et deux va-et-vient et une lampe non raccordés, posés sur le plan. */
function setup(): { p: Project; circuit: ElNode; s1: ElNode; s2: ElNode; lamp: ElNode } {
  const p = emptyProject();
  const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
  const circuit = createNode('protection', { device: 'mcb' });
  rcd.children[0].children.push(circuit);
  const s1 = createNode('switch', { switchType: 'twoWay' });
  const s2 = createNode('switch', { switchType: 'twoWay' });
  const lamp = createNode('light');
  p.loose = [s1, s2, lamp];
  p.plan.pages[0].symbols = [s1, s2, lamp].map((n, i) => ({ nodeId: n.id, pos: { x: i * 1000, y: 0 }, rotation: 0 }));
  return { p, circuit, s1, s2, lamp };
}

const cable = () => createNode('cable');
const parentOf = (p: Project, id: string) => findParent(p.roots, id) ?? findParent(p.loose, id);

describe('attachUnder', () => {
  it('monte un va-et-vient : 2e interrupteur sous le 1er, lampe sous le 2e, le 1er sur le câble du circuit', () => {
    const base = setup();
    let p = base.p;
    let r = attachUnder(p, base.s2.id, base.s1.id, cable);
    expect(r.error).toBeUndefined();
    p = r.project!;
    r = attachUnder(p, base.lamp.id, base.s2.id, cable);
    p = r.project!;
    expect(p.loose.map((n) => n.id)).toEqual([base.s1.id]);
    expect(parentOf(p, base.lamp.id)?.id).toBe(base.s2.id);
    // Sous une protection : sur un câble créé pour le circuit, avec toute la chaîne
    r = attachUnder(p, base.s1.id, base.circuit.id, cable);
    p = r.project!;
    expect(p.loose).toEqual([]);
    const c = parentOf(p, base.s1.id)!;
    expect(c.kind).toBe('cable');
    expect(parentOf(p, c.id)?.id).toBe(base.circuit.id);
    expect(findNode(p.roots, base.lamp.id)).toBeTruthy();
    // Symboles du plan inchangés (même identifiant)
    expect(p.plan.pages[0].symbols.map((s) => s.nodeId)).toEqual([base.s1.id, base.s2.id, base.lamp.id]);
  });

  it('réutilise le câble existant du circuit', () => {
    const { p, circuit, lamp } = setup();
    const c = createNode('cable');
    circuit.children.push(c);
    const r = attachUnder(p, lamp.id, circuit.id, () => {
      throw new Error('pas de nouveau câble');
    });
    expect(parentOf(r.project!, lamp.id)?.id).toBe(c.id);
  });

  it('refuse une cible impossible', () => {
    const { p, s1, s2, lamp } = setup();
    const socket = createNode('socket');
    p.loose.push(socket);
    expect(attachUnder(p, s1.id, s1.id, cable).error).toBe('self');
    expect(attachUnder(p, lamp.id, socket.id, cable).error).toBe('notAllowed');
    const q = attachUnder(p, s2.id, s1.id, cable).project!;
    expect(attachUnder(q, s2.id, s1.id, cable).error).toBe('already');
    expect(attachUnder(q, s1.id, s2.id, cable).error).toBe('descendant');
    expect(attachUnder(q, 'absent', s2.id, cable).error).toBe('missing');
  });
});

describe('« Raccorder sous… » dans le store et le panneau', () => {
  it('raccorde au clic suivant, garde le mode sur une cible refusée, annule avec Ctrl+Z', () => {
    const { p, s2, lamp } = setup();
    const socket = createNode('socket');
    p.loose.push(socket);
    const st = useStore.getState;
    act(() => st().loadProject(p, 'x.json'));
    act(() => st().select(lamp.id));
    act(() => st().startLinking(lamp.id));
    // Une prise ne porte pas de point lumineux : refusé, le mode reste actif
    act(() => st().select(socket.id));
    expect(st().linkingId).toBe(lamp.id);
    expect(st().linkNote).toMatchObject({ key: 'link.error.notAllowed', error: true });
    expect(st().selectedId).toBe(lamp.id);
    act(() => st().select(s2.id));
    expect(st().linkingId).toBeNull();
    expect(st().selectedId).toBe(lamp.id);
    expect(st().linkNote?.key).toBe('link.done');
    expect(parentOf(st().project, lamp.id)?.id).toBe(s2.id);
    act(() => st().undo());
    expect(parentOf(st().project, lamp.id)).toBeNull();
    // Clic dans le vide : abandon, rien ne bouge
    act(() => st().startLinking(s2.id));
    act(() => st().select(null));
    expect(st().linkingId).toBeNull();
    expect(parentOf(st().project, s2.id)).toBeNull();
  });

  it('bouton du panneau : consigne, puis Échap pour annuler', () => {
    const { p, lamp } = setup();
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(lamp.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<PropsPanel />));
    const t = useStore.getState().t;
    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent === t('action.attachUnder'))!;
    act(() => btn.click());
    expect(useStore.getState().linkingId).toBe(lamp.id);
    expect(el.textContent).toContain(t('link.hint'));
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(useStore.getState().linkingId).toBeNull();
    expect(el.textContent).not.toContain(t('link.hint'));
  });
});
