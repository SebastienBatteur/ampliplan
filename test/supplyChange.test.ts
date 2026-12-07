/** Changement de réseau : interrupteur général, phases, 30 mA ajoutés (réserve, place dans le coffret), incompatibles. */
import { describe, expect, it } from 'vitest';
import { createNode, emptyProject, findNode, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { applySupplyChange, incompatibilities, mainSwitch, phaseCounts, planSupplyChange, supplyKind } from '../src/plan/supplyChange';
import { singlePhasePoles } from '../src/model/contextProps';
import { calcCircuit } from '../src/calc/electrical';
import { spreadPhases } from '../src/calc/phaseSpread';
import { regroupNeed } from '../src/plan/rcdGroups';
import { realBoards } from '../src/plan/roomWiring';

const circuit = (name: string, poles = '2P') => {
  const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, poles, circuitName: name });
  const cable = createNode('cable', { section: 2.5 });
  cable.children.push(createNode('socket', { count: 1 }));
  prot.children.push(cable);
  return prot;
};

/** Tableau principal : un 30 mA de `a` circuits, un second de `b` (phases données), une cuisinière 3P+N. */
function sample(a = 7, b = 4, phases: [string?, string?] = ['L1', 'L3']): Project {
  const p = emptyProject();
  const board = realBoards(p)[0];
  const rcd1 = board.children.find((c) => c.kind === 'protection')!;
  if (phases[0]) rcd1.props.phase = phases[0];
  for (let i = 0; i < a; i++) rcd1.children[0].children.push(circuit('A' + i));
  const rcd2 = createNode('protection', { device: 'rcd', ratedCurrent: 40, residualCurrent: 30, poles: '2P', rcdType: 'A', ...(phases[1] ? { phase: phases[1] } : {}) });
  const g2 = createNode('board', { name: '30 mA' });
  for (let i = 0; i < b; i++) g2.children.push(circuit('B' + i));
  rcd2.children.push(g2);
  board.children.splice(1, 0, rcd2);
  board.children.push(circuit('Cuisinière', '3P+N'));
  // Coffret de taille non renseignée (fichier importé) : la place n'est pas vérifiée
  delete board.props.rows;
  delete board.props.modulesPerRow;
  return p;
}

const rcd30s = (p: Project) => [...walk(p.roots)].map((x) => x.node).filter((n) => n.kind === 'protection' && n.props.device === 'rcd' && n.props.residualCurrent === 30);
const sizes = (p: Project) => rcd30s(p).map((r) => [...walk(r.children)].filter((x) => x.node.kind === 'protection').length);

