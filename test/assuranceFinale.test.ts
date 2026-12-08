// @vitest-environment node
/**
 * Audit de clôture RGIE (docs/audit/ASSURANCE-FINALE-RGIE-2026.md), partie 1 : chaque observation A à G est
 * reproduite ou réfutée par un test avant toute modification. Un test « réfutation » fixe le comportement correct
 * déjà présent ; un test « reproduction » échouait avant la correction.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { evaluateProject } from '../src/regulations';
import { emptyEvidence, type Basis } from '../src/assist/evidence';
import { correctionState, newlyUnsatisfied, projection, proposeCorrection, proposedCorrections, unsafeChange } from '../src/assist/corrections';
import { fixesFor } from '../src/rules/fixes';
import type { Finding } from '../src/rules/types';
import { circuit, existing, node, project } from './rule-cases/fixtures';
import type { ElNode, Project } from '../src/model/types';
// Imports en tête : le panneau charge les icônes Lucide, trop long pour le délai d'un test s'il est importé dedans
import { adviceText, ruleText } from '../src/ui/CheckPanel';
import { translate } from '../src/i18n';

const outcome = (p: Project, id: string) => evaluateProject(p).find((r) => r.id === id)?.outcome;
const findings = (p: Project, ruleId: string) => checkProject(p).filter((f) => f.ruleId === ruleId);
const inv = (power: number | undefined, inverterType = 'dcAc') => node('inverter', { inverterType, ...(power !== undefined ? { power } : {}) });
const pv = (...invs: ElNode[]) => project(circuit('mcb', 20, 4, invs, 'PV')).p;
/** Provenance d'une valeur (assistant) : `basis` non confirmée = photo, déduction, import… */
function prov(p: Project, nodeId: string, prop: string, basis: Basis = 'observed') {
  p.evidence ??= emptyEvidence();
  p.evidence.provenance.push({ nodeId, prop, basis, observations: [], confidence: 0.6, at: '2026-12-02T10:00:00.000Z' });
}

describe('A — photovoltaïque (7.112.1, ≤ 10 kVA)', () => {
  it('reproduction : un seul onduleur de 12 kVA → chapitre 7.112 non applicable, jamais « satisfait »', () => {
    expect(outcome(pv(inv(12000)), 'BE-PV')).toBe('notApplicable');
  });
  it('reproduction : le chargeur AC → DC d’une batterie ne compte pas dans la puissance photovoltaïque', () => {
    expect(findings(pv(inv(5000), inv(12000, 'acDc')), 'R-PV-MANUAL')).toHaveLength(1);
  });
  it('reproduction : onduleur photovoltaïque de 12 kVA et chargeur de batterie de 5 kVA → hors 7.112 (la batterie ne compte pas)', () => {
    expect(outcome(pv(inv(12000), inv(5000, 'acDc')), 'BE-PV')).toBe('notApplicable');
  });
  it('réfutation : deux onduleurs de 6 kVA (12 kVA au total) → rappel gardé (lecture prudente, question 17)', () => {
    expect(findings(pv(inv(6000), inv(6000)), 'R-PV-MANUAL')).toHaveLength(1);
  });
  it('réfutation : puissance inconnue → rappel ; limites 10 000 / 10 001', () => {
    expect(findings(pv(inv(undefined)), 'R-PV-MANUAL')).toHaveLength(1);
    expect(findings(pv(inv(10000)), 'R-PV-MANUAL')).toHaveLength(1);
    expect(findings(pv(inv(10001)), 'R-PV-MANUAL')).toHaveLength(0);
  });
  it('reproduction : 12 kVA connu + un onduleur de puissance inconnue → rappel (l’inconnu peut être ≤ 10 kVA)', () => {
    expect(findings(pv(inv(12000), inv(undefined)), 'R-PV-MANUAL')).toHaveLength(1);
  });
  it('panneaux seuls (puissance DC crête) : jamais comparés au seuil AC → rappel', () => {
    expect(findings(project(circuit('mcb', 20, 4, [node('solarPanel', { power: 15000 })], 'PV')).p, 'R-PV-MANUAL')).toHaveLength(1);
  });
});

