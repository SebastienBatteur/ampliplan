import { describe, expect, it } from 'vitest';
import { emptyProject, walk } from '../src/model/tree';
import type { PlanPage, Project, Room } from '../src/model/types';
import { equipRoomShape } from '../src/plan/roomKit';
import { liveFurniture, liveKeys, recordEquipment, removeEquipment, snapshotIds } from '../src/plan/roomEquipment';
import { applyWiring, planWiring, proposeWiring, realBoards } from '../src/plan/roomWiring';
import { rectPolygon } from '../src/plan/roomZone';
import { migrateProject } from '../src/model/migrate';

const t = (k: string) => k;
const polygon = rectPolygon({ x0: 100, y0: 100, x1: 3900, y1: 2900 });

function base(): Project {
  const p = emptyProject();
  p.meta.installationKind = 'new';
  const room: Room = { id: 'r1', name: 'Chambre 1', type: 'bedroom', polygon };
  const page: PlanPage = { ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [], rooms: [room] };
  return { ...p, plan: { ...p.plan, pages: [page] } };
}
const ids = (p: Project) => new Set([...walk(p.roots), ...walk(p.loose)].map((x) => x.node.id));
const roomOf = (p: Project) => p.plan.pages[0].rooms![0];

/** Équipe la pièce comme le panneau : ajout, raccordement proposé, équipement retenu sur la pièce. */
function equip(p: Project, items?: string[]): Project {
  const room = roomOf(p);
  const before = snapshotIds(p, 0);
  const input = { id: room.id, name: room.name, type: room.type!, polygon: room.polygon, equipment: room.equipment };
  const r = equipRoomShape(p, 0, input, { items, furniture: true });
  const board = realBoards(r.project)[0].id;
  const ctx = { name: room.name, wet: false };
  const out = applyWiring(r.project, planWiring(r.project, board, r.added, proposeWiring(r.project, board, r.added, ctx), ctx, t));
  const equipment = recordEquipment(room.equipment, before, out, 0, r.added);
  return { ...out, plan: { ...out.plan, pages: [{ ...out.plan.pages[0], rooms: [{ ...room, equipment }] }] } };
}

describe('pièce : équipement retenu, enregistré et retiré avec elle', () => {
  it('retient les éléments, les meubles et les circuits créés ; relu depuis le fichier', () => {
    const p = equip(base());
    const eq = roomOf(p).equipment!;
    expect([...liveKeys(p, eq)].sort()).toEqual(['bedside', 'lightSwitch', 'socket']);
    expect(liveFurniture(p, 0, eq)).toBe(true);
    expect(eq.created.length).toBeGreaterThan(0); // éclairage et prises : nouveaux circuits
    const back = migrateProject(JSON.parse(JSON.stringify(p))).project;
    expect(roomOf(back).equipment).toEqual(eq);
  });

  it('décocher : retiré s’il est encore dans la pièce, avec son circuit s’il est vide', () => {
    const p = equip(base());
    const eq = roomOf(p).equipment!;
    const before = ids(p);
    const r = removeEquipment(p, 0, roomOf(p), new Set(['bedside', 'socket']), false);
    expect([...liveKeys(r.project, r.equipment)]).toEqual(['lightSwitch']);
    // Les prises et leur circuit créé sont partis ; l'éclairage reste
    const gone = [...before].filter((id) => !ids(r.project).has(id));
    for (const it of eq.items.filter((i) => i.key !== 'lightSwitch')) for (const id of it.nodes) expect(gone).toContain(id);
    expect(r.project.plan.pages[0].symbols.every((s) => ids(r.project).has(s.nodeId))).toBe(true);
    expect(liveFurniture(r.project, 0, r.equipment)).toBe(true);
    // Recoché ensuite : rajouté
    const again = equip({ ...r.project, plan: { ...r.project.plan, pages: [{ ...r.project.plan.pages[0], rooms: [{ ...roomOf(p), equipment: r.equipment }] }] } }, ['socket']);
    expect([...liveKeys(again, roomOf(again).equipment)].sort()).toEqual(['lightSwitch', 'socket']);
  });

  it('suppression de la pièce : tout ce qui est encore dedans part ; un élément déplacé hors de la pièce reste', () => {
    const p0 = equip(base());
    const eq = roomOf(p0).equipment!;
    const moved = eq.items.find((i) => i.key === 'socket')!.nodes[0];
    const page = p0.plan.pages[0];
    const p: Project = { ...p0, plan: { ...p0.plan, pages: [{ ...page, symbols: page.symbols.map((s) => (s.nodeId === moved ? { ...s, pos: { x: 9000, y: 9000 } } : s)) }] } };
    const r = removeEquipment(p, 0, roomOf(p), 'all', true);
    const left = ids(r.project);
    expect(left.has(moved)).toBe(true);
    for (const it of eq.items) for (const id of it.nodes) if (id !== moved) expect(left.has(id)).toBe(false);
    expect(r.project.plan.pages[0].furniture).toEqual([]);
    // Le circuit de prises garde l'élément déplacé : il n'est pas retiré ; celui de l'éclairage, vide, l'est
    expect(r.equipment!.created.length).toBeGreaterThan(0);
    expect(r.equipment!.created.length).toBeLessThan(eq.created.length);
  });

  it('élément ajouté à la main dans un circuit créé : le circuit reste', () => {
    const p = equip(base());
    const eq = roomOf(p).equipment!;
    const cable = [...walk(p.roots)].map((x) => x.node).find((n) => eq.created.includes(n.id) && n.kind === 'cable')!;
    cable.children.push({ id: 'mine', kind: 'socket', props: { count: 1 }, children: [] });
    const r = removeEquipment(p, 0, roomOf(p), 'all', true);
    expect(ids(r.project).has('mine')).toBe(true);
    expect(ids(r.project).has(cable.id)).toBe(true);
  });

  it('luminaire sorti de la pièce, interrupteur resté dedans : le luminaire reste, non raccordé', () => {
    const p0 = equip(base());
    const sw = [...walk(p0.loose), ...walk(p0.roots)].map((x) => x.node).find((n) => n.kind === 'switch')!;
    const light = sw.children.find((c) => c.kind === 'light')!;
    const page = p0.plan.pages[0];
    const p: Project = { ...p0, plan: { ...p0.plan, pages: [{ ...page, symbols: page.symbols.map((s) => (s.nodeId === light.id ? { ...s, pos: { x: 9000, y: 9000 } } : s)) }] } };
    const r = removeEquipment(p, 0, roomOf(p), 'all', true);
    expect(ids(r.project).has(sw.id)).toBe(false);
    expect(r.project.loose.some((n) => n.id === light.id)).toBe(true);
    expect(r.project.plan.pages[0].symbols.some((s) => s.nodeId === light.id)).toBe(true);
  });
});
