// @vitest-environment node
/**
 * Audit de clôture RGIE, partie 3 : scénarios réalistes d'installations belges. Pour chacun, les constats attendus
 * ET la synthèse réglementaire ; invariants communs : une exigence « satisfaite » n'a aucun constat de ses règles,
 * aucune exigence « satisfaite » ne dépend d'une donnée non confirmée, aucun texte affiché ne garde un paramètre.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { evaluateProject, REQUIREMENTS, summarize } from '../src/regulations';
import { BE_DEPENDENCIES } from '../src/regulations/be/dependencies';
import { dependsOnUncertain, uncertainInputs } from '../src/regulations/uncertain';
import { adviceText, ruleText } from '../src/ui/CheckPanel';
import { translate } from '../src/i18n';
import { emptyEvidence } from '../src/assist/evidence';
import { circuit, existing, node, project } from './rule-cases/fixtures';
import type { Project } from '../src/model/types';

function invariants(p: Project) {
  const fs = checkProject(p);
  const res = evaluateProject(p, fs);
  const inputs = uncertainInputs(p);
  for (const r of res) {
    const req = REQUIREMENTS.find((x) => x.id === r.id)!;
    if (r.outcome === 'satisfied') {
      expect(fs.filter((f) => req.rules.includes(f.ruleId)), r.id).toEqual([]);
      expect(dependsOnUncertain(req.rules, BE_DEPENDENCIES, inputs), r.id).toBe(false);
    }
  }
  const s = summarize(res);
  expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(REQUIREMENTS.filter((r) => r.rules.length).length);
  for (const f of fs)
    for (const l of ['fr', 'nl', 'en', 'de'] as const) {
      const t = (k: string, q?: Record<string, string | number>) => translate(l, k, q);
      expect(ruleText(f, t) + (adviceText(f, t) ?? '')).not.toMatch(/\{\w+\}/);
    }
  return { fs, res, out: (id: string) => res.find((r) => r.id === id)?.outcome, has: (rule: string) => fs.filter((f) => f.ruleId === rule) };
}
const sock = () => node('socket', { earth: true, childSafety: true });

describe('scénarios d’installations belges', () => {
  it('maison récente (neuve, complète) : aucun bloquant, exigences principales satisfaites', () => {
    const b = project(circuit('mcb', 20, 2.5, [sock(), sock()], 'Prises séjour'), circuit('mcb', 16, 1.5, [node('light')], 'Éclairage'), circuit('mcb', 20, 2.5, [node('appliance', { applianceType: 'washingMachine' })], 'Lave-linge'));
    const r = invariants(b.p);
    expect(r.fs.filter((f) => f.blocking)).toEqual([]);
    for (const id of ['BE-RCD-ORIGIN', 'BE-RCD-HIGH-SENSITIVITY', 'BE-SECTION-RATING', 'BE-EARTH-RESISTANCE']) expect(r.out(id), id).toBe('satisfied');
  });

  it('maison antérieure à 1981 : 1 mm² sous 10 A → dérogation à vérifier (affichette), prise sans terre sous 30 mA → à vérifier', () => {
    const c1 = circuit('mcb', 10, 1, [node('light')], 'Éclairage');
    const c2 = circuit('mcb', 16, 2.5, [node('socket', { earth: false, childSafety: true })], 'Prises');
    const r = invariants(existing(project(c1, c2), '1975-05-01').p);
    expect(r.has('R-CABLE-MIN')[0]).toMatchObject({ status: 'manualCheck', blocking: false });
    expect(r.has('R-SOCKET-EARTH')[0]?.blocking).toBe(false);
    expect(r.out('BE-SECTION-MIN')).not.toBe('satisfied');
  });

  it('installation de 1990 (ancien RGIE) : recommandation de mise à niveau, différentiel AC à vérifier', () => {
    const b = existing(project(circuit('mcb', 16, 2.5, [sock()], 'Prises')), '1990-03-01');
    b.rcd30.props.rcdType = 'AC';
    const r = invariants(b.p);
    expect(r.has('R-OLD-RGIE')).toHaveLength(1);
    expect(r.has('R-RCD-TYPE-A')[0]?.blocking).toBe(false);
    expect(r.out('BE-RCD-TYPE-A')).not.toBe('satisfied');
  });

  it('installation rénovée en plusieurs étapes : nouvelle partie conçue sans 30 mA bloquante ; partie relevée de 2024 « inconnue » ; partie de 1995 non bloquante', () => {
    const b = existing(project(), '1995-01-01');
    const old = circuit('mcb', 16, 2.5, [sock()], 'Prises anciennes');
    const surveyed = circuit('mcb', 16, 2.5, [sock()], 'Prises cuisine 2024', { installedOn: '2024-03-01' });
    const designed = circuit('mcb', 16, 2.5, [sock()], 'Prises extension', { installationKind: 'new' });
    b.board.children.push(old, surveyed, designed);
    const r = invariants(b.p);
    expect(r.has('R-RCD30').find((f) => f.nodeId === designed.id)).toMatchObject({ status: 'nonCompliant', blocking: true });
    expect(r.has('R-RCD30').find((f) => f.nodeId === surveyed.id)).toMatchObject({ status: 'insufficientData', knowledge: 'unknown' });
    expect(r.has('R-RCD30').find((f) => f.nodeId === old.id)?.blocking ?? false).toBe(false);
    expect(r.out('BE-RCD-HIGH-SENSITIVITY')).toBe('notSatisfied');
  });

  it('appartement avec terre commune : au-delà de 30 Ω, non conforme', () => {
    const b = project(circuit('mcb', 16, 2.5, [sock()], 'Prises'));
    b.p.meta.commonEarth = true;
    b.p.measurements.earthResistanceOhm = 45;
    const r = invariants(b.p);
    expect(r.has('R-EARTH-COMMON')).toHaveLength(1);
    expect(r.out('BE-EARTH-RESISTANCE')).toBe('notSatisfied');
  });

  it('réseau 3 × 230 V sans neutre : disjoncteur 1P+N signalé', () => {
    const b = project(circuit('mcb', 16, 2.5, [sock()], 'Prises'));
    b.p.meta.supply = '3 x 230V ~ 50Hz';
    const r = invariants(b.p);
    expect(r.has('R-POLES-NO-NEUTRAL').length).toBeGreaterThan(0);
    expect(r.out('BE-OVERCURRENT-CONDUCTORS')).not.toBe('satisfied');
  });

  it('réseau 3N × 400 V : aucun signalement de pôles', () => {
    const b = project(circuit('mcb', 16, 2.5, [sock()], 'Prises'), circuit('mcb', 16, 2.5, [node('appliance', { applianceType: 'cooktop', power: 7400 })], 'Taque', { poles: '3P+N' }));
    b.p.meta.supply = '3N x 400V ~ 50Hz';
    const r = invariants(b.p);
    expect(r.has('R-POLES-NO-NEUTRAL')).toEqual([]);
  });

  it('installation photovoltaïque (5 kVA) : rappel 7.112.2, exigence à vérifier', () => {
    const r = invariants(project(circuit('mcb', 25, 4, [node('inverter', { inverterType: 'dcAc', power: 5000 }, [node('solarPanel', { power: 6000 })])], 'PV')).p);
    expect(r.has('R-PV-MANUAL')).toHaveLength(1);
    expect(r.out('BE-PV')).toBe('toVerify');
  });

  it('onduleur hybride et batterie : rappel photovoltaïque, jamais « satisfait »', () => {
    const inv = node('inverter', { inverterType: 'dcAc', power: 6000 }, [node('battery'), node('solarPanel', { power: 6000 })]);
    const r = invariants(project(circuit('mcb', 32, 6, [inv], 'Hybride')).p);
    expect(r.has('R-PV-MANUAL')).toHaveLength(1);
    expect(r.out('BE-PV')).not.toBe('satisfied');
  });

  it('borne de recharge (neuve) : rappel 7.22, exigence à vérifier', () => {
    const r = invariants(project(circuit('mcb', 32, 6, [node('appliance', { applianceType: 'evCharger', power: 7400 })], 'Borne')).p);
    expect(r.has('R-EV-MANUAL')).toHaveLength(1);
    expect(r.out('BE-EV-CHARGER')).toBe('toVerify');
  });

  it('tableau secondaire alimenté depuis le tableau principal', () => {
    const b = project();
    const sub = node('protection', { device: 'mcb', ratedCurrent: 32, curve: 'C', poles: '1P+N', circuitName: 'Garage', breakingCapacity: 6 }, [
      node('cable', { section: 6, length: 15 }, [node('board', { name: 'Garage' }, [node('protection', { device: 'rcd', ratedCurrent: 40, residualCurrent: 30, poles: '2P', rcdType: 'A' }, [node('board', {}, [circuit('mcb', 16, 2.5, [sock()], 'Prises garage')])])])]),
    ]);
    b.board.children.push(sub);
    const r = invariants(b.p);
    expect(r.fs.filter((f) => f.blocking)).toEqual([]);
    expect(r.out('BE-RCD-HIGH-SENSITIVITY')).toBe('satisfied');
  });

  it('installation partiellement relevée par IA : valeurs non confirmées → signalées, exigences concernées à vérifier', () => {
    const b = existing(project(circuit('mcb', 20, 2.5, [sock()], 'Prises')), '2010-01-01');
    const prot = b.sub.children.at(-1)!;
    b.p.evidence = emptyEvidence();
    for (const prop of ['ratedCurrent', '@node']) b.p.evidence.provenance.push({ nodeId: prot.id, prop, basis: 'aiInferred', observations: [], confidence: 0.6, at: '2026-12-02T10:00:00.000Z' });
    const r = invariants(b.p);
    expect(r.has('R-UNCONFIRMED').length).toBeGreaterThan(0);
    expect(r.out('BE-SECTION-RATING')).toBe('toVerify');
  });

  it('installation dont plusieurs caractéristiques restent inconnues : jamais « satisfaite » sur l’inconnu', () => {
    const c = circuit('mcb', 16, 2.5, [node('socket', { childSafety: true })], 'Prises');
    delete c.children[0].children[0].props.earth;
    delete c.children[0].props.section;
    const b = existing(project(c), undefined);
    delete b.p.meta.earthing;
    delete b.rcd30.props.residualCurrent;
    delete b.p.measurements.earthResistanceOhm;
    const r = invariants(b.p);
    expect(r.has('R-EARTHING-UNKNOWN')).toHaveLength(1);
    for (const id of ['BE-TOOL-CONTEXT', 'BE-SECTION-MIN', 'BE-RCD-HIGH-SENSITIVITY', 'BE-EARTH-RESISTANCE', 'BE-SOCKET-EARTH']) expect(r.out(id), id).not.toBe('satisfied');
  });
});
