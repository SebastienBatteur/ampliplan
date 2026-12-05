/**
 * Palette « Éléments » : un pictogramme par type (chauffage électrique, chauffage à accumulation, boiler, applique…),
 * ajouté avec ce type déjà choisi, dans l'unifilaire comme sur le plan ; trouvé par la recherche.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createNode, emptyProject, findNode } from '../src/model/tree';
import { realBoards } from '../src/plan/roomWiring';
import { useStore } from '../src/store';
import { ElementsPanel } from '../src/ui/ElementsPanel';
import { usePlanUi } from '../src/ui/planUi';
import { variantsOf } from '../src/ui/paletteVariants';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => {
    useStore.getState().select(null);
    useStore.getState().setView('unifilar');
    usePlanUi.getState().setTool('select');
  });
});

function render() {
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(<ElementsPanel />));
  return el;
}
const btn = (el: HTMLElement, name: string) => [...el.querySelectorAll<HTMLButtonElement>('.palette-items button')].find((b) => b.textContent === name);

describe('variantes de la palette', () => {
  it('types d’appareil, sans la valeur par défaut ni « autre »', () => {
    const v = variantsOf('appliance').map((x) => x.value);
    expect(v).toEqual(expect.arrayContaining(['heater', 'storageHeater', 'storageHeaterFan', 'waterHeater', 'electricWaterHeater', 'heatPump']));
    expect(v).not.toContain('other');
    expect(variantsOf('light').map((x) => x.value)).not.toContain('standard');
    expect(variantsOf('cable')).toEqual([]);
  });

  it('unifilaire : « Chauffage à accumulation » ajouté sous le câble sélectionné, type déjà choisi', () => {
    const p = emptyProject();
    const rcd = realBoards(p)[0].children.find((c) => c.kind === 'protection')!;
    const circuit = createNode('protection', { device: 'mcb' });
    const cable = createNode('cable');
    circuit.children.push(cable);
    rcd.children[0].children.push(circuit);
    act(() => useStore.getState().setLang('fr'));
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(cable.id));
    const el = render();
    const t = useStore.getState().t;
    act(() => btn(el, t('enum.applianceType.storageHeater'))!.click());
    const added = findNode(useStore.getState().project.roots, useStore.getState().selectedId!);
    expect(added).toMatchObject({ kind: 'appliance', props: expect.objectContaining({ applianceType: 'storageHeater' }) });
  });

  it('plan : la variante suit l’outil « élément » ; recherche « boiler »', () => {
    act(() => useStore.getState().setLang('fr'));
    act(() => useStore.getState().loadProject(emptyProject(), 'x.json'));
    act(() => useStore.getState().setView('plan'));
    const el = render();
    const t = useStore.getState().t;
    act(() => btn(el, t('enum.applianceType.heater'))!.click());
    expect(usePlanUi.getState()).toMatchObject({ tool: 'element', elementKind: 'appliance', elementVariant: { prop: 'applianceType', value: 'heater' } });
    expect(btn(el, t('enum.applianceType.heater'))!.className).toContain('active');
    // Recherche : seul le type cherché reste parmi les appareils
    const input = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, 'boiler');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(btn(el, t('enum.applianceType.waterHeater'))).toBeTruthy();
    expect(btn(el, t('enum.applianceType.heater'))).toBeUndefined();
  });
});
