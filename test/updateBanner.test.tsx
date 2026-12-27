/** Bandeau de mise à jour : un autre projet ouvert avant le rechargement n'hérite pas de l'emplacement du premier. */
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { _resetUpdateState, notifyUpdate, registerServiceWorker } from '../src/appUpdate';
import { takeUpdateResume } from '../src/io/updateResume';
import { emptyProject } from '../src/model/tree';
import { useStore } from '../src/store';
import { UpdateBanner } from '../src/ui/UpdateBanner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;
const post = vi.fn();
const note = () => sessionStorage.getItem('voltaplan.updateResume');

beforeEach(async () => {
  sessionStorage.clear();
  post.mockClear();
  _resetUpdateState(vi.fn());
  // Nouvelle version en attente, qui ne prend pas encore la main : la page reste ouverte
  const reg = Object.assign(new EventTarget(), { waiting: { postMessage: post }, installing: null, update: async () => undefined });
  const c = Object.assign(new EventTarget(), { controller: {}, register: async () => reg });
  await registerServiceWorker(c as unknown as ServiceWorkerContainer, { reload: vi.fn(), checkEveryMs: 0 });
  useStore.getState().loadProject(emptyProject(), 'A.ampliplan');
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  act(() => root.render(<UpdateBanner getLocation={() => ({ kind: 'browser', id: 'A', rev: 1 })} />));
  act(() => notifyUpdate());
  await act(async () => {
    host.querySelector<HTMLButtonElement>('button.primary')!.click();
    await vi.waitFor(() => expect(post).toHaveBeenCalled(), 5000);
  });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it('projet inchangé : note gardée', () => {
  expect(takeUpdateResume()).toMatchObject({ fileName: 'A.ampliplan', loc: { kind: 'browser', id: 'A' } });
});

it('projet B ouvert avant le rechargement : note oubliée', () => {
  expect(note()).not.toBeNull();
  act(() => useStore.getState().loadProject(emptyProject(), 'B.ampliplan'));
  expect(note()).toBeNull();
});
