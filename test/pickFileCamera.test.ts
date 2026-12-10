import { pickFile } from '../src/io/files';

/** Android : sans l'attribut capture, Chrome ne propose que la galerie (essai réel du 10/12/2026). */
describe('sélecteur de photo', () => {
  const picked = (camera?: boolean) => {
    let input: HTMLInputElement | null = null;
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      input = this;
      this.dispatchEvent(new Event('cancel'));
    });
    const done = pickFile('image/*', camera === undefined ? undefined : { camera });
    click.mockRestore();
    return { input: input as HTMLInputElement | null, done };
  };

  it("« Prendre une photo » demande l'appareil photo arrière", async () => {
    const { input, done } = picked(true);
    expect(input?.getAttribute('capture')).toBe('environment');
    expect(input?.accept).toBe('image/*');
    await expect(done).resolves.toBeNull();
  });

  it('le choix de fichier habituel laisse la galerie et les fichiers', async () => {
    for (const camera of [undefined, false]) {
      const { input, done } = picked(camera);
      expect(input?.hasAttribute('capture')).toBe(false);
      await expect(done).resolves.toBeNull();
    }
  });
});
