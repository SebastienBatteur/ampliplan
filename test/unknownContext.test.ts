/**
 * Point 6 de la revue du 29/11/2026 : un régime de terre ou une nature de travaux (neuve / existante) inconnus ne sont
 * jamais remplacés par « TT » ou « neuve ». Ils restent inconnus, un constat bloquant demande de les préciser, et le
 * contrôle applique en attendant la règle la plus stricte (installation neuve).
 */
import { describe, expect, it } from 'vitest';
import { migrateProject } from '../src/model/migrate';
import { createNode, emptyProject } from '../src/model/tree';
import { checkProject } from '../src/rules';
import { importDraadwijs } from '../src/import/draadwijs';
import { importPlanelec } from '../src/import/planelec';
import { importTrikker } from '../src/import/trikker';
import type { Project } from '../src/model/types';

const oldFile = () => {
  const p = JSON.parse(JSON.stringify(emptyProject())) as Record<string, unknown> & { meta: Record<string, unknown> };
  delete p.meta.earthing;
  delete p.meta.installationKind;
  return p;
};
const ids = (p: Project) => checkProject(p).map((f) => f.ruleId);
const finding = (p: Project, id: string) => checkProject(p).find((f) => f.ruleId === id);

describe('régime de terre et nature des travaux inconnus', () => {
  it('ancien fichier sans régime ni nature : les deux restent inconnus (pas de TT ni de « neuve » supposés)', () => {
    const { project } = migrateProject(oldFile());
    expect(project.meta.earthing).toBeUndefined();
    expect(project.meta.installationKind).toBeUndefined();
  });

  it('régime inconnu : constat bloquant qui demande de le préciser', () => {
    const { project } = migrateProject(oldFile());
    const f = finding(project, 'R-EARTHING-UNKNOWN');
    expect(f?.blocking).toBe(true);
    expect(f?.status).toBe('insufficientData');
  });

  it('nature inconnue : constat bloquant, et contrôle de la règle la plus stricte (installation neuve) en attendant', () => {
    const { project } = migrateProject(oldFile());
    expect(finding(project, 'R-KIND-UNKNOWN')?.blocking).toBe(true);
    // Même projet déclaré existant : la donnée manquante d'une partie existante n'est pas bloquante
    const existing = { ...project, meta: { ...project.meta, installationKind: 'existing' as const } };
    const strict = finding(project, 'R-DOC-NUMBER') ?? finding(project, 'R-DOC-INSTALLER');
    expect(strict?.blocking).toBe(true);
    const lax = finding(existing, strict!.ruleId);
    expect(lax?.blocking).toBe(false);
  });

  it('régime et nature connus : aucun des deux constats', () => {
    const p = emptyProject();
    expect(ids(p)).not.toContain('R-EARTHING-UNKNOWN');
    expect(ids(p)).not.toContain('R-KIND-UNKNOWN');
  });

  it('import Draadwijs : régime non reconnu → inconnu, régime TN reconnu → TN', () => {
    const base = { id: 'p', version: 3, project: { naam: 'Essai' }, root: { id: 'r', type: 'aansluiting', props: { net: '2P 230V' }, children: [] }, plan: { floors: [] } };
    expect(importDraadwijs(JSON.stringify(base)).project.meta.earthing).toBeUndefined();
    const tn = { ...base, root: { ...base.root, props: { net: '2P 230V', netsysteem: 'TN' } } };
    expect(importDraadwijs(JSON.stringify(tn)).project.meta.earthing).toBe('TN');
  });

  it('import PlanElec sans régime : inconnu', () => {
    const doc = { format: 'planelec-sketch', version: 2, title: 'Essai', meta: {}, singleLine: { root: { id: 'sup', family: 'supply', props: { supply: '2x230V' }, children: [] } } };
    const p = importPlanelec(JSON.stringify(doc)).project;
    expect(p.meta.earthing).toBeUndefined();
  });

  it('import Trikker (le fichier ne donne pas le régime) : inconnu', () => {
    const xml = '<?xml version="1.0" encoding="utf-8"?><Document><RootNodes /><Grondplan><Pages><GrondplanPage Id="p1"><GrondplanElementen></GrondplanElementen></GrondplanPage></Pages></Grondplan></Document>';
    const { project } = importTrikker(xml, 'a.trik');
    expect(project.meta.earthing).toBeUndefined();
    expect(project.meta.installationKind).toBe('existing');
  });
});

/** Point 5 : câble sous un onduleur, un panneau ou une batterie, nature du courant non renseignée. */
describe('nature du courant (AC/DC) inconnue', () => {
  function pv(current?: 'ac' | 'dc') {
    const p = emptyProject();
    const board = p.roots[0].children[0].children[0].children[0];
    const group = board.children.find((c) => c.kind === 'protection')!.children[0];
    const dcCable = createNode('cable', current ? { section: 1, current } : { section: 1 });
    dcCable.children.push(createNode('solarPanel'));
    const inverter = createNode('inverter');
    inverter.children.push(dcCable);
    const prot = createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', circuitName: 'PV' });
    const acCable = createNode('cable', { section: 2.5, current: 'ac' });
    acCable.children.push(inverter);
    prot.children.push(acCable);
    group.children.push(prot);
    return { p, dcCable };
  }
  it('nature non renseignée : constat « à préciser », bloquant en conception, plus de silence', () => {
    const { p, dcCable } = pv();
    const f = checkProject(p).find((x) => x.ruleId === 'R-CABLE-CURRENT-UNKNOWN' && x.nodeId === dcCable.id);
    expect(f?.status).toBe('insufficientData');
    expect(f?.blocking).toBe(true);
  });
  it('nature saisie (DC ou AC) : pas de constat de nature', () => {
    for (const c of ['dc', 'ac'] as const) expect(checkProject(pv(c).p).some((x) => x.ruleId === 'R-CABLE-CURRENT-UNKNOWN'), c).toBe(false);
  });
  it('nature saisie AC : les contrôles de section s’appliquent (1 mm² en circuit de puissance)', () => {
    const { p, dcCable } = pv('ac');
    expect(checkProject(p).some((x) => x.ruleId === 'R-CABLE-MIN' && x.nodeId === dcCable.id)).toBe(true);
  });
});

