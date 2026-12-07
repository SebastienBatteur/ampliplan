/** Plan : sélection multiple à la souris (Ctrl + clic, cadre), déplacement et suppression du groupe en une étape. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PlanView } from '../src/ui/PlanView';
import { AppDialogHost } from '../src/ui/appDialog';
import { useStore } from '../src/store';
import { createNode, emptyProject, findNode } from '../src/model/tree';
import type { PlanPage, Project, Pt } from '../src/model/types';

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

function sample(): { p: Project; a: string; b: string } {
  const p = emptyProject();
  const a = createNode('socket', { count: 1 });
  const b = createNode('socket', { count: 1 });
  const page: PlanPage = {
    ...p.plan.pages[0],
    walls: [{ a: { x: 0, y: 0 }, b: { x: 8000, y: 0 }, thickness: 200 }],
    symbols: [
      { nodeId: a.id, pos: { x: 2000, y: 2000 }, rotation: 0 },
      { nodeId: b.id, pos: { x: 3000, y: 2000 }, rotation: 0 },
    ],
  };
  return { p: { ...p, loose: [a, b], plan: { ...p.plan, pages: [page] } }, a: a.id, b: b.id };
}

function mount() {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<PlanView />));
  const svg = host.querySelector('svg.canvas') as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  return svg;
}

/** Point du plan → coordonnées écran (inverse de screenToSvg, cadre de 1000 × 1000 px). */
function client(svg: SVGSVGElement, q: Pt) {
  const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const s = Math.max(w / 1000, h / 1000);
  return { clientX: (q.x - x + (1000 * s - w) / 2) / s, clientY: (q.y - y + (1000 * s - h) / 2) / s };
}

function fire(el: Element, type: string, svg: SVGSVGElement, q: Pt, mods: { ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean } = {}) {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...client(svg, q), ...mods }));
  });
}
const click = (el: Element, svg: SVGSVGElement, q: Pt, mods: { ctrlKey?: boolean; shiftKey?: boolean } = {}) => {
  fire(el, 'pointerdown', svg, q, mods);
  fire(svg, 'pointerup', svg, q, mods);
};
const sym = (id: string) => host!.querySelector(`[data-node="${id}"]`)!;
const panel = () => host!.querySelector('.plan-group-panel');
const pos = (id: string) => useStore.getState().project.plan.pages[0].symbols.find((s) => s.nodeId === id)?.pos;

describe('plan : sélection multiple', () => {
  it('Ctrl + clic ajoute et retire ; Maj + clic aussi ; Échap désélectionne', () => {
    const { p, a, b } = sample();
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 't.voltaplan');
      useStore.getState().setView('plan');
    });
    const svg = mount();
    click(sym(a), svg, { x: 2000, y: 2000 }, { ctrlKey: true });
    expect(useStore.getState().selectedId).toBe(a);
    click(sym(b), svg, { x: 3000, y: 2000 }, { shiftKey: true });
    expect(panel()?.textContent).toContain('2 éléments sélectionnés');
    expect(useStore.getState().selectedId).toBeNull();
    // Retirer A : B reste sélectionné seul
    click(sym(a), svg, { x: 2000, y: 2000 }, { ctrlKey: true });
    expect(panel()).toBeNull();
    expect(useStore.getState().selectedId).toBe(b);
    click(sym(a), svg, { x: 2000, y: 2000 }, { ctrlKey: true });
    expect(panel()).not.toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(panel()).toBeNull();
  });

  it('cadre depuis une zone vide, puis glisser déplace tout le groupe en une étape d’annulation', () => {
    const { p, a, b } = sample();
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 't.voltaplan');
    });
    const svg = mount();
    const bg = host!.querySelector('[data-bg]')!;
    fire(bg, 'pointerdown', svg, { x: 1500, y: 1500 }, { ctrlKey: true });
    fire(svg, 'pointermove', svg, { x: 3500, y: 2500 }, { ctrlKey: true });
    expect(host!.querySelector('.sel-frame')).not.toBeNull();
    fire(svg, 'pointerup', svg, { x: 3500, y: 2500 }, { ctrlKey: true });
    expect(panel()?.textContent).toContain('2 éléments sélectionnés');
    const steps = useStore.getState().past.length;
    fire(sym(a), 'pointerdown', svg, { x: 2000, y: 2000 });
    fire(svg, 'pointermove', svg, { x: 2000, y: 3000 });
    fire(svg, 'pointerup', svg, { x: 2000, y: 3000 });
    expect(pos(a)).toEqual({ x: 2000, y: 3000 });
    expect(pos(b)).toEqual({ x: 3000, y: 3000 });
    expect(useStore.getState().past.length).toBe(steps + 1);
    expect(panel()).not.toBeNull(); // la sélection reste après le déplacement
  });

  it('Suppr : choix entre retirer du plan et supprimer ; supprimer efface tout le groupe, une annulation le rend', async () => {
    const { p, a, b } = sample();
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 't.voltaplan');
    });
    const svg = mount();
    const dlg = document.createElement('div');
    document.body.append(dlg);
    const dlgRoot = createRoot(dlg);
    act(() => dlgRoot.render(<AppDialogHost />));
    click(sym(a), svg, { x: 2000, y: 2000 }, { ctrlKey: true });
    click(sym(b), svg, { x: 3000, y: 2000 }, { ctrlKey: true });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(document.querySelector('.app-dialog-text')?.textContent).toContain('ces 2 éléments');
    const del = [...document.querySelectorAll('.app-dialog button')].find((x) => x.textContent === 'Supprimer') as HTMLButtonElement;
    await act(async () => del.click());
    const after = useStore.getState().project;
    expect(findNode(after.loose, a)).toBeFalsy();
    expect(findNode(after.loose, b)).toBeFalsy();
    act(() => useStore.getState().undo());
    expect(findNode(useStore.getState().project.loose, a)).toBeTruthy();
    expect(findNode(useStore.getState().project.loose, b)).toBeTruthy();
    act(() => dlgRoot.unmount());
    dlg.remove();
  });
});