describe('changement de réseau', () => {
  it('monophasé avec neutre (1N × 230 V) : monophasé, circuits 1P+N, général 1P+N depuis un triphasé, 230 V', () => {
    expect(supplyKind('1N x 230V ~ 50Hz')).toBe('mono');
    expect(singlePhasePoles('1N x 230V ~ 50Hz')).toBe('1P+N');
    expect(singlePhasePoles('2 x 230V ~ 50Hz')).toBe('2P');
    const p = sample();
    mainSwitch(p)!.props.poles = '4P';
    p.meta.supply = '3N x 400V ~ 50Hz';
    expect(planSupplyChange(p, '1N x 230V ~ 50Hz').main).toMatchObject({ from: '4P', to: '1P+N' });
    expect(planSupplyChange(p, '2 x 230V ~ 50Hz').main).toMatchObject({ from: '4P', to: '2P' });
    const one = circuit('Prises', '1P+N');
    one.props.ratedCurrent = 20;
    one.children[0].props.length = 20;
    realBoards(p)[0].children.push(one);
    p.meta.supply = '1N x 230V ~ 50Hz';
    expect(calcCircuit(one, p).voltage).toBe(230);
  });

  it('passage en 3N × 400 V : propose le général 4P, la répartition et un troisième 30 mA', () => {
    const p = sample();
    const plan = planSupplyChange(p, '3N x 400V ~ 50Hz');
    expect(plan.to).toBe('tetra');
    expect(plan.main).toMatchObject({ from: '2P', to: '4P' });
    expect(plan.spread).toBe(true);
    expect(plan.addRcds).toBe(1);
    expect(plan.rcds).toBe(2);
  });

  it('applique : 30 mA ajouté, circuits redistribués, une phase par 30 mA', () => {
    const p = sample();
    const r = applySupplyChange(p, '3N x 400V ~ 50Hz', { main: true, spread: true, addRcds: true, poles: true });
    expect(r.project.meta.supply).toBe('3N x 400V ~ 50Hz');
    expect(mainSwitch(r.project)!.props.poles).toBe('4P');
    expect(r.added).toBe(1);
    expect(r.unchecked).toBe(true);
    expect(sizes(r.project).sort()).toEqual([3, 4, 4]);
    expect(new Set(rcd30s(r.project).map((x) => x.props.phase))).toEqual(new Set(['L1', 'L2', 'L3']));
    const c = phaseCounts(r.project);
    expect([c.L1, c.L2, c.L3].sort()).toEqual([3, 4, 4]);
    expect(c.three).toBe(1);
    expect(r.byCount).toBe(true);
    // Rien n'est perdu
    expect([...walk(r.project.roots)].filter((x) => isMcb(x.node)).length).toBe(12);
  });

  it('sans cocher : seul le réseau change', () => {
    const p = sample();
    const r = applySupplyChange(p, '3N x 400V ~ 50Hz', {});
    expect(r.project.meta.supply).toBe('3N x 400V ~ 50Hz');
    expect(r.project.roots).toBe(p.roots);
  });

  it('coffret trop petit : pas de 30 mA ajouté, signalé', () => {
    const p = sample();
    realBoards(p)[0].props.rows = 1;
    realBoards(p)[0].props.modulesPerRow = 24;
    const r = applySupplyChange(p, '3N x 400V ~ 50Hz', { addRcds: true });
    expect(r.added).toBe(0);
    expect(r.noRoom).toBe(1);
    expect(r.size).toEqual({ rows: 1, perRow: 24 });
    expect(rcd30s(r.project)).toHaveLength(2);
  });

  it('coffret assez grand : le 30 mA est ajouté sans réserve', () => {
    const p = sample();
    realBoards(p)[0].props.rows = 4;
    realBoards(p)[0].props.modulesPerRow = 13;
    const r = applySupplyChange(p, '3N x 400V ~ 50Hz', { addRcds: true });
    expect(r.added).toBe(1);
    expect(r.unchecked).toBe(false);
  });

  it('réserve en monophasé : 8 + 4 circuits, une place libre → 6 / 6 sans nouveau 30 mA', () => {
    const p = sample(8, 4, [undefined, undefined]);
    p.meta.supply = '3N x 400V ~ 50Hz';
    const board = realBoards(p)[0];
    expect(regroupNeed(p, board, { reserve: 1 })).toMatchObject({ add: 0, rebalance: true });
    const r = applySupplyChange(p, '2 x 230V ~ 50Hz', { addRcds: true, reserve: 1 });
    expect(sizes(r.project).sort()).toEqual([6, 6]);
  });

  it('réserve de 2 : 8 + 7 circuits → trois 30 mA de 5', () => {
    const p = sample(8, 7, [undefined, undefined]);
    p.meta.supply = '3N x 400V ~ 50Hz';
    const r = applySupplyChange(p, '2 x 230V ~ 50Hz', { addRcds: true, reserve: 2 });
    expect(r.added).toBe(1);
    expect(sizes(r.project)).toEqual([5, 5, 5]);
  });

  it('passage en monophasé : général 2P, phases retirées, cuisinière triphasée signalée', () => {
    const p = sample();
    p.meta.supply = '3N x 400V ~ 50Hz';
    mainSwitch(p)!.props.poles = '4P';
    const r = applySupplyChange(p, '2 x 230V ~ 50Hz', { main: true, spread: true, poles: true });
    expect(mainSwitch(r.project)!.props.poles).toBe('2P');
    expect([...walk(r.project.roots)].some((x) => x.node.props.phase !== undefined)).toBe(false);
    const inc = incompatibilities(r.project);
    expect(inc).toHaveLength(1);
    expect(inc[0].code).toBe('threePhase');
    expect(findNode(r.project.roots, inc[0].id)!.props.circuitName).toBe('Cuisinière');
  });

  it('3 × 230 V : disjoncteurs 1P+N en 2P si coché, sinon signalés', () => {
    const p = sample(2, 1);
    for (const { node } of walk(p.roots)) if (isMcb(node) && node.props.poles === '2P') node.props.poles = '1P+N';
    expect(planSupplyChange(p, '3 x 230V ~ 50Hz').poles).toHaveLength(3);
    const done = applySupplyChange(p, '3 x 230V ~ 50Hz', { poles: true });
    expect(incompatibilities(done.project).map((x) => x.code)).toEqual(['needsNeutral']);
    const kept = applySupplyChange(p, '3 x 230V ~ 50Hz', {});
    expect(incompatibilities(kept.project).filter((x) => x.code === 'noNeutral')).toHaveLength(3);
  });
});

describe('répartition des phases', () => {
  it('groupes pesés au nombre de circuits, phases actuelles gardées', () => {
    const p = sample();
    p.meta.supply = '3N x 400V ~ 50Hz';
    const r = spreadPhases(p, realBoards(p)[0]);
    expect(r.byCount).toBe(true);
    expect(rcd30s(r.project).map((x) => x.props.phase)).toEqual(['L1', 'L3']);
  });
});

function isMcb(n: ElNode) {
  return n.kind === 'protection' && n.props.device === 'mcb';
}
