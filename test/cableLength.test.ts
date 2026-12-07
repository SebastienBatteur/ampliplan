import { describe, expect, it } from 'vitest';
import { autoWires, estimateCableLengths } from '../src/calc/cableLength';
import { createNode, walk, emptyPage, emptyProject, findNode } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { syncProject } from '../src/model/sync';
import { calcCircuit } from '../src/calc/electrical';
import { useStore } from '../src/store';

/** Tableau posé en (0,0) ; circuit A : prise en (3000,0), interrupteur en (3000,2000) → point lumineux en (5000,2000). */
function sample(length?: number, estimated?: boolean): { p: Project; cable: ElNode } {
  const p = emptyProject();
  const board = p.roots[0].children[0].children[0].children[0];
  const light = createNode('light');
  const sw = createNode('switch');
  sw.children = [light];
  const socket = createNode('socket');
  const cable = createNode('cable', length ? { length, ...(estimated ? { lengthEstimated: true } : {}) } : {});
  cable.children = [socket, sw];
  const mcb = createNode('protection', { device: 'mcb' });
  mcb.children = [cable];
  board.children.push(mcb);
  const page = { ...emptyPage('Rez'), symbols: [board, socket, sw, light].map((n, i) => ({ nodeId: n.id, pos: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2000 }, { x: 5000, y: 2000 }][i], rotation: 0 })) };
  return { p: { ...p, plan: { ...p.plan, pages: [page] } }, cable };
}

