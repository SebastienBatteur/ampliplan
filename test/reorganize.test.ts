import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { createNode, emptyProject, findNode, walk } from '../src/model/tree';
import type { ElNode, PlanPage, Project, Pt } from '../src/model/types';
import { realBoards } from '../src/plan/roomWiring';
import { reorganize } from '../src/plan/reorganize';
import { rectPolygon } from '../src/plan/roomZone';
import { calcCircuit } from '../src/calc/electrical';

const t = (k: string, p?: Record<string, string | number>) => (k === 'wire.name.sockets' ? `Prises ${p?.room}` : k === 'wire.name.lighting' ? 'Éclairage' : k + (p ? ' ' + JSON.stringify(p) : ''));

/** Projet neuf : tableau posé en (0,0), pièces Salon (0–6 m), Chambre (6–10 m), Cuisine (10–14 m). */
function base(): Project {
  const p = emptyProject();
  p.meta.installationKind = 'new';
  const rooms = [
    { id: 'r1', name: 'Salon', polygon: rectPolygon({ x0: 0, y0: 0, x1: 6000, y1: 4000 }) },
    { id: 'r2', name: 'Chambre', polygon: rectPolygon({ x0: 6000, y0: 0, x1: 10000, y1: 4000 }) },
    { id: 'r3', name: 'Cuisine', polygon: rectPolygon({ x0: 10000, y0: 0, x1: 14000, y1: 4000 }) },
    { id: 'r4', name: 'SDB', type: 'bathroom' as const, polygon: rectPolygon({ x0: 0, y0: 4000, x1: 3000, y1: 7000 }) },
  ];
  const page: PlanPage = { ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [], rooms };
  const q: Project = { ...p, plan: { ...p.plan, pages: [page] } };
  place(q, mainBoard(q), { x: 100, y: 100 });
  return q;
}
const mainBoard = (p: Project) => realBoards(p)[0];
const group30 = (p: Project) => [...walk(p.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === '30 mA')!;
const place = (p: Project, n: ElNode, pos: Pt) => p.plan.pages[0].symbols.push({ nodeId: n.id, pos, rotation: 0 });

function addCircuit(p: Project, name: string, points: ElNode[], props: Record<string, unknown> = {}): ElNode {
  const cable = createNode('cable', { section: 2.5 });
  cable.children = points;
  const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, circuitName: name, ...props });
  prot.children = [cable];
  group30(p).children.push(prot);
  return prot;
}
/** Prises posées le long de y = 500, de x0 à x1. */
function sockets(p: Project, k: number, x0: number, x1: number, y = 500): ElNode[] {
  return Array.from({ length: k }, (_, i) => {
    const s = createNode('socket', { count: 1 });
    place(p, s, { x: Math.round(x0 + ((x1 - x0) * i) / Math.max(1, k - 1)), y });
    return s;
  });
}
const circuitsOf = (p: Project) => [...walk(p.roots)].map((x) => x.node).filter((n) => n.kind === 'protection' && n.props.device !== 'rcd');
const circuitWith = (p: Project, id: string) => circuitsOf(p).find((c) => [...walk(c.children)].some((x) => x.node.id === id))!;
const sameCircuit = (p: Project, a: string, b: string) => circuitWith(p, a).id === circuitWith(p, b).id;