describe('B — socle simple intégré au tableau (tableau 5.1)', () => {
  const board = (count: unknown, others: ElNode[] = []) => {
    const props: ElNode['props'] = { earth: true, childSafety: true, inBoard: true };
    if (count !== 'absent') props.count = count as number;
    else delete props.count;
    const c = circuit('mcb', 6, 0.75, [node('socket', props), ...others], 'Prise tableau');
    if (count === 'absent') delete c.children[0].children[0].props.count;
    return { p: project(c).p, cable: c.children[0] };
  };
  const cableMin = (b: ReturnType<typeof board>) => findings(b.p, 'R-CABLE-MIN').find((f) => f.nodeId === b.cable.id);
  it('réfutation : 1 socle → exception', () => expect(cableMin(board(1))).toBeUndefined());
  it('réfutation : socle double (2) → pas d’exception', () => expect(cableMin(board(2))?.status).toBe('nonCompliant'));
  it('reproduction : 3 ou 4 socles → pas d’exception', () => {
    expect(cableMin(board(3))?.status).toBe('nonCompliant');
    expect(cableMin(board(4))?.status).toBe('nonCompliant');
  });
  it('reproduction : nombre absent ou invalide → exception non établie, à vérifier', () => {
    expect(cableMin(board('absent'))?.status).toBe('manualCheck');
    expect(cableMin(board('x'))?.status).toBe('manualCheck');
    expect(cableMin(board(0))?.status).toBe('manualCheck');
  });
  it('reproduction : autre charge sur la même canalisation → pas d’exception', () => {
    expect(cableMin(board(1, [node('light')]))?.status).toBe('nonCompliant');
  });
});

describe('C — isolement (6.4.5.1)', () => {
  const two = () => project(circuit('mcb', 16, 2.5, [node('socket')], 'A'), circuit('mcb', 16, 1.5, [node('light')], 'B'));
  it('réfutation : valeur générale (circuits en parallèle) ≥ 0,5 MΩ → chaque circuit l’est aussi', () => {
    const b = two();
    b.p.measurements = { ...b.p.measurements, insulationMOhm: 10, insulationGeneral: true };
    expect(outcome(b.p, 'BE-INSULATION')).toBe('satisfied');
  });
  it('réfutation : valeur générale élevée et un circuit à 0,2 MΩ (contradictoire) → non satisfaite', () => {
    const b = two();
    b.p.measurements = { ...b.p.measurements, insulationMOhm: 10, insulationGeneral: true, insulationByCircuit: { [b.sub.children.at(-1)!.id]: 0.2 } };
    expect(outcome(b.p, 'BE-INSULATION')).toBe('notSatisfied');
  });
  it('réfutation : mesure d’un circuit supprimé ne compte pas', () => {
    const b = two();
    delete b.p.measurements.insulationMOhm;
    b.p.measurements.insulationByCircuit = { supprime: 50, [b.sub.children.at(-1)!.id]: 50 };
    expect(outcome(b.p, 'BE-INSULATION')).toBe('insufficientData');
  });
});

describe('D — provenance des mesures et des dates', () => {
  it('reproduction : terre lue dans un PDF importé (non confirmée) → pas « satisfaite »', () => {
    const p = project(circuit('mcb', 16, 2.5)).p;
    prov(p, '@project', 'measurements.earthResistanceOhm', 'imported');
    expect(outcome(p, 'BE-EARTH-RESISTANCE')).not.toBe('satisfied');
  });
  it('reproduction : date d’installation déduite par l’import → l’édition appliquée reste à vérifier', () => {
    const p = existing(project(circuit('mcb', 16, 2.5)), '2022-01-01').p;
    expect(outcome(p, 'BE-TOOL-EDITION')).toBe('satisfied');
    prov(p, '@project', 'meta.installationDate', 'imported');
    expect(outcome(p, 'BE-TOOL-EDITION')).not.toBe('satisfied');
  });
  it('mesure saisie à la main (sans provenance) : satisfaite', () => {
    expect(outcome(project(circuit('mcb', 16, 2.5)).p, 'BE-EARTH-RESISTANCE')).toBe('satisfied');
  });
});

describe('E — existence et raccordement déduits d’une photo', () => {
  it('reproduction : 30 mA dont l’existence vient d’une photo → BE-RCD-HIGH-SENSITIVITY pas « satisfaite »', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises'));
    prov(b.p, b.rcd30.id, '@node');
    expect(outcome(b.p, 'BE-RCD-HIGH-SENSITIVITY')).not.toBe('satisfied');
  });
  it('reproduction : raccordement (@parent) du 30 mA déduit → pas « satisfaite »', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises'));
    prov(b.p, b.rcd30.id, '@parent');
    expect(outcome(b.p, 'BE-RCD-HIGH-SENSITIVITY')).not.toBe('satisfied');
  });
  it('reproduction : sensibilité du 30 mA lue sur une photo → pas « satisfaite »', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises'));
    prov(b.p, b.rcd30.id, 'residualCurrent');
    expect(outcome(b.p, 'BE-RCD-HIGH-SENSITIVITY')).not.toBe('satisfied');
  });
  it('reproduction : prise de terre dont l’existence vient d’une photo → BE-EARTH-ELECTRODE pas « satisfaite »', () => {
    const b = project(circuit('mcb', 16, 2.5));
    const earth = b.board.children.find((c) => c.kind === 'earthBar')!.children[0];
    prov(b.p, earth.id, '@node');
    expect(outcome(b.p, 'BE-EARTH-ELECTRODE')).not.toBe('satisfied');
  });
  it('valeur confirmée : satisfaite', () => {
    const b = project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises'));
    prov(b.p, b.rcd30.id, '@node', 'confirmed');
    expect(outcome(b.p, 'BE-RCD-HIGH-SENSITIVITY')).toBe('satisfied');
  });
});

