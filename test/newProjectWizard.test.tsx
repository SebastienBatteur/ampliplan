/**
 * Assistant « Nouveau projet » : un relevé créé sans passer par l'étape Alimentation n'a ni réseau ni courant de
 * branchement supposés (ADR-0010, décision 8) ; une conception garde les valeurs proposées.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { NewProjectWizard } from '../src/ui/NewProjectWizard';
import { useStore } from '../src/store';
import type { Project } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

function createNow(kind: 'new' | 'existing'): Project {
  let created: Project | undefined;
  act(() => useStore.getState().setLang('fr'));
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<NewProjectWizard initialKind={kind} onClose={() => undefined} onCreate={(p) => (created = p)} />));
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Créer maintenant'))!;
  act(() => button.click());
  return created!;
}

describe('Assistant nouveau projet : réseau', () => {
  it('relevé créé tout de suite : réseau et courant du branchement inconnus', () => {
    const p = createNow('existing');
    expect(p.meta.installationKind).toBe('existing');
    expect(p.meta.supply).toBe('');
    expect(p.meta.mainCurrent).toBeUndefined();
  });

  it('conception créée tout de suite : valeurs proposées (inchangé)', () => {
    const p = createNow('new');
    expect(p.meta.installationKind).toBe('new');
    expect(p.meta.supply).toMatch(/230V/);
    expect(p.meta.mainCurrent).toBe(40);
  });
});
