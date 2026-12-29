/** Copie des fichiers de l'appareil rouverte depuis « Projets récents » au téléphone (src/io/deviceCopy.ts). */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDeviceCopy, rememberDeviceCopy } from '../src/io/deviceCopy';
import { saveAt, type SaveDeps } from '../src/io/saveFlow';
import { addVersion, deleteVersion, listVersions } from '../src/io/storage';
import { emptyProject } from '../src/model/tree';

const project = (title: string) => {
  const p = emptyProject();
  p.meta.title = title;
  return p;
};
const tick = () => new Promise((r) => setTimeout(r, 5));
const NAME = 'maison.ampliplan';

describe('copie d’un fichier de l’appareil', () => {
  beforeEach(async () => {
    for (const v of await listVersions()) await deleteVersion(v.vid);
  });

  it('premier enregistrement : la copie est retrouvée sous le nom choisi', async () => {
    const deps = { addVersion, clearPending: () => undefined, deviceSave: async () => NAME } as unknown as SaveDeps;
    expect(await saveAt({ kind: 'device' }, project('Maison'), '', deps)).toMatchObject({ status: 'saved', name: NAME });
    expect((await loadDeviceCopy(NAME))?.project.meta.title).toBe('Maison');
  });

  it('fichier modifié ailleurs puis ouvert ici : c’est cette version qui se rouvre, pas l’ancienne', async () => {
    await rememberDeviceCopy(project('Ancien'), NAME);
    await tick();
    await rememberDeviceCopy(project('Récent'), NAME);
    expect((await loadDeviceCopy(NAME))?.project.meta.title).toBe('Récent');
  });

  it('copie impossible (stockage plein) : l’ancienne n’est pas rouverte ; elle revient à l’écriture suivante', async () => {
    await rememberDeviceCopy(project('Ancien'), NAME);
    const deps = { addVersion, clearPending: () => undefined, deviceSave: async () => NAME } as unknown as SaveDeps;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('plein', 'QuotaExceededError');
    });
    expect(await saveAt({ kind: 'device' }, project('Nouveau'), NAME, deps)).toMatchObject({ status: 'saved' });
    put.mockRestore();
    expect(await loadDeviceCopy(NAME)).toBeNull();
    await tick();
    await rememberDeviceCopy(project('Nouveau'), NAME);
    expect((await loadDeviceCopy(NAME))?.project.meta.title).toBe('Nouveau');
  });

  it('photo lisible seulement depuis le fichier ouvert, copie impossible : le fichier est redemandé', async () => {
    const { assetSession } = await import('../src/io/projectData');
    const sha = 'b'.repeat(64);
    assetSession.attach(new Map([[sha, { open: async () => Promise.reject(new Error('illisible')) }]]));
    const p = project('Photo');
    p.plan.pages[0].images = [{ id: 'i', href: 'asset:' + sha, x: 0, y: 0, w: 10, h: 10 }] as never;
    await rememberDeviceCopy(p, NAME);
    expect(await loadDeviceCopy(NAME)).toBeNull();
  });

  it('même contenu rouvert : pas de copie en plus', async () => {
    const p = project('Maison');
    await rememberDeviceCopy(p, NAME);
    await tick();
    await rememberDeviceCopy(p, NAME);
    expect(await listVersions()).toHaveLength(1);
  });

  it('version écartée d’un conflit : jamais rouverte à la place du fichier', async () => {
    await rememberDeviceCopy(project('Enregistré'), NAME);
    await tick();
    await addVersion('device:' + NAME, NAME, project('Conflit'), 'conflict');
    expect((await loadDeviceCopy(NAME))?.project.meta.title).toBe('Enregistré');
  });

  it('aucune copie, ou photo absente du stockage : le fichier est redemandé', async () => {
    expect(await loadDeviceCopy('inconnu.ampliplan')).toBeNull();
    const p = project('Photo');
    p.plan.pages[0].images = [{ id: 'i', href: 'asset:' + 'a'.repeat(64), x: 0, y: 0, w: 10, h: 10 }] as never;
    await rememberDeviceCopy(p, NAME);
    expect(await loadDeviceCopy(NAME)).toBeNull();
  });
});
