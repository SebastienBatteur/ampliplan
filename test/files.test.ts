import { File as NodeFile } from 'node:buffer';
import { readProjectFile } from '../src/io/files';
import { emptyProject } from '../src/model/tree';
import { FILE_FORMAT } from '../src/brand';

describe('fichiers de projet', () => {
  it('un nouveau projet porte le format Ampliplan', () => {
    expect(emptyProject().format).toBe(FILE_FORMAT);
    expect(FILE_FORMAT).toBe('ampliplan');
  });

  it('les fichiers .openrgie des premières versions s’ouvrent toujours', async () => {
    const old = { ...emptyProject(), format: 'openrgie' };
    const file = new NodeFile([JSON.stringify(old)], 'maison.openrgie');
    const r = await readProjectFile(file as unknown as File);
    expect(r.project.meta.title).toBe(old.meta.title);
    expect(r.fileName).toBe('maison.openrgie');
  });

  it('refuse un fichier qui n’est pas un projet', async () => {
    const file = new NodeFile([JSON.stringify({ format: 'autre' })], 'x.json');
    await expect(readProjectFile(file as unknown as File)).rejects.toThrow();
  });
});

describe('bureau : fichier du projet affiché (une fenêtre par projet)', () => {
  it('un ancien fichier, ouvert sans pouvoir être réécrit, reste reconnu comme ouvert ; signalé à chaque changement', async () => {
    const { openDesktopPicked, currentDesktopPath, isCurrentFile, onOpenedPathChange, resetHandle, hasDeviceTarget } = await import('../src/io/files');
    const seen: (string | null)[] = [];
    onOpenedPathChange(() => seen.push(currentDesktopPath()));
    const old = { ...emptyProject(), format: 'voltaplan' };
    const file = new NodeFile([JSON.stringify(old)], 'ancien.voltaplan') as unknown as File;
    await openDesktopPicked({ path: '/projets/ancien.voltaplan', file });
    expect(currentDesktopPath()).toBe('/projets/ancien.voltaplan');
    expect(isCurrentFile('/projets/ancien.voltaplan')).toBe(true);
    expect(hasDeviceTarget()).toBe(false); // « Enregistrer » demandera un nouveau fichier
    resetHandle();
    expect(currentDesktopPath()).toBeNull();
    expect(seen).toEqual(['/projets/ancien.voltaplan', null]);
    onOpenedPathChange(null);
  });
});