describe('réorganisation des circuits d’après le plan', () => {
  it('prises regroupées par pièce et par proximité, 8 points au plus, disjoncteurs repris, vides retirés, renommés', () => {
    const p = base();
    // Comme dans la capture : « Prises Chambre » alimente surtout le salon, « Prises Salon » est vide
    const salon = sockets(p, 5, 500, 5500);
    const chambre = sockets(p, 3, 6500, 9500);
    const cuisine = sockets(p, 4, 10500, 13500);
    const b = addCircuit(p, 'Prises Chambre', [salon[0], chambre[0], salon[1], cuisine[0], salon[2], chambre[1], salon[3], salon[4]]);
    const c = addCircuit(p, 'Prises Cuisine', [cuisine[1], chambre[2], cuisine[2], cuisine[3]]);
    const empty = addCircuit(p, 'Prises Salon', []);
    const r = reorganize(p, mainBoard(p).id, t);
    expect(r.changed).toBe(true);
    const out = r.project;
    // Chaque pièce sur un seul circuit, aucune au-delà de 8 points
    for (const room of [salon, chambre, cuisine]) for (const s of room) expect(sameCircuit(out, s.id, room[0].id)).toBe(true);
    for (const q of circuitsOf(out)) expect([...walk(q.children)].filter((x) => x.node.kind === 'socket').length).toBeLessThanOrEqual(8);
    expect(checkProject(out).filter((f) => f.ruleId === 'R-SOCKET-MAX')).toEqual([]);
    // Disjoncteurs existants repris (pas de nouveau), le vide retiré
    const ids = new Set(circuitsOf(out).map((q) => q.id));
    expect(ids.has(b.id) && ids.has(c.id)).toBe(true);
    expect(ids.has(empty.id)).toBe(false);
    expect(r.notes).toContainEqual({ code: 'removed', names: ['Prises Salon'] });
    // Noms d'après les pièces desservies
    expect(circuitsOf(out).map((q) => q.props.circuitName).sort()).toEqual(expect.arrayContaining([expect.stringContaining('Salon'), expect.stringContaining('Cuisine')]));
    // Ordre de pose : du tableau vers le plus loin
    const salonCircuit = circuitWith(out, salon[0].id);
    const order = salonCircuit.children[0].children.filter((n) => salon.some((s) => s.id === n.id)).map((n) => n.id);
    expect(order).toEqual(salon.map((s) => s.id));
    // Moins de câble qu'avant
    expect(r.after.lengthM).toBeLessThan(r.before.lengthM);
  });

  it('chute de tension : un circuit de prises trop long est partagé (5 %, au calibre)', () => {
    const p = base();
    // 8 prises entre 14 et 24 m du tableau : un seul circuit dépasserait 5 % en 2,5 mm² / 20 A
    const far = sockets(p, 8, 14000, 24000);
    addCircuit(p, 'Prises atelier', far);
    const r = reorganize(p, mainBoard(p).id, t);
    const used = new Set(far.map((s) => circuitWith(r.project, s.id).id));
    expect(used.size).toBeGreaterThan(1);
    for (const id of used) {
      const q = findNode(r.project.roots, id)!;
      const c = calcCircuit(q, r.project);
      expect(c.checkDropPct!).toBeLessThanOrEqual(5);
    }
    expect(r.before.overDrop).toBe(1);
    expect(r.after.overDrop).toBe(0);
  });

  it('éclairage : un circuit par étage ; la limite de chute seulement sur demande', () => {
    const p = base();
    const sw = Array.from({ length: 6 }, (_, i) => {
      const s = createNode('switch');
      const l = createNode('light');
      s.children = [l];
      place(p, s, { x: 1000 + i * 2500, y: 3500 });
      place(p, l, { x: 1000 + i * 2500, y: 2000 });
      return s;
    });
    const lit = addCircuit(p, 'Éclairage', sw, { ratedCurrent: 16 });
    lit.children[0].props.section = 1.5;
    const plain = reorganize(p, mainBoard(p).id, t);
    expect(new Set(sw.map((s) => circuitWith(plain.project, s.id).id)).size).toBe(1);
    const strict = reorganize(p, mainBoard(p).id, t, { lightingDrop: true });
    expect(new Set(sw.map((s) => circuitWith(strict.project, s.id).id)).size).toBeGreaterThan(1);
  });

  it('local humide : ses prises sur un circuit à elles ; appareil qui demande un circuit dédié : le sien', () => {
    const p = base();
    const sdb = sockets(p, 1, 1500, 1500, 5500);
    const salon = sockets(p, 2, 500, 3000);
    const wm = createNode('socket', { count: 1 });
    wm.children = [createNode('appliance', { applianceType: 'washingMachine' })];
    place(p, wm, { x: 2000, y: 1000 });
    addCircuit(p, 'Prises', [...salon, ...sdb, wm]);
    const r = reorganize(p, mainBoard(p).id, t);
    expect(sameCircuit(r.project, sdb[0].id, salon[0].id)).toBe(false);
    const wmCircuit = circuitWith(r.project, wm.id);
    expect([...walk(wmCircuit.children)].filter((x) => x.node.kind === 'socket')).toHaveLength(1);
    expect(r.circuits.find((c) => c.id === wmCircuit.id)?.status).toBe('new');
  });

  it('réseau triphasé : phases équilibrées sur les puissances connues, inconnues réparties en nombre', () => {
    const p = base();
    p.meta.supply = '3N x 400V ~ 50Hz';
    // Différentiel 30 mA tétrapolaire : chaque circuit peut aller sur sa phase
    const rcd = [...walk(p.roots)].map((x) => x.node).find((n) => n.props.residualCurrent === 30)!;
    rcd.props.poles = '4P';
    const powers = [3000, 2500, 2000, 1000];
    powers.forEach((w, i) => {
      const a = createNode('appliance', { applianceType: 'other', power: w });
      place(p, a, { x: 500 + i * 1000, y: 3000 });
      addCircuit(p, 'App ' + i, [a]);
    });
    const r = reorganize(p, mainBoard(p).id, t);
    const phases = circuitsOf(r.project).map((c) => c.props.phase);
    expect(phases.every((x) => ['L1', 'L2', 'L3'].includes(String(x)))).toBe(true);
    // Les deux plus puissants sur deux phases différentes
    const ph = (w: number) => circuitsOf(r.project).find((c) => [...walk(c.children)].some((x) => x.node.props.power === w))!.props.phase;
    expect(ph(3000)).not.toBe(ph(2500));
    expect(r.after.imbalancePct).toBeDefined();
  });

  it('triphasé, un seul 30 mA : 30 mA ajoutés, circuits passés dessous « déplacés », résumé des 30 mA', () => {
    const p = base();
    p.meta.supply = '3N x 400V ~ 50Hz';
    // Coffret de taille non renseignée : la place n'est pas vérifiée
    delete mainBoard(p).props.rows;
    delete mainBoard(p).props.modulesPerRow;
    const names = ['A', 'B', 'C', 'D', 'E', 'F'];
    names.forEach((n, i) => {
      const a = createNode('appliance', { applianceType: 'dishwasher' });
      place(p, a, { x: 500 + i * 1500, y: 3000 });
      addCircuit(p, n, [a]);
    });
    const r = reorganize(p, mainBoard(p).id, t);
    expect(r.before.rcds30).toBe(1);
    expect(r.after.rcds30).toBe(3);
    expect(r.changed).toBe(true);
    expect(r.circuits.filter((c) => c.status === 'moved').length).toBeGreaterThan(0);
    expect(r.circuits.every((c) => c.status === 'moved' || c.status === 'kept')).toBe(true);
    expect(new Set(r.circuits.map((c) => c.phase))).toEqual(new Set(['L1', 'L2', 'L3']));
  });

  it('monophasé, réserve d’une place : un 30 mA ajouté ; « déplacé » d’après le 30 mA seul, sans phase', () => {
    const p = base();
    delete mainBoard(p).props.rows;
    delete mainBoard(p).props.modulesPerRow;
    const ids = Array.from({ length: 8 }, (_, i) => {
      const a = createNode('appliance', { applianceType: 'dishwasher' });
      place(p, a, { x: 500 + i * 1000, y: 3000 });
      return addCircuit(p, 'C' + i, [a]).id;
    });
    const r = reorganize(p, mainBoard(p).id, t, { reserve: 1 });
    expect(r.after.rcds30).toBe(2);
    const rcdOf = (id: string) => [...walk(r.project.roots)].map((x) => x.node).find((n) => n.props.residualCurrent === 30 && [...walk(n.children)].some((x) => x.node.id === id))!.id;
    const first = rcdOf(ids[0]);
    for (const c of r.circuits.filter((x) => ids.includes(x.id))) {
      expect(c.phase).toBeUndefined();
      expect(c.status).toBe(rcdOf(c.id) === first ? 'kept' : 'moved');
    }
    expect(r.circuits.filter((c) => c.status === 'moved')).toHaveLength(4);
  });

  it('partie existante relevée et points non posés : rien ne bouge', () => {
    const p = base();
    p.meta.installationKind = 'existing';
    const s = sockets(p, 3, 500, 5500);
    const q = addCircuit(p, 'Prises', [s[2], s[0], s[1]]);
    const r = reorganize(p, mainBoard(p).id, t);
    expect(r.changed).toBe(false);
    expect(r.notes).toContainEqual({ code: 'survey', count: 1 });
    const loose = base();
    const placed = sockets(loose, 1, 500, 500);
    const unplaced = createNode('socket');
    const q2 = addCircuit(loose, 'Prises', [unplaced, ...placed]);
    const r2 = reorganize(loose, mainBoard(loose).id, t);
    expect(circuitWith(r2.project, unplaced.id).id).toBe(q2.id);
    expect(r2.notes).toContainEqual({ code: 'notPlaced', count: 1 });
    void q;
  });

  it('tableau pas posé sur le plan : pas un circuit par pièce, les pièces restent entières', () => {
    const p = base();
    p.plan.pages[0].symbols = [];
    const salon = sockets(p, 3, 500, 5500);
    const chambre = sockets(p, 2, 6500, 9500);
    const cuisine = sockets(p, 2, 10500, 13500);
    const sw = [1000, 7000, 11000].map((x) => {
      const s = createNode('switch');
      s.children = [createNode('light')];
      place(p, s, { x, y: 3500 });
      return s;
    });
    addCircuit(p, 'Prises', [salon[0], chambre[0], cuisine[0], salon[1], chambre[1], cuisine[1], salon[2]]);
    addCircuit(p, 'Éclairage', sw, { ratedCurrent: 16 });
    const r = reorganize(p, mainBoard(p).id, t);
    expect(r.notes).toContainEqual({ code: 'noBoard' });
    expect(new Set(sw.map((s) => circuitWith(r.project, s.id).id)).size).toBe(1);
    expect(new Set([...salon, ...chambre, ...cuisine].map((s) => circuitWith(r.project, s.id).id)).size).toBe(1);
    expect(r.after.circuits).toBe(r.before.circuits);
  });

  it('une pièce n’est partagée entre deux circuits que si elle ne tient pas dans un seul', () => {
    const p = base();
    const salon = sockets(p, 5, 500, 5500);
    const chambre = sockets(p, 4, 6500, 9500);
    addCircuit(p, 'Prises', [...salon.slice(0, 4), ...chambre.slice(0, 4)]);
    addCircuit(p, 'Prises 2', [salon[4]]);
    const r = reorganize(p, mainBoard(p).id, t);
    for (const room of [salon, chambre]) expect(new Set(room.map((s) => circuitWith(r.project, s.id).id)).size).toBe(1);
  });
});
