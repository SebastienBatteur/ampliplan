/** `notStored` (src/format/session.ts) : un document lisible dont la copie échoue n'est pas compté comme gardé. */
import { AssetSession } from '../src/format/session';
import type { AssetStore } from '../src/format/assets';
import { emptyProject } from '../src/model/tree';
import type { Project } from '../src/model/types';

const sha = 'c'.repeat(64);
const p = emptyProject();
p.boards = { b1: { slots: {}, photo: { href: 'asset:' + sha, x: 0, y: 0, w: 1, h: 1 } } } as Project['boards'];
const session = (stored: boolean) =>
  new AssetSession(
    () =>
      ({
        has: async () => stored,
        get: async () => undefined,
        ingest: async () => {
          throw new Error('QuotaExceededError');
        },
      }) as unknown as AssetStore,
  );

it('stockage plein : la photo reste lisible mais n’est pas gardée', async () => {
  const s = session(false);
  s.attach(new Map([[sha, { name: 'photo.jpg', open: async () => new Blob(['x']) }]]) as never);
  expect(await s.ensureStored(p)).toEqual([]); // la copie échoue sans être signalée
  expect((await s.notStored(p)).map((d) => [d.ref.sha256, d.readable])).toEqual([[sha, true]]);
});

it('photo gardée, ou perdue depuis longtemps', async () => {
  expect(await session(true).notStored(p)).toEqual([]);
  expect((await session(false).notStored(p)).map((d) => d.readable)).toEqual([false]);
});