describe('G — applicabilité avec données mixtes', () => {
  it('reproduction : un 30 mA connu (≤ 8 circuits) et un différentiel de sensibilité inconnue à 10 circuits → pas « satisfaite »', () => {
    const b = project(circuit('mcb', 16, 1.5, [node('light')], 'L'));
    const unknown = node('protection', { device: 'rcd', ratedCurrent: 40, poles: '2P' }, [node('board', {}, Array.from({ length: 10 }, (_, i) => circuit('mcb', 16, 1.5, [node('light')], 'X' + i)))]);
    b.board.children.push(unknown);
    expect(outcome(b.p, 'BE-RCD-HIGH-SENS-MAX-CIRCUITS')).not.toBe('satisfied');
  });
  it('reproduction : moteur de puissance inconnue sur un circuit partagé → circuit dédié à vérifier', () => {
    const p = project(circuit('mcb', 16, 2.5, [node('motor'), node('socket', { earth: true, childSafety: true })], 'Atelier')).p;
    expect(findings(p, 'R-DEDICATED-CIRCUIT').length + findings(p, 'R-DEDICATED-UNKNOWN').length).toBeGreaterThan(0);
  });
  it('réfutation : prise de terre inconnue dans un relevé → R-SOCKET-EARTH « inconnu »', () => {
    const c = circuit('mcb', 16, 2.5, [node('socket', { childSafety: true })], 'Prises');
    delete c.children[0].children[0].props.earth;
    const p = existing(project(c), '2010-01-01').p;
    expect(findings(p, 'R-SOCKET-EARTH')[0]?.knowledge).toBe('unknown');
  });
});

