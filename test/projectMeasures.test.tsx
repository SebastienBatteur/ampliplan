/**
 * Onglet Projet (étape 7 du plan de fiabilité) : prise de terre commune, isolement « valeur générale » et par circuit,
 * liaison supplémentaire de la salle de bain. Chaque saisie arrive dans le projet et change le contrôle.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectPanel } from '../src/ui/ProjectPanel';
import { useStore } from '../src/store';
import { createNode, emptyProject } from '../src/model/tree';
import { checkProject } from '../src/rules';
import type { Project } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

function project(): { p: Project; circuitId: string } {
  const p = emptyProject();
  const cable = { ...createNode('cable', { section: 2.5 }), children: [createNode('socket')] };
  const prot = { ...createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises' }), children: [cable] };
  p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0].children.push(prot);
  return { p, circuitId: prot.id };
}

function mount(p: Project) {
  act(() => {
    useStore.getState().setLang('fr');
    useStore.getState().loadProject(p, 'essai.voltaplan');
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ProjectPanel />));
  return host;
}

/** Saisie dans un champ contrôlé par React. */
function typeIn(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  act(() => void el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })));
}
const labelled = (el: HTMLElement, text: string) => [...el.querySelectorAll('label')].find((l) => l.textContent?.includes(text))!;
const p = () => useStore.getState().project;

describe('Onglet Projet : terre commune, isolement, liaison supplémentaire', () => {
  it('prise de terre commune : cochée, seuil de 30 Ω appliqué', () => {
    const el = mount(project().p);
    act(() => (labelled(el, 'Prise de terre commune').querySelector('input') as HTMLInputElement).click());
    expect(p().meta.commonEarth).toBe(true);
    act(() => useStore.getState().setMeasurements({ earthResistanceOhm: 45 }));
    const ids = checkProject(p()).map((f) => f.ruleId);
    expect(ids).toContain('R-EARTH-COMMON');
    expect(ids).not.toContain('R-EARTH-VALUE');
  });

  it('valeur générale et valeur par circuit', () => {
    const { p: proj, circuitId } = project();
    const el = mount(proj);
    act(() => (labelled(el, 'Valeur générale').querySelector('input') as HTMLInputElement).click());
    expect(p().measurements.insulationGeneral).toBe(true);
    const row = [...el.querySelectorAll('.insulation-by-circuit tbody tr')].find((r) => r.textContent?.includes('Prises'))!;
    typeIn(row.querySelector('input') as HTMLInputElement, '0.4');
    expect(p().measurements.insulationByCircuit).toEqual({ [circuitId]: 0.4 });
    expect(checkProject(p()).find((f) => f.ruleId === 'R-INSULATION' && f.nodeId === circuitId)).toMatchObject({ status: 'nonCompliant' });
    typeIn(row.querySelector('input') as HTMLInputElement, '');
    expect(p().measurements.insulationByCircuit).toBeUndefined();
  });

  it('liaison supplémentaire incomplète en conception : non conforme', () => {
    const el = mount(project().p);
    typeIn(labelled(el, 'Liaison supplémentaire').querySelector('select') as HTMLSelectElement, 'partial');
    expect(p().measurements.supplementaryBonding).toBe('partial');
    expect(checkProject(p()).find((f) => f.ruleId === 'R-BONDING-SUPP')).toMatchObject({ status: 'nonCompliant', blocking: true });
  });
});
