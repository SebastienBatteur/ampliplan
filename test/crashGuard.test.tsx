/** Erreur d'affichage : écran de secours au lieu d'une page blanche, brouillon gardé s'il y a des modifications. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as storage from '../src/io/storage';
import { CrashGuard, crashFileName } from '../src/ui/CrashGuard';
import { useStore } from '../src/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function Boom(): never {
  throw new Error('rendu impossible');
}

async function mount(dirty: boolean) {
  act(() => useStore.getState().setLang('fr'));
  useStore.setState({ dirty });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const save = vi.spyOn(storage, 'browserSave').mockResolvedValue(1);
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <CrashGuard>
        <Boom />
      </CrashGuard>,
    ),
  );
  return { host, save };
}

describe('filet en cas d’erreur d’affichage', () => {
  it('affiche un écran de secours avec téléchargement et rechargement', async () => {
    const { host, save } = await mount(false);
    const alert = host.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("Voltaplan a rencontré une erreur d'affichage.");
    expect([...alert.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Télécharger le projet', 'Recharger']);
    // Rien à garder : pas de brouillon
    expect(save).not.toHaveBeenCalled();
  });

  it('modifications non enregistrées : brouillon gardé et annoncé', async () => {
    const { host, save } = await mount(true);
    expect(save).toHaveBeenCalledWith(storage.draftId(), expect.any(String), useStore.getState().project, 'any');
    expect(host.textContent).toContain('gardées comme brouillon');
  });

  it('nom du fichier téléchargé : celui du projet avec l’extension de Voltaplan', () => {
    expect(crashFileName('maison.voltaplan', '')).toBe('maison.voltaplan');
    expect(crashFileName('', 'Maison Dupont')).toMatch(/^Maison Dupont\./);
  });
});