describe('F — corrections proposées : effets de bord', () => {
  const f = (ruleId: string, nodeId: string | undefined, blocking = true, status: Finding['status'] = 'nonCompliant'): Finding => ({ ruleId, nodeId, blocking, status, severity: 'error' });
  it('reproduction : nouveau constat bloquant global (sans élément) → dangereux', () => {
    expect(unsafeChange([f('R-CABLE-PROT', 'c1')], [f('R-EARTH-30', undefined)], 'R-CABLE-PROT|c1')).toBe(true);
  });
  it('reproduction : nouveau constat bloquant sur un autre circuit → dangereux', () => {
    expect(unsafeChange([f('R-CABLE-PROT', 'c1')], [f('R-RCD30-MAX', 'autre-differentiel')], 'R-CABLE-PROT|c1')).toBe(true);
  });
  it('reproduction : aggravation (constat existant devenu bloquant) → dangereux', () => {
    expect(unsafeChange([f('R-CABLE-PROT', 'c1'), f('R-VDROP', 'c2', false, 'warning')], [f('R-VDROP', 'c2')], 'R-CABLE-PROT|c1')).toBe(true);
  });
  it('reproduction : applicabilité — exigence qui devient « non satisfaite » → dangereux ; déjà non satisfaite ou améliorée → sans danger', () => {
    const r = (id: string, outcome: 'satisfied' | 'notSatisfied' | 'notApplicable') => ({ id, outcome, findings: [], reason: 'none' as const });
    expect(newlyUnsatisfied([r('BE-PV', 'notApplicable')], [r('BE-PV', 'notSatisfied')])).toBe(true);
    expect(newlyUnsatisfied([r('BE-X', 'satisfied')], [r('BE-X', 'notSatisfied')])).toBe(true);
    expect(newlyUnsatisfied([r('BE-X', 'notSatisfied')], [r('BE-X', 'notSatisfied')])).toBe(false);
    expect(newlyUnsatisfied([r('BE-X', 'notSatisfied')], [r('BE-X', 'satisfied')])).toBe(false);
  });
  it('le constat corrigé qui disparaît, ou un constat inchangé : sans danger', () => {
    expect(unsafeChange([f('R-CABLE-PROT', 'c1'), f('R-X', 'c2')], [f('R-X', 'c2')], 'R-CABLE-PROT|c1')).toBe(false);
  });
  it('reproduction : correction fondée sur une valeur non confirmée (calibre lu sur une photo) → à revoir', () => {
    const b = existing(project(circuit('mcb', 20, 1.5, [node('socket', { earth: true, childSafety: true })], 'Prises')), '1998-01-01');
    const prot = b.sub.children.at(-1)!;
    const cable = prot.children[0];
    prov(b.p, prot.id, 'ratedCurrent', 'observed');
    const finding = checkProject(b.p).find((x) => x.ruleId === 'R-CABLE-PROT' && x.nodeId === cable.id)!;
    expect(finding.status).toBe('potential');
    const fix = fixesFor(finding, b.p)[0];
    const q = proposeCorrection(b.p, finding, fix, '2026-12-02T10:00:00.000Z');
    expect(correctionState(q, proposedCorrections(q)[0])).toMatchObject({ ok: false, reason: 'unconfirmed' });
  });
  it('réfutation : deux corrections valables seules mais incompatibles → la seconde est « à revoir » dans l’état projeté', () => {
    const b = existing(project(circuit('mcb', 20, 1.5, [node('socket', { earth: true, childSafety: true })], 'Prises')), '1998-01-01');
    const prot = b.sub.children.at(-1)!;
    const c1 = prot.children[0];
    const c2 = node('cable', { section: 1, length: 5 }, [node('light')]);
    prot.children.push(c2);
    let q = b.p;
    for (const cab of [c1, c2]) {
      const finding = checkProject(q).find((x) => x.ruleId === 'R-CABLE-PROT' && x.nodeId === cab.id)!;
      q = proposeCorrection(q, finding, fixesFor(finding, q)[0], '2026-12-02T10:00:00.000Z');
    }
    const r = projection(q);
    expect(r.valid.length + r.stale.length).toBe(2);
    expect(r.stale.length).toBeGreaterThan(0);
  });
});

describe('H — partie neuve dans une installation ancienne (trouvé par les scénarios)', () => {
  it('reproduction : extension marquée « nouvelle », sans date propre, dans une maison de 1995 → règles de conception (30 mA exigé)', () => {
    const b = existing(project(), '1995-01-01');
    const designed = circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises extension', { installationKind: 'new' });
    b.board.children.push(designed);
    expect(checkProject(b.p).find((f) => f.ruleId === 'R-RCD30' && f.nodeId === designed.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
  });
  it('réfutation : partie datée d’avant le Livre 1 reste existante même marquée « nouvelle »', () => {
    const b = existing(project(), '1995-01-01');
    const c = circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true })], 'Prises', { installationKind: 'new', installedOn: '2001-01-01' });
    b.board.children.push(c);
    expect(checkProject(b.p).find((f) => f.ruleId === 'R-RCD30' && f.nodeId === c.id)?.blocking ?? false).toBe(false);
  });
});

describe('B — texte du cas « nombre de socles inconnu »', () => {
  it('le constat dit que le nombre de socles manque, dans les 4 langues', () => {
    const props: ElNode['props'] = { earth: true, childSafety: true, inBoard: true };
    const c = circuit('mcb', 6, 0.75, [node('socket', props)], 'Prise tableau');
    delete c.children[0].children[0].props.count;
    const f = findings(project(c).p, 'R-CABLE-MIN').find((x) => x.nodeId === c.children[0].id)!;
    expect(ruleText(f, (k, p) => translate('fr', k, p))).toMatch(/nombre de socles non renseigné/);
    for (const l of ['nl', 'en', 'de'] as const) expect(adviceText(f, (k) => translate(l, k))).toMatch(/0[,.]75 mm²/);
  });
});

describe('Liaison supplémentaire : tout le lieu (7.1.4.4), pas seulement les volumes', () => {
  it('le conseil vise le lieu contenant une baignoire ou une douche ; les volumes 0 à 3 ne servent qu’à la dérogation', () => {
    const s = translate('fr', 'advice.R-BONDING-SUPP');
    expect(s).toMatch(/du lieu contenant une baignoire ou une douche \(7\.1\.4\.4\)/);
    expect(s.indexOf('volumes 0 à 3')).toBeGreaterThan(s.indexOf('dérogation'));
    expect(translate('fr', 'advice.R-BONDING-SUPP.measureNeeded')).not.toMatch(/volumes/);
  });
});
