/**
 * Écarts E1 à E5 de la relecture du RGIE (docs/audit/RELECTURE-RGIE-2026.md) : une exigence n'est jamais donnée
 * « satisfaite » quand le moteur n'a pas pu la vérifier. Chaque test reproduit un écart avant sa correction.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { evaluateProject, REQUIREMENTS } from '../src/regulations';
import { circuit, existing, node, project } from './rule-cases/fixtures';
import type { Project } from '../src/model/types';
import { ruleText } from '../src/ui/CheckPanel';
import { translate } from '../src/i18n';

const outcome = (p: Project, id: string) => evaluateProject(p).find((r) => r.id === id)?.outcome;
const finding = (p: Project, ruleId: string, nodeId?: string) => checkProject(p).find((f) => f.ruleId === ruleId && (!nodeId || f.nodeId === nodeId));

describe('E1 : charge alimentée sans aucune protection', () => {
  function bare(kind: 'new' | 'existing') {
    const b = project(circuit('mcb', 16, 2.5));
    if (kind === 'existing') existing(b, '2010');
    const cable = node('cable', { section: 2.5, length: 5 }, [node('socket', { earth: true, childSafety: true })]);
    b.p.roots[0].children[0].children.push(cable); // compteur → câble → prise, aucune protection
    return { p: b.p, cable };
  }
  it('conception : pas de différentiel à l’origine → non conforme, bloquant', () => {
    const { p, cable } = bare('new');
    expect(finding(p, 'R-RCD-MAIN', cable.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
    expect(outcome(p, 'BE-RCD-ORIGIN')).toBe('notSatisfied');
  });
  it('surintensité : « à vérifier » (la protection du gestionnaire de réseau peut suffire), jamais satisfaite en silence', () => {
    const { p, cable } = bare('new');
    expect(finding(p, 'R-CABLE-NO-OVERCURRENT', cable.id)?.status).toBe('manualCheck');
    expect(outcome(p, 'BE-OVERCURRENT-PRESENT')).not.toBe('satisfied');
  });
  it('relevé : différentiel non dessiné → inconnu (ADR-0007), pas « satisfaite »', () => {
    const { p, cable } = bare('existing');
    expect(finding(p, 'R-RCD-MAIN', cable.id)?.status).toBe('insufficientData');
    expect(outcome(p, 'BE-RCD-ORIGIN')).not.toBe('satisfied');
  });
});

describe('E2 : prise sans obturateurs, date inconnue', () => {
  it('BE-SOCKET-SHUTTERS n’est pas « satisfaite » tant que la date ne dit pas si 5.3.5.2 a s’applique', () => {
    const p = existing(project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: false })])), undefined).p;
    expect(outcome(p, 'BE-SOCKET-SHUTTERS')).toBe('insufficientData');
  });
  it('prise avec obturateurs : satisfaite', () => {
    const p = existing(project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })])), undefined).p;
    expect(outcome(p, 'BE-SOCKET-SHUTTERS')).toBe('satisfied');
  });
});

describe('E3 : liaison supplémentaire de la salle de bain non renseignée', () => {
  const bath = () => project(circuit('mcb', 20, 2.5, [node('socket', { earth: true, childSafety: true })], 'Salle de bain', { wetRoom: 'yes' })).p;
  it('salle de bain, liaison supplémentaire non renseignée : vérification demandée, exigence non satisfaite', () => {
    const p = bath();
    expect(finding(p, 'R-BONDING-SUPP')?.knowledge).toBe('measureNeeded');
    expect(outcome(p, 'BE-BONDING')).not.toBe('satisfied');
  });
  it('liaison supplémentaire notée complète : satisfaite', () => {
    const p = bath();
    p.measurements.supplementaryBonding = 'complete';
    expect(finding(p, 'R-BONDING-SUPP')).toBeUndefined();
    expect(outcome(p, 'BE-BONDING')).toBe('satisfied');
  });
  it('sans salle de bain : rien à demander', () => {
    const p = project(circuit('mcb', 20, 2.5)).p;
    expect(finding(p, 'R-BONDING-SUPP')).toBeUndefined();
  });
});

describe('E4 : 8 circuits par 30 mA', () => {
  const nine = () => Array.from({ length: 9 }, (_, i) => circuit('mcb', 16, 1.5, [node('light')], 'L' + i));
  it('plus de 8 circuits, date inconnue : données insuffisantes, pas « satisfaite »', () => {
    const p = existing(project(...nine()), undefined).p;
    expect(outcome(p, 'BE-RCD-HIGH-SENS-MAX-CIRCUITS')).toBe('insufficientData');
  });
  it('sensibilité inconnue : on ne sait pas si l’exigence s’applique', () => {
    const b = existing(project(...nine()), '2024-01-01');
    delete b.rcd30.props.residualCurrent;
    expect(outcome(b.p, 'BE-RCD-HIGH-SENS-MAX-CIRCUITS')).toBe('insufficientData');
  });
});

describe('E5 : isolement mesuré sur une partie des circuits', () => {
  it('sans valeur générale, un circuit sur deux mesuré : données insuffisantes', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket')], 'A'), circuit('mcb', 16, 1.5, [node('light')], 'B'));
    delete b.p.measurements.insulationMOhm;
    b.p.measurements.insulationByCircuit = { [b.sub.children.at(-2)!.id]: 50 };
    expect(outcome(b.p, 'BE-INSULATION')).toBe('insufficientData');
  });
});

describe('E6 : socle simple intégré au tableau en 0,75 mm² (tableau 5.1)', () => {
  it('admis : pas de R-CABLE-MIN', () => {
    const c = circuit('mcb', 6, 0.75, [node('socket', { earth: true, childSafety: true, inBoard: true })], 'Prise tableau');
    const p = project(c).p;
    expect(finding(p, 'R-CABLE-MIN', c.children[0].id)).toBeUndefined();
  });
  it('prise ordinaire en 0,75 mm² : toujours non conforme', () => {
    const c = circuit('mcb', 6, 0.75, [node('socket', { earth: true, childSafety: true })], 'Prise');
    expect(finding(project(c).p, 'R-CABLE-MIN', c.children[0].id)?.status).toBe('nonCompliant');
  });
});

describe('E13 : message de R-CABLE-MIN pour un circuit de commande', () => {
  it('0,5 mm² sans charge de puissance : le texte dit que 0,5 mm² est admis pour un circuit de commande, à confirmer', () => {
    const c = circuit('mcb', 6, 0.5, [node('pushButton')], 'Commande');
    const f = finding(project(c).p, 'R-CABLE-MIN', c.children[0].id)!;
    const txt = ruleText(f, (k, p) => translate('fr', k, p));
    expect(txt).toMatch(/0,5 mm²/);
    expect(txt).toMatch(/commande/);
    expect(txt).not.toMatch(/minimum de 1,5/);
  });
});

describe('E8 : référence de la dérogation de la liaison supplémentaire', () => {
  const bath = (date: string) => {
    const b = existing(project(circuit('mcb', 20, 2.5, [node('socket', { earth: true, childSafety: true })], 'Salle de bain', { wetRoom: 'yes' })), date);
    b.p.measurements.supplementaryBonding = 'partial';
    return b.p;
  };
  it('ancien RGIE (1990) : 8.2.2 point 11, pas 8.2.1', () => {
    const ref = finding(bath('1990-01-01'), 'R-BONDING-SUPP')?.derogation?.reference ?? '';
    expect(ref).toContain('8.2.2, 11');
    expect(ref).not.toContain('8.2.1');
  });
  it('avant 1981 : 8.2.1 point 15.1', () => {
    expect(finding(bath('1975-01-01'), 'R-BONDING-SUPP')?.derogation?.reference).toContain('8.2.1, 15.1');
  });
  it('Livre 1, avant le 1/3/2025 : 6.5.8.1, 3.4 seulement', () => {
    expect(finding(bath('2022-01-01'), 'R-BONDING-SUPP')?.derogation?.reference).toBe('6.5.8.1, 3.4');
  });
});

describe('E10 : borne de recharge d’avant le 1/11/2022', () => {
  it('chapitre 7.22 non applicable (et non « satisfait »)', () => {
    const p = existing(project(circuit('mcb', 32, 6, [node('appliance', { applianceType: 'evCharger' })], 'Borne')), '2021-01-01').p;
    expect(outcome(p, 'BE-EV-CHARGER')).toBe('notApplicable');
  });
});

describe('E14 : références de la tension et de l’adresse (3.1.2.1 a)', () => {
  it('le registre cite 3.1.2.1 a pour la tension et pour l’adresse', () => {
    const refs = REQUIREMENTS.find((r) => r.id === 'BE-DOC-MENTIONS')!.references.filter((r) => r.ref === '3.1.2.1 a').map((r) => r.quote);
    expect(refs.some((q) => !!q?.includes('La tension et la nature du courant'))).toBe(true);
    expect(refs.some((q) => !!q?.includes('adresse du lieu'))).toBe(true);
  });
});