describe('longueur des câbles estimée d’après le plan', () => {
  it('trajet du tableau aux points, à angles droits, montées et descentes, marge ; marquée « estimée »', () => {
    const { p, cable } = sample();
    const r = estimateCableLengths(p);
    expect(r.estimated).toBe(1);
    // Horizontal : 3 + 2 + 2 m ; vertical : tableau 1,5 + prise basse 2 × 0,25 + interrupteur à hauteur de main 2 × 1,3
    // (plafond 2,40 m supposé, interrupteur 1,10 m) + point lumineux au plafond 0,3 ; × 1,1
    const expected = Math.ceil(((3000 + 2000 + 2000 + 1500 + 500 + 2600 + 300) * 1.1) / 1000);
    expect(findNode(r.project.roots, cable.id)!.props).toMatchObject({ length: expected, lengthEstimated: true });
  });

  it('trajet jusqu’au point le plus éloigné : pour la chute de tension, sans le retour de l’interrupteur sur la ligne', () => {
    const { p, cable } = sample();
    const props = findNode(estimateCableLengths(p).project.roots, cable.id)!.props;
    // Tableau 1,5 → prise 3 + 0,25 (descente) ; remontée 0,25 ; → interrupteur 2 + 1,3 ; remontée commutée 1,3 ;
    // → point lumineux 2 + 0,15 = 11,75 m ; × 1,1 → 13 m (tout le câble : 14 m)
    expect(props).toMatchObject({ length: 14, farthestLength: Math.ceil((11750 * 1.1) / 1000) });
  });

  it('hauteur sous plafond de la pièce où le point est posé (2,40 m supposés sinon)', () => {
    const { p, cable } = sample();
    const room = { id: 'r', name: 'Séjour', polygon: [{ x: -100, y: -100 }, { x: 6000, y: -100 }, { x: 6000, y: 3000 }, { x: -100, y: 3000 }], ceilingHeight: 3000 };
    const q = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], rooms: [room] }] } };
    // Interrupteur : 2 × (3,00 − 1,10) = 3,8 m au lieu de 2,6
    expect(findNode(estimateCableLengths(q).project.roots, cable.id)!.props.length).toBe(Math.ceil(((3000 + 2000 + 2000 + 1500 + 500 + 3800 + 300) * 1.1) / 1000));
  });

  it('points d’un même départ du plus proche au suivant, pas dans l’ordre du schéma', () => {
    const p = emptyProject();
    const board = p.roots[0].children[0].children[0].children[0];
    const far = createNode('socket');
    const near = createNode('socket');
    const cable = createNode('cable');
    cable.children = [far, near]; // ordre du schéma : la plus loin d'abord
    const mcb = createNode('protection', { device: 'mcb' });
    mcb.children = [cable];
    board.children.push(mcb);
    const at = [
      { id: board.id, pos: { x: 0, y: 0 } },
      { id: far.id, pos: { x: 10000, y: 0 } },
      { id: near.id, pos: { x: 2000, y: 0 } },
    ];
    const page = { ...emptyPage('Rez'), symbols: at.map((x) => ({ nodeId: x.id, pos: x.pos, rotation: 0 })) };
    const r = estimateCableLengths({ ...p, plan: { ...p.plan, pages: [page] } });
    // Tableau → prise proche (2 m) → prise loin (8 m), et non 10 + 8 m ; descentes 2 × 0,5 m
    expect(findNode(r.project.roots, cable.id)!.props.length).toBe(Math.ceil(((1500 + 2000 + 500 + 8000 + 500) * 1.1) / 1000));
  });

  it('point le plus éloigné : par la boîte la plus proche, sans faire le tour des autres points', () => {
    // Tableau au centre ; trois lampes au plafond : 1 m à l'est, 2 m au sud, 7 m au nord (comme l'éclairage d'un garage)
    const p = emptyProject();
    const board = p.roots[0].children[0].children[0].children[0];
    const lamps = [createNode('light'), createNode('light'), createNode('light')];
    const cable = createNode('cable');
    cable.children = lamps;
    const mcb = createNode('protection', { device: 'mcb' });
    mcb.children = [cable];
    board.children.push(mcb);
    const at = [
      { id: board.id, pos: { x: 0, y: 0 } },
      { id: lamps[0].id, pos: { x: 1000, y: 0 } },
      { id: lamps[1].id, pos: { x: 1000, y: 2000 } },
      { id: lamps[2].id, pos: { x: 0, y: -7000 } },
    ];
    const page = { ...emptyPage('Rez'), symbols: at.map((x) => ({ nodeId: x.id, pos: x.pos, rotation: 0 })) };
    const props = findNode(estimateCableLengths({ ...p, plan: { ...p.plan, pages: [page] } }).project.roots, cable.id)!.props;
    // Enchaînement (longueur totale) : 1 + 2 + 10 m, raccordements 3 × 0,3 m ; point le plus loin : tableau → lampe du
    // nord, 7 m + 0,15 m, et non le tour par les deux autres (1 + 2 + 10 m)
    expect(props.length).toBe(Math.ceil(((1500 + 1000 + 2000 + 10000 + 900) * 1.1) / 1000));
    expect(props.farthestLength).toBe(Math.ceil(((1500 + 7000 + 150) * 1.1) / 1000));
  });

  it('calcul : trajet le plus éloigné pour une longueur estimée, longueur saisie sinon', () => {
    const mk = (props: Record<string, number | boolean>) => {
      const cable = createNode('cable', { section: 2.5, ...props });
      cable.children = [createNode('socket')];
      const mcb = createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C' });
      mcb.children = [cable];
      const p = emptyProject();
      p.roots[0].children[0].children[0].children[0].children.push(mcb);
      return calcCircuit(mcb, p).length;
    };
    expect(mk({ length: 40, lengthEstimated: true, farthestLength: 20 })).toBe(20);
    expect(mk({ length: 40, farthestLength: 20 })).toBe(40);
    expect(mk({ length: 40, lengthEstimated: true })).toBe(40);
  });

  it('circuit dans le groupe « 30 mA » (sans place sur le plan) : le trajet part du tableau posé', () => {
    const { p, cable } = sample();
    const main = p.roots[0].children[0].children[0].children[0];
    const mcb = main.children.pop()!;
    const group = [...walk(main.children)].map((x) => x.node).find((n) => n.kind === 'board')!;
    group.children.push(mcb);
    const r = estimateCableLengths(p);
    expect(r.noBoard).toBe(0);
    expect(findNode(r.project.roots, cable.id)!.props.length).toBe(Math.ceil(((3000 + 2000 + 2000 + 1500 + 500 + 2600 + 300) * 1.1) / 1000));
  });

  it('tableau rangé dans la colonne « à placer », hors des murs : pas un départ, signalé', () => {
    const { p } = sample();
    const page = p.plan.pages[0];
    const board = p.roots[0].children[0].children[0].children[0];
    const walls = [{ a: { x: 1000, y: -500 }, b: { x: 6000, y: -500 }, thickness: 200 }, { a: { x: 6000, y: -500 }, b: { x: 6000, y: 3000 }, thickness: 200 }];
    const out = { ...p, plan: { ...p.plan, pages: [{ ...page, walls, symbols: page.symbols.map((s) => (s.nodeId === board.id ? { ...s, pos: { x: -900, y: 0 } } : s)) }] } };
    expect(estimateCableLengths(out).noBoard).toBe(1);
  });

  it('un tracé dessiné entre deux points est suivi au lieu du trajet à angles droits', () => {
    const { p, cable } = sample();
    const sw = cable.children[1];
    const light = sw.children[0];
    // Interrupteur (3000,2000) → point lumineux (5000,2000) par (4000,4000) : 2 × √(1000² + 2000²) au lieu de 2000
    const pages = [{ ...p.plan.pages[0], wires: [{ a: light.id, b: sw.id, pts: [{ x: 4000, y: 4000 }] }] }];
    const r = estimateCableLengths({ ...p, plan: { ...p.plan, pages } });
    expect(r.traced).toBe(1);
    const expected = Math.ceil(((3000 + 2000 + 2 * Math.hypot(1000, 2000) + 1500 + 500 + 2600 + 300) * 1.1) / 1000);
    expect(findNode(r.project.roots, cable.id)!.props.length).toBe(expected);
  });

  it('tracés créés d’après l’unifilaire : tableau → prise → interrupteur → point lumineux, à angles droits ; même longueur', () => {
    const { p, cable } = sample();
    const r = autoWires(p);
    expect(r.added).toBe(3);
    const w = r.project.plan.pages[0].wires!;
    const [socket, sw] = cable.children;
    expect(w.map((x) => [x.a, x.b])).toEqual([
      [p.plan.pages[0].symbols[0].nodeId, socket.id],
      [socket.id, sw.id],
      [sw.id, sw.children[0].id],
    ]);
    expect(w.every((x) => x.auto && x.pts.length === 0)).toBe(true); // points alignés : pas de coude
    expect(findNode(estimateCableLengths(r.project).project.roots, cable.id)!.props.length).toBe(findNode(estimateCableLengths(p).project.roots, cable.id)!.props.length);
    // Câble déjà tracé (Condui) : pas touché
    expect(autoWires(r.project).added).toBe(0);
  });

  it('une longueur saisie n’est jamais remplacée ; une estimation est mise à jour', () => {
    const typed = sample(42);
    expect(estimateCableLengths(typed.p).estimated).toBe(0);
    const est = sample(42, true);
    const r = estimateCableLengths(est.p);
    expect(r.estimated).toBe(1);
    expect(findNode(r.project.roots, est.cable.id)!.props.length).not.toBe(42);
    // Longueur saisie ensuite à la main : plus une estimation, le trajet estimé est oublié
    useStore.getState().loadProject(r.project, 'x.json');
    useStore.getState().setProps(est.cable.id, { length: 30 });
    const after = findNode(useStore.getState().project.roots, est.cable.id)!.props;
    expect(after).toMatchObject({ length: 30 });
    expect(after.lengthEstimated).toBeUndefined();
    expect(after.farthestLength).toBeUndefined();
  });

  it('points pas encore posés : pas d’estimation, signalé', () => {
    const { p } = sample();
    const r = estimateCableLengths({ ...p, plan: { ...p.plan, pages: [emptyPage('Rez')] } });
    expect(r).toMatchObject({ estimated: 0, notPlaced: 1 });
  });

  it('« Mettre à jour » estime les longueurs et le dit', () => {
    const { p, cable } = sample();
    const r = syncProject(p, { today: '2026-11-26', revisionText: (l) => l, firstRevisionText: 'v1' });
    expect(r.report.cablesEstimated).toBe(1);
    expect(findNode(r.project.roots, cable.id)!.props.lengthEstimated).toBe(true);
  });
});
