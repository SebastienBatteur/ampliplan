/**
 * Schéma TN-C (RGIE 4.2.3.4 b.3, p. 92) : interdit dans les installations domestiques et pour le circuit dédié d'une
 * borne de charge. Dérogation pour les circuits existants dont l'exécution est entamée avant le 1/4/2026 (4.2.3.4 e ;
 * 6.5.8.2, 5.1) : à vérifier, jamais acquise.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { createNode as baseNode, emptyProject } from '../src/model/tree';
import { migrateProject } from '../src/model/migrate';
import type { ElNode, NodeKind, Project, TnVariant } from '../src/model/types';

const createNode = (kind: NodeKind, props: ElNode['props'] = {}, children: ElNode[] = []): ElNode => ({ ...baseNode(kind, props), children });

const tnc = (p: Project) => checkProject(p).filter((f) => f.ruleId === 'R-TNC');
function tn(variant?: TnVariant, kind: 'new' | 'existing' = 'new', date?: string): Project {
  const p = emptyProject();
  p.meta.earthing = 'TN';
  p.meta.tnVariant = variant;
  p.meta.installationKind = kind;
  if (date) p.meta.installationDate = date;
  return p;
}

describe('R-TNC — schéma TN-C (4.2.3.4 b.3)', () => {
  it('installation neuve en TN-C : non conforme, bloquant', () => {
    expect(tnc(tn('TN-C'))[0]).toMatchObject({ status: 'nonCompliant', blocking: true });
  });
  it('TN-S et TN-C-S sans borne : rien', () => {
    expect(tnc(tn('TN-S'))).toEqual([]);
    expect(tnc(tn('TN-C-S'))).toEqual([]);
  });
  it('schéma TT ou IT : rien, même avec une variante restée d’un ancien choix', () => {
    const p = tn('TN-C');
    p.meta.earthing = 'TT';
    expect(tnc(p)).toEqual([]);
  });
  it('TN sans variante : donnée manquante', () => {
    expect(tnc(tn())[0]).toMatchObject({ status: 'insufficientData', params: { variant: 'unknown' } });
  });
  it('existante, commencée avant le 1/4/2026 : dérogation possible, à vérifier', () => {
    expect(tnc(tn('TN-C', 'existing', '2010-05-01'))[0]).toMatchObject({
      status: 'manualCheck',
      params: { variant: 'old' },
      derogation: { reference: '4.2.3.4 e ; 6.5.8.2, 5.1' },
    });
  });
  it('existante d’avant 2026, mais un circuit ajouté en 2026-12 : ce circuit est non conforme, bloquant', () => {
    const p = tn('TN-C', 'existing', '2010-05-01');
    const board = p.roots[0].children[0].children[0].children[0];
    const added = createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', installedOn: '2026-12-01' }, [createNode('cable', { section: 2.5 }, [createNode('socket', {})])]);
    board.children.push(added);
    const f = tnc(p);
    expect(f.find((x) => x.nodeId === added.id)).toMatchObject({ status: 'nonCompliant', params: { variant: 'circuit' } });
    expect(f.find((x) => !x.nodeId)).toMatchObject({ status: 'manualCheck', params: { variant: 'old' } });
  });
  it('TN-C-S avec deux bornes : une vérification par borne', () => {
    const p = tn('TN-C-S');
    const board = p.roots[0].children[0].children[0].children[0];
    board.children.push(createNode('appliance', { applianceType: 'evCharger' }), createNode('appliance', { applianceType: 'evCharger' }));
    expect(tnc(p).filter((x) => x.params?.variant === 'ev')).toHaveLength(2);
  });
  it('existante, commencée le 1/4/2026 : non conforme', () => {
    expect(tnc(tn('TN-C', 'existing', '2026-04-01'))[0]).toMatchObject({ status: 'nonCompliant' });
  });
  it('existante sans date : à vérifier', () => {
    expect(tnc(tn('TN-C', 'existing'))[0]).toMatchObject({ status: 'manualCheck', params: { variant: 'date' } });
  });
  it('TN-C-S avec une borne : séparation du PEN à vérifier, sur la borne', () => {
    const p = tn('TN-C-S');
    const ev = createNode('appliance', { applianceType: 'evCharger' });
    p.roots[0].children[0].children[0].children[0].children.push(ev);
    expect(tnc(p)[0]).toMatchObject({ status: 'manualCheck', nodeId: ev.id, params: { variant: 'ev' } });
  });
  it('fichier : la variante est relue', () => {
    const p = tn('TN-C-S');
    expect(migrateProject(JSON.parse(JSON.stringify(p))).project.meta.tnVariant).toBe('TN-C-S');
  });
});
