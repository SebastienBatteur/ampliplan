/**
 * Valeurs non confirmées et constats (revue du 29/11, points 1 et 4) : un constat n'est reclassé « anomalie
 * potentielle » que si une valeur incertaine porte sur sa conclusion (élément, amont, aval, circuit), d'après les
 * dépendances déclarées de chaque règle (src/regulations/be/dependencies.ts) ; toute propriété lue par le moteur est
 * suivie comme valeur réglementaire.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { emptyEvidence, type Provenance } from '../src/assist/evidence';
import type { Project } from '../src/model/types';
import { circuit, node, project } from './rule-cases/fixtures';

const deduced = (nodeId: string, prop: string): Provenance => ({ nodeId, prop, basis: 'deduced', observations: [], confidence: 0.6, at: '2026-11-29T00:00:00Z' });

function withDeduced(p: Project, ...prov: Provenance[]): Project {
  return { ...p, evidence: { ...emptyEvidence(), provenance: prov } };
}

describe('propriétés réglementaires : toutes celles lues par le moteur', () => {
  it.each(['socketKind', 'inBoard', 'count', 'current', 'inverterType', 'installedOn', 'oldPart', 'rgie2023'])('valeur déduite « %s » signalée (R-UNCONFIRMED)', (prop) => {
    const socket = node('socket');
    const b = project(circuit('mcb', 16, 2.5, [socket], 'Prises'));
    const fs = checkProject(withDeduced(b.p, deduced(socket.id, prop)));
    expect(fs.find((f) => f.ruleId === 'R-UNCONFIRMED' && f.nodeId === socket.id)?.params?.props).toBe(prop);
  });
});
