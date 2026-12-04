/**
 * Image du projet lue sans `fetch` : la politique de sécurité de la page n'autorise pas `fetch` d'une URL « blob: »
 * ou « data: » (« Failed to fetch » après la lecture locale d'une photo de tableau).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imageBlob } from '../src/io/projectData';

afterEach(() => vi.restoreAllMocks());

describe('imageBlob', () => {
  it('image intégrée : décodée sur place, aucun fetch', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const b = await imageBlob('data:image/png;base64,iVBORw0KGgo=');
    expect(b.type).toBe('image/png');
    expect(b.size).toBe(8);
    expect(spy).not.toHaveBeenCalled();
  });
});
