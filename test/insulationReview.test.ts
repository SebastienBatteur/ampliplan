// @vitest-environment node
/** Relecture du 29/11 : isolement par circuit (pas de double constat), mesures et intégrité. */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { pruneReferences, validateProject } from '../src/model/integrity';
import { project, circuit, node } from './rule-cases/fixtures';
import type { ElNode } from '../src/model/types';

const circuitsOf = (roots: ElNode[]) => {
  const out: ElNode[] = [];
  const visit = (ns: ElNode[]) => ns.forEach((x) => (x.kind === 'protection' && x.children.some((c) => c.kind === 'cable') ? out.push(x) : visit(x.children)));
  visit(roots);
  return out;
};

describe('Isolement par circuit', () => {
  it('même défaut saisi par circuit et en valeur saisie : un seul constat', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket')], 'P1'));
    const [c1] = circuitsOf(b.p.roots);
    b.p.measurements.insulationMOhm = 0.2;
    b.p.measurements.insulationByCircuit = { [c1.id]: 0.2 };
    expect(checkProject(b.p).filter((f) => f.ruleId === 'R-INSULATION')).toHaveLength(1);
  });

  it('chaque circuit mesuré, terre mesurée : la mesure générale d’isolement n’est plus demandée', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket')], 'P1'));
    delete b.p.measurements.insulationMOhm;
    b.p.measurements.insulationByCircuit = Object.fromEntries(circuitsOf(b.p.roots).map((c) => [c.id, 5]));
    expect(checkProject(b.p).some((f) => f.ruleId === 'R-MEAS-MISSING')).toBe(false);
  });

  it('valeur d’un circuit supprimé : retirée et signalée par la vérification d’intégrité', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket')], 'P1'));
    b.p.measurements.insulationByCircuit = { disparu: 1 };
    expect(validateProject(b.p).some((i) => i.nodeId === 'disparu')).toBe(true);
    expect(pruneReferences(b.p).measurements.insulationByCircuit).toBeUndefined();
  });
});
