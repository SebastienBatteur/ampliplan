/**
 * Taille du coffret : la page Tableau montre 13 modules par rangée quand rien n'est saisi ; les propriétés montrent la
 * même valeur (en gris), et saisir l'une des deux dimensions garde l'autre (retour d'usage du 7/12/2026).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { boardSize, boardSizeProps } from '../src/board/model';
import { emptyProject } from '../src/model/tree';
import { realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { PropsPanel } from '../src/ui/PropsPanel';
import { NumberField } from '../src/ui/NumberField';
import { BoardView } from '../src/ui/BoardView';
import { createNode, findNode } from '../src/model/tree';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('taille du coffret', () => {
  it('saisir les rangées garde les modules affichés (13 par défaut), et inversement', () => {
    const p = emptyProject();
    const b = realBoards(p)[0];
    delete b.props.rows;
    delete b.props.modulesPerRow;
    expect(boardSizeProps(b, { rows: 3 })).toEqual({ rows: 3, modulesPerRow: 13 });
    expect(boardSizeProps(b, { modulesPerRow: 18 })).toEqual({ rows: boardSize(b).rows, modulesPerRow: 18 });
  });

  it('propriétés : modules par rangée non saisis montrés en gris ; saisir les rangées enregistre aussi les modules', () => {
    useStore.getState().setLang('fr');
    const p = emptyProject();
    const b = realBoards(p)[0];
    b.props.rows = 3;
    delete b.props.modulesPerRow;
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().select(b.id));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<PropsPanel />));
    const field = (label: string) => [...host.querySelectorAll('label.field')].find((l) => l.textContent?.startsWith(label))!.querySelector('input') as HTMLInputElement;
    expect(field('Modules par rangée').value).toBe('');
    expect(field('Modules par rangée').placeholder).toBe('13');
    act(() => {
      const input = field('Rangées');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '4');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const props = useStore.getState().project.roots[0].children[0].children[0].children[0].props;
    expect(props).toMatchObject({ rows: 4, modulesPerRow: 13 });
  });

  it('page Tableau : saisir la valeur montrée par défaut (13) l’enregistre', () => {
    const got: number[] = [];
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const draw = (unset: boolean) => act(() => root!.render(<NumberField min={4} value={13} unset={unset} onCommit={(n) => got.push(n)} />));
    const type = (v: string) =>
      act(() => {
        const input = host.querySelector('input')!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    // Effacer puis retaper 13 (« 1 » est hors bornes) : rien d'enregistré si 13 est déjà la valeur saisie
    draw(false);
    type('1');
    type('13');
    expect(got).toEqual([]);
    // 13 montré par défaut, jamais saisi : retaper 13 l'enregistre
    draw(true);
    type('1');
    type('13');
    expect(got).toEqual([13]);
  });

  it('« Disposer » qui ajoute des rangées enregistre aussi les modules par rangée', () => {
    useStore.getState().setLang('fr');
    const p = emptyProject();
    const b = realBoards(p)[0];
    delete b.props.rows;
    delete b.props.modulesPerRow;
    for (let i = 0; i < 40; i++) b.children.push(createNode('protection', { device: 'mcb', ratedCurrent: 16, poles: '1P+N' }));
    useStore.getState().loadProject(p, 'test.json');
    act(() => useStore.getState().setView('board'));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<BoardView />));
    const auto = [...host.querySelectorAll('button')].find((x) => x.textContent === 'Disposition automatique')!;
    act(() => auto.click());
    const props = findNode(useStore.getState().project.roots, b.id)!.props;
    expect(Number(props.rows)).toBeGreaterThan(2);
    expect(props.modulesPerRow).toBe(13);
  });
});
