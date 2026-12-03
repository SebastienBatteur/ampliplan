import { describe, expect, it } from 'vitest';
import { emptyProject, findParent, walk } from '../src/model/tree';
import type { ElNode, PlanPage, Project } from '../src/model/types';
import { copyItem, copyNode, pasteClip } from '../src/plan/planClipboard';

function base(): Project {
  const p = emptyProject();
  const socket: ElNode = { id: 's1', kind: 'socket', props: { count: 1 }, children: [] };
  const cable: ElNode = { id: 'c1', kind: 'cable', props: {}, children: [socket] };
  const page: PlanPage = {
    ...p.plan.pages[0],
    walls: [{ a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } } as PlanPage['walls'][number]],
    labels: [{ id: 'l1', text: 'A', pos: { x: 10, y: 10 } } as PlanPage['labels'][number]],
    symbols: [{ nodeId: 's1', pos: { x: 100, y: 200 }, rotation: 0 }],
    rooms: [{ id: 'r1', name: 'Salon', polygon: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }], equipment: { items: [], furniture: [], created: [] } }],
  };
  return { ...p, loose: [cable], plan: { ...p.plan, pages: [page] } };
}
const ids = (p: Project) => [...walk(p.roots), ...walk(p.loose)].map((x) => x.node.id);

describe('presse-papiers du plan', () => {
  it('colle un élément posé dans le même circuit, avec un nouvel identifiant et son symbole déplacé', () => {
    const p = base();
    const c = copyNode(p, 0, 's1')!;
    const r = pasteClip(p, 0, c, { x: 600, y: 700 });
    expect(r.nodeId).toBeDefined();
    expect(r.nodeId).not.toBe('s1');
    expect(ids(r.project)).toContain('s1');
    expect(findParent(r.project.loose, r.nodeId!)?.id).toBe('c1');
    expect(r.project.plan.pages[0].symbols.find((s) => s.nodeId === r.nodeId)?.pos).toEqual({ x: 600, y: 700 });
  });

  it('élément non posé sur la page : rien à copier', () => {
    expect(copyNode(base(), 0, 'c1')).toBeNull();
  });

  it('colle un mur et un texte déplacés, le texte avec un nouvel identifiant', () => {
    const p = base();
    const w = pasteClip(p, 0, copyItem(p.plan.pages[0], 'wall', 0)!, { x: 500, y: 100 });
    expect(w.item).toEqual({ type: 'wall', index: 1 });
    expect(w.project.plan.pages[0].walls[1]).toMatchObject({ a: { x: 0, y: 100 }, b: { x: 1000, y: 100 } });
    const l = pasteClip(p, 0, copyItem(p.plan.pages[0], 'label', 0)!, { x: 20, y: 30 });
    expect(l.project.plan.pages[0].labels[1]).toMatchObject({ text: 'A', pos: { x: 20, y: 30 } });
    expect(l.project.plan.pages[0].labels[1].id).not.toBe('l1');
  });

  it('la copie d’une pièce ne reprend pas son équipement', () => {
    const p = base();
    const r = pasteClip(p, 0, copyItem(p.plan.pages[0], 'room', 0)!, { x: 250, y: 50 });
    const room = r.project.plan.pages[0].rooms![1];
    expect(room.id).not.toBe('r1');
    expect(room.equipment).toBeUndefined();
    expect(room.polygon[0]).toEqual({ x: 200, y: 0 });
  });
});
