import { describe, expect, it } from 'vitest';
import { emptyProject, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { emptyCircuits, removeEmptyCircuits } from '../src/model/cleanup';

function base(kind: 'new' | 'existing' = 'new'): Project {
  const p = emptyProject();
  p.meta.installationKind = kind;
  const full: ElNode = { id: 'q1', kind: 'protection', props: { device: 'mcb' }, children: [{ id: 'k1', kind: 'cable', props: {}, children: [{ id: 's1', kind: 'socket', props: {}, children: [] }] }] };
  const noLoad: ElNode = { id: 'q2', kind: 'protection', props: { device: 'mcb', circuitName: 'Prises Salon' }, children: [{ id: 'k2', kind: 'cable', props: {}, children: [] }] };
  const bare: ElNode = { id: 'q3', kind: 'protection', props: { device: 'mcb' }, children: [] };
  const rcd: ElNode = { id: 'd1', kind: 'protection', props: { device: 'rcd', residualCurrent: 30 }, children: [] };
  const board: ElNode = { id: 'b1', kind: 'board', props: {}, children: [full, noLoad, bare, rcd] };
  return { ...p, roots: [board] };
}
const ids = (p: Project) => new Set([...walk(p.roots)].map((x) => x.node.id));

describe('circuits vides', () => {
  it('retire les disjoncteurs sans rien d’alimenté, garde les autres et le différentiel', () => {
    const p = base();
    expect(emptyCircuits(p).map((n) => n.id).sort()).toEqual(['q2', 'q3']);
    const left = ids(removeEmptyCircuits(p));
    for (const id of ['q1', 'k1', 's1', 'd1']) expect(left.has(id)).toBe(true);
    for (const id of ['q2', 'k2', 'q3']) expect(left.has(id)).toBe(false);
  });

  it('installation existante relevée : rien n’est retiré', () => {
    expect(emptyCircuits(base('existing'))).toEqual([]);
  });
});
