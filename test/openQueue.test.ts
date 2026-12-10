import { createLatestOpen, createOpenQueue } from '../src/io/openQueue';

describe('file des ouvertures de projet', () => {
  it('navigateur : un sélecteur refermé sans réponse ne bloque pas les ouvertures suivantes', async () => {
    const run = createOpenQueue(false);
    void run(() => new Promise<void>(() => undefined)); // iPhone : aucun événement à la fermeture
    const second = vi.fn(async () => undefined);
    await run(second);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('navigateur : l’ouverture démarre tout de suite (geste de l’utilisateur gardé)', () => {
    const run = createOpenQueue(false);
    const task = vi.fn(async () => undefined);
    void run(task);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('bureau : une ouverture à la fois, même après une erreur', async () => {
    const run = createOpenQueue(true);
    const order: string[] = [];
    let finishA!: () => void;
    const a = run(() => new Promise<void>((r) => (finishA = () => (order.push('A'), r()))));
    const b = run(async () => {
      order.push('B');
      throw new Error('lecture impossible');
    });
    const c = run(async () => void order.push('C'));
    await Promise.resolve();
    expect(order).toEqual([]);
    finishA();
    await a;
    await expect(b).rejects.toThrow('lecture impossible');
    await c;
    expect(order).toEqual(['A', 'B', 'C']);
  });

  it('navigateur : un projet lent ouvert d’abord ne remplace pas celui ouvert après lui', () => {
    const begin = createLatestOpen();
    const slowA = begin();
    const fastB = begin();
    expect(fastB()).toBe(true); // B s'affiche
    expect(slowA()).toBe(false); // A, lu ensuite, est ignoré
    const c = begin();
    expect(fastB()).toBe(false);
    expect(c()).toBe(true);
  });
});
