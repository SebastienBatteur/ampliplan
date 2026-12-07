/**
 * Plan : renommer et supprimer une page (menu de l'onglet), panneau d'un symbole sélectionné comme celui d'un meuble
 * (pivoter, orienter vers le mur, retirer du plan) au lieu de boutons dans la barre d'outils.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PlanView } from '../src/ui/PlanView';
import { AppDialogHost } from '../src/ui/appDialog';
import { useStore } from '../src/store';
import { createNode, emptyPage, emptyProject } from '../src/model/tree';
import type { Project } from '../src/model/types';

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
  act(() => useStore.getState().select(null));
});

/** Deux pages : une prise sur le rez-de-chaussée, une sur l'étage. */
function sample(): { p: Project; a: string; b: string } {
  const p = emptyProject();
  const a = createNode('socket', { count: 1 });
  const b = createNode('socket', { count: 1 });
  const rdc = { ...emptyPage('Rez-de-chaussée'), walls: [{ a: { x: 0, y: 0 }, b: { x: 8000, y: 0 }, thickness: 200 }], symbols: [{ nodeId: a.id, pos: { x: 2000, y: 2000 }, rotation: 0 }] };
  const etage = { ...emptyPage('Étage'), symbols: [{ nodeId: b.id, pos: { x: 1000, y: 1000 }, rotation: 0 }] };
  return { p: { ...p, loose: [a, b], plan: { ...p.plan, pages: [rdc, etage] } }, a: a.id, b: b.id };
}

function mount() {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <>
        <PlanView />
        <AppDialogHost />
      </>,
    ),
  );
  return host;
}

describe('pages du plan', () => {
  it('renommer ; supprimer : les éléments de la page ne sont plus posés, une étape, jamais la dernière page', () => {
    const { p, b } = sample();
    useStore.getState().loadProject(p, 'test.json');
    const st = () => useStore.getState();
    act(() => st().renamePage(1, '1er étage'));
    expect(st().project.plan.pages[1].name).toBe('1er étage');
    act(() => st().setPage(1));
    const steps = st().past.length;
    act(() => st().deletePage(1));
    expect(st().project.plan.pages.map((pg) => pg.name)).toEqual(['Rez-de-chaussée']);
    expect(st().pageIndex).toBe(0);
    expect(st().project.plan.pages.some((pg) => pg.symbols.some((s) => s.nodeId === b))).toBe(false);
    expect(st().project.loose.some((n) => n.id === b)).toBe(true);
    expect(st().past.length).toBe(steps + 1);
    act(() => st().deletePage(0));
    expect(st().project.plan.pages).toHaveLength(1);
    act(() => st().undo());
    expect(st().project.plan.pages).toHaveLength(2);
  });

  it('clic droit sur un onglet : menu « Renommer la page » et « Supprimer la page »', () => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(sample().p, 'test.json');
    const el = mount();
    const tab = [...el.querySelectorAll('.canvas-tools button')].find((x) => x.textContent === 'Étage')!;
    act(() => {
      tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 40 }));
    });
    expect(useStore.getState().pageIndex).toBe(1);
    const items = [...document.querySelectorAll('.add-menu [role="menuitem"]')].map((x) => x.textContent);
    expect(items).toEqual(['Renommer la page', 'Supprimer la page']);
  });
});

describe('symbole sélectionné sur le plan', () => {
  it('panneau comme un meuble : pivoter, orienter vers le mur, retirer ; plus de boutons dans la barre', () => {
    useStore.getState().setLang('fr');
    const { p, a } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setPage(0));
    act(() => useStore.getState().select(a));
    const el = mount();
    const panel = el.querySelector('.plan-symbol-panel')!;
    expect(panel).not.toBeNull();
    expect(el.querySelector('.plan-toolbar')?.textContent).not.toContain('Retirer du plan');
    expect(panel.textContent).toContain('Orienter vers le mur');
    const rotate = [...panel.querySelectorAll('button')].find((x) => x.querySelector('.lucide-rotate-cw'))!;
    act(() => rotate.click());
    expect(useStore.getState().project.plan.pages[0].symbols[0].rotation).toBe(90);
    const unplace = [...panel.querySelectorAll('button')].find((x) => x.textContent === 'Retirer du plan')!;
    act(() => unplace.click());
    expect(useStore.getState().project.plan.pages[0].symbols).toHaveLength(0);
    expect(el.querySelector('.plan-symbol-panel')).toBeNull();
  });

  it('clic droit sur un symbole : « Retirer du plan » à côté de « Supprimer »', () => {
    useStore.getState().setLang('fr');
    const { p, a } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setPage(0));
    const el = mount();
    const sym = el.querySelector(`[data-node="${a}"]`)!;
    act(() => {
      sym.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    });
    const items = [...document.querySelectorAll('.add-menu [role="menuitem"]')];
    const labels = items.map((x) => x.textContent);
    expect(labels).toContain('Retirer du plan');
    expect(labels.indexOf('Retirer du plan')).toBeLessThan(labels.indexOf('Supprimer (Suppr)'));
    act(() => (items.find((x) => x.textContent === 'Retirer du plan') as HTMLElement).click());
    expect(useStore.getState().project.plan.pages[0].symbols).toHaveLength(0);
    expect(useStore.getState().project.loose.some((n) => n.id === a)).toBe(true);
  });

  it('Suppr ou Retour arrière : choix entre retirer du plan et supprimer', async () => {
    useStore.getState().setLang('fr');
    const { p, a } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setPage(0));
    act(() => useStore.getState().select(a));
    mount();
    const press = (key: string) =>
      act(() => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      });
    const dialogButtons = () => [...document.querySelectorAll('.app-dialog button')] as HTMLButtonElement[];
    // Retour arrière, puis « Retirer du plan » : l'élément reste dans l'installation
    press('Backspace');
    expect(document.querySelector('.app-dialog-text')?.textContent).toContain('retirer du plan');
    expect(dialogButtons().map((b) => b.textContent)).toEqual(['Annuler', 'Retirer du plan', 'Supprimer']);
    await act(async () => dialogButtons()[1].click());
    expect(useStore.getState().project.plan.pages[0].symbols).toHaveLength(0);
    expect(useStore.getState().project.loose.some((n) => n.id === a)).toBe(true);
    act(() => useStore.getState().undo());
    act(() => useStore.getState().select(a));
    // Suppr, puis « Supprimer » : l'élément quitte l'installation
    press('Delete');
    // Suppr et Échap dans la fenêtre : pas de seconde question, pas de suppression ; Échap ferme la fenêtre
    const btn = dialogButtons()[1];
    act(() => {
      btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    });
    expect(document.querySelectorAll('.app-dialog')).toHaveLength(1);
    expect(useStore.getState().project.loose.some((n) => n.id === a)).toBe(true);
    press('Delete');
    await act(async () => dialogButtons()[2].click());
    expect(useStore.getState().project.loose.some((n) => n.id === a)).toBe(false);
  });

  it('projet changé pendant la question (annulation) : le choix n’est pas appliqué', async () => {
    useStore.getState().setLang('fr');
    const { p, a } = sample();
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setPage(0));
    act(() => useStore.getState().renamePage(0, 'RDC'));
    act(() => useStore.getState().select(a));
    mount();
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    });
    act(() => useStore.getState().undo());
    const del = [...document.querySelectorAll('.app-dialog button')].find((x) => x.textContent === 'Supprimer') as HTMLButtonElement;
    await act(async () => del.click());
    expect(useStore.getState().project.loose.some((n) => n.id === a)).toBe(true);
  });
});
