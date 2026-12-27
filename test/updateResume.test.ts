/** Reprise du projet après une mise à jour (src/io/updateResume.ts), avec fake-indexeddb ; redémarrage simulé. */
import 'fake-indexeddb/auto';
import { emptyProject } from '../src/model/tree';
import type { Project } from '../src/model/types';

/** Modules rechargés : nouvel identifiant d'onglet, comme après un vrai rechargement ; le stockage reste. */
async function boot() {
  vi.resetModules();
  return { resume: await import('../src/io/updateResume'), storage: await import('../src/io/storage') };
}
const project = (title: string): Project => {
  const p = emptyProject();
  p.meta.title = title;
  return p;
};
const state = (p: Project, over: object = {}) => ({ project: p, fileName: 'maison.ampliplan', dirty: true, view: 'board' as const, ...over });

describe('reprise après une mise à jour', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    const { storage } = await boot();
    for (const d of await storage.orphanDrafts()) await storage.browserDelete(d.id);
  });

  it('projet modifié : rouvert avec ses modifications, sa vue et son emplacement ; le brouillon suit l’onglet', async () => {
    const before = await boot();
    const loc = { kind: 'browser', id: 'p1', rev: 3 } as const;
    await before.resume.keepForUpdate(state(project('Modifié')), loc);

    const after = await boot();
    const n = after.resume.takeUpdateResume()!;
    expect(n).toMatchObject({ fileName: 'maison.ampliplan', view: 'board', loc });
    const r = (await after.resume.loadUpdateResume(n))!;
    expect(r.dirty).toBe(true);
    expect(r.project.meta.title).toBe('Modifié');
    await after.resume.settleUpdateResume(n, r.project, r.dirty);
    expect(await after.storage.browserLoad(n.id)).toBeUndefined();
    expect((await after.storage.browserLoad(after.storage.draftId()))?.name).toBe('maison.ampliplan');
    expect(await after.storage.orphanDrafts()).toEqual([]); // rien à récupérer en plus
    expect(after.resume.takeUpdateResume()).toBeNull(); // une seule fois
  });

  it('projet déjà enregistré : rouvert sans être marqué modifié, sans laisser de brouillon', async () => {
    const before = await boot();
    await before.resume.keepForUpdate(state(project('Enregistré'), { dirty: false }), { kind: 'device' });
    const after = await boot();
    const n = after.resume.takeUpdateResume()!;
    const r = (await after.resume.loadUpdateResume(n))!;
    expect(r.dirty).toBe(false);
    await after.resume.settleUpdateResume(n, r.project, r.dirty);
    expect(await after.storage.orphanDrafts()).toEqual([]);
    expect(await after.storage.browserLoad(after.storage.draftId())).toBeUndefined();
  });

  it('modification faite entre la note et le rechargement : gardée et marquée non enregistrée', async () => {
    const before = await boot();
    await before.resume.keepForUpdate(state(project('Avant'), { dirty: false }), { kind: 'device' });
    await before.storage.browserSave(before.storage.draftId(), 'maison.ampliplan', project('Après'), 'any');
    const after = await boot();
    const r = (await after.resume.loadUpdateResume(after.resume.takeUpdateResume()!))!;
    expect(r).toMatchObject({ dirty: true, project: { meta: { title: 'Après' } } });
  });

  it('aucun projet ouvert : aucune note', async () => {
    const { resume } = await boot();
    await resume.keepForUpdate(state(emptyProject(), { dirty: false, fileName: '' }), { kind: 'device' });
    expect(resume.takeUpdateResume()).toBeNull();
  });

  it('projet enregistré dont une photo manque dans le navigateur : pas rouvert incomplet', async () => {
    const { resume } = await boot();
    const p = project('Photo');
    p.boards = { b1: { slots: {}, photo: { href: 'asset:' + 'a'.repeat(64), x: 0, y: 0, w: 1, h: 1 } } } as Project['boards'];
    await resume.keepForUpdate(state(p, { dirty: false }), { kind: 'device' });
    expect(resume.takeUpdateResume()).toBeNull();
  });

  it('modifications impossibles à garder : erreur, donc pas de rechargement ; rien à perdre sinon', async () => {
    const { resume } = await boot();
    const open = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new Error('stockage plein');
    });
    try {
      await expect(resume.keepForUpdate(state(project('X')), { kind: 'device' })).rejects.toThrow('stockage plein');
      await expect(resume.keepForUpdate(state(project('X'), { dirty: false }), { kind: 'device' })).resolves.toBeUndefined();
      expect(resume.takeUpdateResume()).toBeNull();
    } finally {
      open.mockRestore();
    }
  });

  it('note illisible ou brouillon disparu : récupération habituelle', async () => {
    const { resume } = await boot();
    sessionStorage.setItem('voltaplan.updateResume', '{cassé');
    expect(resume.takeUpdateResume()).toBeNull();
    expect(await resume.loadUpdateResume({ id: 'autosave:absent', rev: 1, fileName: 'x', dirty: true, view: 'plan', loc: { kind: 'device' } })).toBeNull();
  });

  it('photo encore dans l’archive seulement, copie refusée (stockage plein) : ni rechargement, ni projet incomplet', async () => {
    const { resume } = await boot();
    const { assetSession } = await import('../src/io/projectData');
    const ref = { sha256: 'b'.repeat(64), kind: 'original', label: 'photo' };
    vi.spyOn(assetSession, 'ensureStored').mockResolvedValue([]); // la copie échoue sans le dire
    vi.spyOn(assetSession, 'notStored').mockResolvedValue([{ ref: ref as never, readable: true }]);
    await expect(resume.keepForUpdate(state(project('P')), { kind: 'device' })).rejects.toThrow();
    await resume.keepForUpdate(state(project('P'), { dirty: false }), { kind: 'device' });
    expect(resume.takeUpdateResume()).toBeNull();
    vi.restoreAllMocks();
  });
});
