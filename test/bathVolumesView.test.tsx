/** Plan : volumes de salle de bain dessinés sous le mobilier, avec l'arrivée d'eau de la douche (écran seulement). */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { emptyPage } from '../src/model/tree';
import type { PlanPage } from '../src/model/types';
import { useStore } from '../src/store';
import { Walls } from '../src/ui/PlanView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page: PlanPage = {
  ...emptyPage('P'),
  rooms: [{ id: 'sdb', name: 'Salle de bain', polygon: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2500 }, { x: 0, y: 2500 }] }],
  furniture: [
    { id: 's', kind: 'shower', center: { x: 2550, y: 2050 }, w: 900, h: 900, angle: 0 },
    { id: 'b', kind: 'bathtub', center: { x: 850, y: 375 }, w: 1700, h: 750, angle: 0 },
  ],
};

function draw(volumes: boolean) {
  const el = document.createElement('div');
  const root = createRoot(el);
  act(() => root.render(<svg>{volumes ? <Walls page={page} sel={null} volumes /> : <Walls page={page} sel={null} />}</svg>));
  return { el, done: () => act(() => root.unmount()) };
}

describe('volumes sur le plan', () => {
  it('volumes 0/1 et 2 dans la pièce, arrivée d’eau supposée en pointillé ; rien sans l’option (impression)', () => {
    act(() => useStore.getState().setLang('fr'));
    const on = draw(true);
    expect(on.el.querySelector('.bath-v1')?.getAttribute('d')).toMatch(/^M/);
    expect(on.el.querySelector('.bath-v2')?.getAttribute('d')).toMatch(/^M/);
    expect(on.el.querySelector('.bath-inlet.assumed title')?.textContent).toContain('supposée');
    expect([...on.el.querySelectorAll('.bath-label')].map((x) => x.textContent)).toEqual(expect.arrayContaining(['V0/1', 'V2']));
    on.done();
    const off = draw(false);
    expect(off.el.querySelector('.bath-volumes')).toBeNull();
    off.done();
  });
});