describe('plan : épaisseur de plusieurs murs', () => {
  it('épaisseurs proches (195 et 200 mm) : différentes, la même valeur en cm les uniformise', () => {
    const { p } = sample();
    p.plan.pages[0].walls.push({ a: { x: 0, y: 4000 }, b: { x: 8000, y: 4000 }, thickness: 195 });
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 't.voltaplan');
    });
    const svg = mount();
    const bg = host!.querySelector('[data-bg]')!;
    click(bg, svg, { x: 5000, y: 0 }, { ctrlKey: true });
    click(bg, svg, { x: 5000, y: 4000 }, { ctrlKey: true });
    const input = panel()!.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(panel()?.textContent).toContain('19,5 ; 20 cm');
    act(() => {
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '20');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => input.blur());
    expect(useStore.getState().project.plan.pages[0].walls.map((w) => w.thickness)).toEqual([200, 200]);
  });

  it('Ctrl + clic sur deux murs : un champ pour leur épaisseur, vide s’ils diffèrent ; une étape d’annulation', () => {
    const { p } = sample();
    const page = p.plan.pages[0];
    page.walls.push({ a: { x: 0, y: 4000 }, b: { x: 8000, y: 4000 }, thickness: 100 }, { a: { x: 0, y: 6000 }, b: { x: 8000, y: 6000 }, thickness: 300 });
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 't.voltaplan');
    });
    const svg = mount();
    const bg = host!.querySelector('[data-bg]')!;
    click(bg, svg, { x: 5000, y: 0 }, { ctrlKey: true });
    click(bg, svg, { x: 5000, y: 4000 }, { ctrlKey: true });
    expect(panel()?.textContent).toContain('Épaisseur des 2 murs (cm)');
    const input = panel()!.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(panel()?.textContent).toContain('10 ; 20 cm');
    const steps = useStore.getState().past.length;
    const type = (v: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    act(() => input.focus());
    // Valeurs différentes : rien n'est appliqué pendant la frappe, tout l'est en quittant le champ
    type('3');
    type('30');
    expect(useStore.getState().project.plan.pages[0].walls[0].thickness).toBe(200);
    act(() => input.blur());
    expect(useStore.getState().project.plan.pages[0].walls.map((w) => w.thickness)).toEqual([300, 300, 300]);
    expect(useStore.getState().past.length).toBe(steps + 1);
    act(() => useStore.getState().undo());
    expect(useStore.getState().project.plan.pages[0].walls.map((w) => w.thickness)).toEqual([200, 100, 300]);
  });
});

describe('plan : détacher une extrémité de mur', () => {
  /** Deux murs en L raccordés en (8000, 0). */
  function corner(): Project {
    const p = emptyProject();
    const page: PlanPage = {
      ...p.plan.pages[0],
      walls: [
        { a: { x: 0, y: 0 }, b: { x: 8000, y: 0 }, thickness: 200 },
        { a: { x: 8000, y: 0 }, b: { x: 8000, y: 6000 }, thickness: 200 },
      ],
    };
    return { ...p, plan: { ...p.plan, pages: [page] } };
  }
  const walls = () => useStore.getState().project.plan.pages[0].walls;
  function drag(svg: SVGSVGElement, from: Pt, to: Pt, mods: { altKey?: boolean } = {}) {
    const bg = host!.querySelector('[data-bg]')!;
    fire(bg, 'pointerdown', svg, from, mods);
    fire(svg, 'pointermove', svg, to, mods);
    fire(svg, 'pointerup', svg, to, mods);
  }

  it('sans touche : le mur raccordé suit ; Alt + glisser : seul ce mur bouge', () => {
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(corner(), 't.voltaplan');
    });
    const svg = mount();
    click(host!.querySelector('[data-bg]')!, svg, { x: 4000, y: 0 });
    drag(svg, { x: 8000, y: 0 }, { x: 7000, y: 0 }, { altKey: true });
    expect(walls()[0].b).toEqual({ x: 7000, y: 0 });
    expect(walls()[1].a).toEqual({ x: 8000, y: 0 });
    act(() => useStore.getState().undo());
    drag(svg, { x: 8000, y: 0 }, { x: 7000, y: 0 });
    expect(walls()[1].a).toEqual({ x: 7000, y: 0 });
  });

  it('clic droit « Détacher cette extrémité » : le glissement suivant ne déplace que ce mur, une fois', () => {
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(corner(), 't.voltaplan');
    });
    const svg = mount();
    const bg = host!.querySelector('[data-bg]')!;
    fire(bg, 'contextmenu', svg, { x: 6000, y: 0 });
    const item = [...document.querySelectorAll('.add-menu [role="menuitem"]')].find((x) => x.textContent === 'Détacher cette extrémité') as HTMLElement;
    expect(item).toBeTruthy();
    act(() => item.click());
    expect(host!.querySelector('.hint')?.textContent).toContain('seul ce mur bouge');
    drag(svg, { x: 8000, y: 0 }, { x: 7000, y: 0 });
    expect(walls()[0].b).toEqual({ x: 7000, y: 0 });
    expect(walls()[1].a).toEqual({ x: 8000, y: 0 });
    expect(host!.querySelector('.hint')).toBeNull();
  });
});
