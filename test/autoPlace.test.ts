import { describe, expect, it } from 'vitest';
import { emptyProject } from '../src/model/tree';
import type { ElNode, PlanPage, Project, Pt } from '../src/model/types';
import { autoPlace } from '../src/plan/autoPlace';

const sock = (id: string): ElNode => ({ id, kind: 'socket', props: { count: 1 }, children: [] });
function base(n1: number, n2 = 2): { p: Project; page: PlanPage } {
  const p = emptyProject();
  const c1: ElNode = { id: 'k1', kind: 'cable', props: {}, children: Array.from({ length: n1 }, (_, i) => sock('a' + i)) };
  const c2: ElNode = { id: 'k2', kind: 'cable', props: {}, children: Array.from({ length: n2 }, (_, i) => sock('b' + i)) };
  const roots: ElNode[] = [{ id: 'q1', kind: 'protection', props: {}, children: [c1] }, { id: 'q2', kind: 'protection', props: {}, children: [c2] }];
  const symbols: PlanPage['symbols'] = [];
  // Circuit 1 : prises en ligne y = 0, tous les 1000 ; circuit 2 : y = 5000
  for (let i = 0; i < n1; i++) symbols.push({ nodeId: 'a' + i, pos: { x: i * 1000, y: 0 }, rotation: 0 });
  for (let i = 0; i < n2; i++) symbols.push({ nodeId: 'b' + i, pos: { x: i * 1000, y: 5000 }, rotation: 0 });
  const page = { ...p.plan.pages[0], symbols };
  return { p: { ...p, roots, plan: { ...p.plan, pages: [page] } }, page };
}
const all = new Set(['k1', 'k2']);
const at = (x: number, y: number): Pt => ({ x, y });

describe('ajout automatique sur le plan', () => {
  it('circuit de la prise la plus proche, inséré entre ses deux voisines', () => {
    const { p, page } = base(3);
    expect(autoPlace(p, page, 'socket', at(1500, 200), all)).toEqual({ parentId: 'k1', index: 2 });
    expect(autoPlace(p, page, 'socket', at(500, 200), all)).toEqual({ parentId: 'k1', index: 1 });
    expect(autoPlace(p, page, 'socket', at(2600, 0), all)).toEqual({ parentId: 'k1', index: 3 });
    expect(autoPlace(p, page, 'socket', at(0, 4800), all)?.parentId).toBe('k2');
  });

  it('circuit déjà à 8 prises : le suivant plus proche', () => {
    const { p, page } = base(8);
    expect(autoPlace(p, page, 'socket', at(0, 100), all)?.parentId).toBe('k2');
  });

  it('aucun élément de cette sorte posé : pas de choix automatique', () => {
    const { p, page } = base(2);
    expect(autoPlace(p, page, 'light', at(0, 0), all)).toBeNull();
  });
});
