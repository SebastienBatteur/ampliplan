/**
 * Application de bureau : projet double-cliqué dans le système (src-tauri/src/launch_file.rs). La page demande le
 * fichier transmis (`take_launch_file`), le lit (`read_file`) ; rien à ouvrir si le système n'en a pas transmis.
 * Les commandes Rust sont simulées (tests Rust dans launch_file.rs).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { desktopLaunchFile } from '../src/io/desktopSave';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

beforeEach(() => invoke.mockReset());

describe('bureau : projet double-cliqué', () => {
  it('fichier transmis : lu par read_file, nom tiré du chemin (Windows ou Unix)', async () => {
    const bytes = new TextEncoder().encode('{"format":"voltaplan"}').buffer;
    for (const path of ['C:\\Projets\\Maison.ampliplan', '/home/moi/ancien.voltaplan']) {
      invoke.mockImplementation(async (cmd: string) => (cmd === 'take_launch_file' ? path : bytes));
      const r = await desktopLaunchFile();
      expect(r?.path).toBe(path);
      expect(r?.file.name).toBe(path.split(/[\\/]/).pop());
      expect(await r?.file.text()).toBe('{"format":"voltaplan"}');
      expect(invoke).toHaveBeenLastCalledWith('read_file', { path }, undefined);
    }
  });

  it('aucun fichier transmis : null, rien n’est lu', async () => {
    invoke.mockResolvedValue(null);
    expect(await desktopLaunchFile()).toBeNull();
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('take_launch_file', undefined, undefined);
  });
});

describe('une fenêtre par projet', () => {
  it('la page signale son fichier ; la boîte « Ouvrir » ramène la fenêtre qui a déjà ce projet', async () => {
    const { reportWindowFile, focusProjectWindow } = await import('../src/io/desktopSave');
    invoke.mockReset();
    invoke.mockResolvedValueOnce(undefined).mockResolvedValueOnce(true);
    await reportWindowFile('/projets/a.ampliplan', false);
    expect(invoke).toHaveBeenCalledWith('set_window_file', { path: '/projets/a.ampliplan', blank: false }, undefined);
    expect(await focusProjectWindow('/projets/a.ampliplan')).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith('focus_project_window', { path: '/projets/a.ampliplan' }, undefined);
  });
});
