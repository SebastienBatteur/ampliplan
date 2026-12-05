/** Appareil : un nom se donne dans les propriétés (« Autre » n'en avait pas), et devient son titre. */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { createNode, emptyProject, findNode } from '../src/model/tree';
import type { Project } from '../src/model/types';
import { useStore } from '../src/store';
import { PropsPanel } from '../src/ui/PropsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('nom d’un appareil', () => {
  it('champ « Nom » pour un appareil « Autre », repris comme titre', () => {
    const app = createNode('appliance');
    const p: Project = { ...emptyProject(), loose: [app] };
    act(() => useStore.getState().setLang('fr'));
    const t = useStore.getState().t;
    act(() => useStore.getState().loadProject(p, 'x.json'));
    act(() => useStore.getState().select(app.id));
    const el = document.createElement('div');
    document.body.appendChild(el);
    const root = createRoot(el);
    act(() => root.render(<PropsPanel />));
    const input = [...el.querySelectorAll('label')].find((l) => l.textContent?.startsWith(t('prop.name')))!.querySelector('input') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Hotte');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(findNode(useStore.getState().project.loose, app.id)?.props.name).toBe('Hotte');
    expect(el.querySelector('.props-head .title')?.textContent).toBe('Hotte');
    act(() => root.unmount());
  });
});
