/** Fenêtres de l'appli à la place de alert / confirm / prompt : réponses, file d'attente, repli sans hôte. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDialogHost, askConfirm, askText, showMessage } from '../src/ui/appDialog';
import { useStore } from '../src/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount() {
  act(() => useStore.getState().setLang('fr'));
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<AppDialogHost />));
  return host;
}
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;

describe('fenêtres de l’appli', () => {
  it('question : OK → vrai, Annuler → faux', async () => {
    const el = mount();
    let a: Promise<boolean> = Promise.resolve(false);
    act(() => void (a = askConfirm('Remplacer les murs ?')));
    expect(el.querySelector('[role=dialog]')?.textContent).toContain('Remplacer les murs ?');
    act(() => button(el, 'OK').click());
    expect(await a).toBe(true);
    expect(el.querySelector('[role=dialog]')).toBeNull();

    act(() => void (a = askConfirm('Encore ?')));
    act(() => button(el, 'Annuler').click());
    expect(await a).toBe(false);
  });

  it('texte : valeur proposée, modifiée puis validée ; Échap annule', async () => {
    const el = mount();
    let a: Promise<string | null> = Promise.resolve(null);
    act(() => void (a = askText('Dimensions hors tout', '10 x 13')));
    const input = el.querySelector('input')!;
    expect(input.value).toBe('10 x 13');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '10 x 14');
    act(() => void input.dispatchEvent(new Event('input', { bubbles: true })));
    act(() => void el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(await a).toBe('10 x 14');

    act(() => void (a = askText('Nom de la pièce')));
    act(() => void el.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(await a).toBeNull();
  });

  it('plusieurs demandes : l’une après l’autre', async () => {
    const el = mount();
    let m: Promise<void> = Promise.resolve();
    let c: Promise<boolean> = Promise.resolve(false);
    act(() => {
      m = showMessage('Premier message');
      c = askConfirm('Deuxième');
    });
    expect(el.textContent).toContain('Premier message');
    expect(el.textContent).not.toContain('Deuxième');
    expect(button(el, 'Annuler')).toBeUndefined();
    act(() => button(el, 'OK').click());
    await m;
    expect(el.textContent).toContain('Deuxième');
    act(() => button(el, 'OK').click());
    expect(await c).toBe(true);
  });

  it('sans hôte monté : fenêtres du navigateur', async () => {
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    expect(await askConfirm('Sans hôte')).toBe(true);
    expect(spy).toHaveBeenCalledWith('Sans hôte');
  });
});
