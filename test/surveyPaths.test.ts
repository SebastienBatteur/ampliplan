/**
 * Une donnée inconnue d'un relevé reste inconnue sur chaque chemin (ADR-0010, décision 9) : duplication, travaux
 * réalisés, migration d'un ancien fichier, acceptation d'une lecture de photo, liste des circuits (CSV), dossier
 * imprimé, export Eendraadschema. Les imports ont leurs propres tests (test/import*.test.ts, test/importSurvey.ts).
 */
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { useStore } from '../src/store';
import { createNode, emptyProject, findNode, walk } from '../src/model/tree';
import { SURVEY_UNSET } from '../src/model/schema';
import { parseProjectText } from '../src/model/migrate';
import { checkProject } from '../src/rules';
import { fixesFor } from '../src/rules/fixes';
import { completeCorrection, proposeCorrection, proposedCorrections } from '../src/assist/corrections';
import { decide } from '../src/assist/apply';
import { emptyEvidence, type Proposal } from '../src/assist/evidence';
import { circuitCsv, circuitRows } from '../src/print/circuitList';
import { makeLabelFn } from '../src/ui/labels';
import { exportEendraadschema } from '../src/export/eendraadschema';
import { computeNumbering } from '../src/model/tree';
import { translate } from '../src/i18n';
import type { ElNode, Project } from '../src/model/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const NOW = '2026-11-29T01:00:00.000Z';

/** Relevé (installation existante de 1998) : une protection, son câble et une prise, sans aucune valeur. */
function survey(): { p: Project; prot: ElNode; cable: ElNode; socket: ElNode } {
  const p = emptyProject();
  p.meta.installationKind = 'existing';
  p.meta.installationDate = '1998-01-01';
  const socket = createNode('socket', {}, { survey: true });
  const cable = { ...createNode('cable', {}, { survey: true }), children: [socket] };
  const prot = { ...createNode('protection', { circuitName: 'Prises' }, { survey: true }), children: [cable] };
  p.roots[0].children[0].children[0].children[0].children.push(prot);
  return { p, prot, cable, socket };
}

const unsetOn = (n: ElNode | undefined) => (SURVEY_UNSET[n!.kind] ?? []).filter((k) => n!.props[k] !== undefined);

describe('Relevé : une donnée inconnue reste inconnue sur chaque chemin', () => {
  it('duplication (magasin) : la copie n’a pas plus de valeurs que l’original', () => {
    const { p, prot } = survey();
    act(() => useStore.getState().loadProject(p, 'releve.ampliplan'));
    act(() => useStore.getState().duplicate(prot.id));
    const q = useStore.getState().project;
    const copies = [...walk(q.roots)].map((x) => x.node).filter((n) => n.kind === 'protection' && n.props.circuitName === 'Prises');
    expect(copies).toHaveLength(2);
    for (const c of copies) for (const n of [c, ...[...walk(c.children)].map((x) => x.node)]) expect(unsetOn(n), n.kind).toEqual([]);
  });

  it('travaux réalisés : seule la propriété corrigée est écrite', () => {
    const { p, socket } = survey();
    socket.props.earth = false;
    const f = checkProject(p).find((x) => x.ruleId === 'R-SOCKET-EARTH' && x.nodeId === socket.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    q = completeCorrection(q, proposedCorrections(q)[0].id, NOW);
    const s = findNode(q.roots, socket.id)!;
    expect(s.props.earth).toBe(true);
    expect(s.props.childSafety).toBeUndefined();
    const before = new Map([...walk(p.roots)].map((x) => [x.node.id, x.node.props]));
    for (const { node } of walk(q.roots)) if (node.id !== socket.id) expect(node.props).toEqual(before.get(node.id));
  });

  it('migration d’un ancien fichier de relevé incomplet : rien n’est ajouté', () => {
    const { p, prot, cable, socket } = survey();
    delete p.meta.provenanceSince;
    const q = parseProjectText(JSON.stringify(p)).project;
    for (const n of [prot, cable, socket]) expect(findNode(q.roots, n.id)!.props).toEqual(n.props);
  });

  it('lecture de photo acceptée : seules les valeurs lues sont écrites (aucun défaut)', () => {
    const { p } = survey();
    const board = p.roots[0].children[0].children[0].children[0];
    const prop: Proposal = {
      id: 'prp_1',
      batch: 'b1',
      purpose: 'reconstruction',
      change: { op: 'createNode', tempKey: 'p_x', parent: { nodeId: board.id }, kind: 'protection', props: { device: 'mcb', ratedCurrent: 16 } },
      basis: 'aiInferred',
      confidence: 0.9,
      critical: false,
      observations: [],
      status: 'pending',
      text: { key: 'x' },
    };
    const q = decide({ ...p, evidence: { ...emptyEvidence(), proposals: [prop] } }, { accept: ['prp_1'] }, NOW);
    const id = q.evidence!.proposals[0].createdNodeId!;
    expect(findNode(q.roots, id)!.props).toEqual({ device: 'mcb', ratedCurrent: 16 });
  });

  it('liste des circuits et CSV : protection et câble inconnus restent vides', () => {
    const { p } = survey();
    const numbering = computeNumbering(p.roots);
    const row = circuitRows(p, numbering, makeLabelFn(p, numbering, 'fr', t)).find((r) => r.name === 'Prises')!;
    expect(row.protection).toBe('');
    expect(row.cable).toBe('—');
    expect(circuitCsv([row], t)).not.toMatch(/\d+ A|mm²|1P\+N|C\d/);
  });

  it('export Eendraadschema : pôles et sensibilité inconnus vides, prise de relevé jamais « avec terre » supposée', () => {
    const { p } = survey();
    const doc = JSON.parse(exportEendraadschema(p).slice(exportEendraadschema(p).indexOf('{'))) as { data: { props: Record<string, unknown> }[] };
    const kring = doc.data.find((d) => d.props.naam === 'Prises' || d.props.type === 'Kring');
    const breaker = doc.data.find((d) => d.props.bescherming === 'automatisch' && d.props.amperage === '');
    expect(breaker?.props.aantal_polen).toBe('');
    const sock = doc.data.find((d) => d.props.type === 'Contactdoos')!;
    expect(sock.props.is_geaard).toBe(false);
    expect(sock.props.is_kinderveilig).toBe(false);
    expect(kring).toBeDefined();
  });

  it('export Eendraadschema en conception : prise par défaut avec terre (inchangé)', () => {
    const p = emptyProject();
    const socket = createNode('socket');
    delete socket.props.earth;
    const cable = { ...createNode('cable'), children: [socket] };
    p.roots[0].children[0].children[0].children[0].children.push({ ...createNode('protection'), children: [cable] });
    const out = exportEendraadschema(p);
    const doc = JSON.parse(out.slice(out.indexOf('{'))) as { data: { props: Record<string, unknown> }[] };
    expect(doc.data.find((d) => d.props.type === 'Contactdoos')!.props.is_geaard).toBe(true);
  });
});
