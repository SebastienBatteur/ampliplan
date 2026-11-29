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

const first = (p: Project, ruleId: string, nodeId?: string) => checkProject(p).find((f) => f.ruleId === ruleId && (nodeId === undefined || f.nodeId === nodeId));

describe('constats et valeurs non confirmées : dépendances réelles', () => {
  it('une valeur incertaine sans rapport ne rétrograde pas une non-conformité établie', () => {
    const socket = node('socket', { earth: false });
    const b = project(circuit('mcb', 16, 2.5, [socket], 'Prises'));
    expect(first(b.p, 'R-SOCKET-EARTH', socket.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
    // « wetRoom » ne dit rien du contact de terre du socle
    const f = first(withDeduced(b.p, deduced(socket.id, 'wetRoom')), 'R-SOCKET-EARTH', socket.id);
    expect(f).toMatchObject({ status: 'nonCompliant', blocking: true });
  });

  it('la valeur incertaine dont dépend la conclusion la rétrograde (même élément)', () => {
    const socket = node('socket', { earth: false });
    const b = project(circuit('mcb', 16, 2.5, [socket], 'Prises'));
    const f = first(withDeduced(b.p, deduced(socket.id, 'earth')), 'R-SOCKET-EARTH', socket.id);
    expect(f).toMatchObject({ status: 'potential', blocking: false, knowledge: 'deduced' });
  });

  it('une incertitude en amont est vue : calibre déduit de la protection → R-CABLE-PROT du câble potentiel', () => {
    const c = circuit('mcb', 32, 2.5, [node('socket')], 'Prises');
    const cable = c.children[0];
    const b = project(c);
    expect(first(b.p, 'R-CABLE-PROT', cable.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
    const f = first(withDeduced(b.p, deduced(c.id, 'ratedCurrent')), 'R-CABLE-PROT', cable.id);
    expect(f).toMatchObject({ status: 'potential', blocking: false });
  });

  it('une incertitude en amont sans rapport (pouvoir de coupure) ne rétrograde pas R-CABLE-PROT', () => {
    const c = circuit('mcb', 32, 2.5, [node('socket')], 'Prises');
    const b = project(c);
    const f = first(withDeduced(b.p, deduced(c.id, 'breakingCapacity')), 'R-CABLE-PROT', c.children[0].id);
    expect(f).toMatchObject({ status: 'nonCompliant', blocking: true });
  });

  it('une incertitude en aval est vue : section déduite d’un câble → R-SOCKET-SECTION du circuit potentiel', () => {
    const c = circuit('mcb', 16, 1.5, [node('socket')], 'Prises');
    const b = project(c);
    expect(first(b.p, 'R-SOCKET-SECTION', c.id)).toMatchObject({ status: 'nonCompliant' });
    const f = first(withDeduced(b.p, deduced(c.children[0].id, 'section')), 'R-SOCKET-SECTION', c.id);
    expect(f).toMatchObject({ status: 'potential', blocking: false });
  });

  it('constat du projet (sans élément) : une sensibilité déduite d’un différentiel rend R-EARTH-30 potentiel', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket')], 'Prises'));
    b.p.measurements.earthResistanceOhm = 50;
    expect(first(b.p, 'R-EARTH-30')).toMatchObject({ status: 'nonCompliant' });
    const f = first(withDeduced(b.p, deduced(b.rcd30.id, 'residualCurrent')), 'R-EARTH-30');
    expect(f).toMatchObject({ status: 'potential', blocking: false });
  });

  it('une contradiction sans rapport ne rend pas un constat « contradictoire »', () => {
    const socket = node('socket', { earth: false });
    const b = project(circuit('mcb', 16, 2.5, [socket], 'Prises'));
    const p: Project = {
      ...b.p,
      evidence: {
        ...emptyEvidence(),
        questions: [{ id: 'q1', kind: 'contradiction', about: { nodeId: socket.id, prop: 'wetRoom' }, text: { key: 'x' }, options: [], priority: 'high', status: 'open' }],
      },
    };
    expect(first(p, 'R-SOCKET-EARTH', socket.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
  });
});

describe('propriétés réglementaires : toutes celles lues par le moteur', () => {
  it.each(['socketKind', 'inBoard', 'count', 'current', 'inverterType', 'installedOn', 'oldPart', 'rgie2023'])('valeur déduite « %s » signalée (R-UNCONFIRMED)', (prop) => {
    const socket = node('socket');
    const b = project(circuit('mcb', 16, 2.5, [socket], 'Prises'));
    const fs = checkProject(withDeduced(b.p, deduced(socket.id, prop)));
    expect(fs.find((f) => f.ruleId === 'R-UNCONFIRMED' && f.nodeId === socket.id)?.params?.props).toBe(prop);
  });
});
