// @vitest-environment node
/**
 * Relevé et travaux séparés (ADR-0010, décision 3) : sur une partie relevée, une correction en un clic ne modifie
 * jamais l'état relevé ; elle devient une correction proposée. Le constat reste jusqu'à la confirmation des travaux.
 */
import { describe, expect, it } from 'vitest';
import { checkProject, isSurveyNode } from '../src/rules';
import { fixesFor } from '../src/rules/fixes';
import { completeCorrection, correctionsFor, projectedProject, proposeCorrection, proposedCorrections, withdrawCorrection } from '../src/assist/corrections';
import { pruneEvidence } from '../src/assist/evidence';
import { createNode as baseNode, emptyProject, walk } from '../src/model/tree';
import { parseProjectText } from '../src/model/migrate';
import type { ElNode, Project } from '../src/model/types';

/** Élément et ses enfants. */
const createNode = (kind: Parameters<typeof baseNode>[0], props: ElNode['props'] = {}, children: ElNode[] = []): ElNode => ({ ...baseNode(kind, props), children });

const NOW = '2026-11-28T10:00:00.000Z';
const LATER = '2026-12-02T15:00:00.000Z';

/** Tableau avec un 30 mA, un circuit de prises (une prise sans terre) et la barrette de terre. */
function installation(kind: 'existing' | 'new'): { p: Project; board: ElNode; rcd30: ElNode; sockets: ElNode; socket: ElNode } {
  const p = emptyProject();
  p.meta.installationKind = kind;
  if (kind === 'existing') p.meta.installationDate = '1998-01-01';
  p.meta.installer = { name: 'Installateur Essai', address: {} };
  const board = p.roots[0].children[0].children[0].children[0];
  board.children.push(createNode('earthBar', {}, [createNode('earth')]));
  const socket = createNode('socket', { earth: false, childSafety: true });
  const sockets = createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises' }, [createNode('cable', { section: 2.5 }, [socket])]);
  const rcd30 = board.children.find((c) => c.kind === 'protection')!;
  rcd30.children[0].children.push(sockets);
  return { p, board, rcd30, sockets, socket };
}

const finding = (p: Project, ruleId: string, nodeId: string) => checkProject(p).find((f) => f.ruleId === ruleId && f.nodeId === nodeId);
const node = (p: Project, id: string) => [...walk(p.roots)].find((x) => x.node.id === id)?.node;

describe('Correction d’un constat sur une partie relevée', () => {
  it('proposer ne modifie pas le relevé ; le constat reste ; l’état projeté est corrigé', () => {
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    expect(f).toBeDefined();
    const [fix] = fixesFor(f, p);
    expect(isSurveyNode(p, socket.id)).toBe(true);
    const q = proposeCorrection(p, f, fix, NOW);
    expect(JSON.stringify(q.roots)).toBe(JSON.stringify(p.roots));
    expect(finding(q, 'R-SOCKET-EARTH', socket.id)).toBeDefined();
    const [c] = correctionsFor(q, 'R-SOCKET-EARTH', socket.id);
    expect(c).toMatchObject({ status: 'proposed', at: NOW, text: { key: 'fix.earth' }, changes: [{ op: 'set', nodeId: socket.id, prop: 'earth', value: true, previous: false }] });
    expect(q.evidence!.history.at(-1)).toMatchObject({ action: 'propose', refs: { correction: c.id } });
    // État projeté : relevé + correction proposée (jamais enregistré comme état de l'installation)
    const projected = projectedProject(q);
    expect(finding(projected, 'R-SOCKET-EARTH', socket.id)).toBeUndefined();
    expect(node(q, socket.id)!.props.earth).toBe(false);
  });

  it('travaux réalisés : l’arbre est modifié, la valeur confirmée (origine, auteur, date), l’historique garde avant / après', () => {
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    const id = proposedCorrections(q)[0].id;
    q = completeCorrection(q, id, LATER);
    expect(node(q, socket.id)!.props.earth).toBe(true);
    expect(finding(q, 'R-SOCKET-EARTH', socket.id)).toBeUndefined();
    expect(q.evidence!.corrections!.find((c) => c.id === id)).toMatchObject({ status: 'done', decidedAt: LATER, by: 'Installateur Essai' });
    expect(q.evidence!.provenance.find((x) => x.nodeId === socket.id && x.prop === 'earth')).toMatchObject({ basis: 'confirmed', origin: 'proposed', by: 'Installateur Essai', at: LATER });
    expect(q.evidence!.history.at(-1)).toMatchObject({ action: 'works', refs: { correction: id, nodeId: socket.id, prop: 'earth' }, before: false, after: true });
    expect(proposedCorrections(q)).toEqual([]);
  });

  it('valeur historique corrigée par les travaux : elle quitte la liste « à confirmer »', () => {
    const { p, socket } = installation('existing');
    delete p.meta.provenanceSince;
    const old = parseProjectText(JSON.stringify(p)).project;
    expect(old.evidence!.historic!.some((h) => h.nodeId === socket.id && h.prop === 'earth')).toBe(true);
    const f = finding(old, 'R-SOCKET-EARTH', socket.id)!;
    let q = proposeCorrection(old, f, fixesFor(f, old)[0], NOW);
    expect(q.evidence!.historic!.some((h) => h.nodeId === socket.id && h.prop === 'earth')).toBe(true);
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    expect(q.evidence!.historic!.some((h) => h.nodeId === socket.id && h.prop === 'earth')).toBe(false);
    expect(q.evidence!.historic!.some((h) => h.nodeId === socket.id && h.prop === 'childSafety')).toBe(true);
  });

  it('retirer : rien ne change dans l’arbre ; proposer à nouveau remplace la proposition en attente', () => {
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    const fix = fixesFor(f, p)[0];
    let q = proposeCorrection(p, f, fix, NOW);
    q = proposeCorrection(q, f, fix, LATER);
    expect(proposedCorrections(q)).toHaveLength(1);
    expect(q.evidence!.corrections!.map((c) => c.status)).toEqual(['superseded', 'proposed']);
    q = withdrawCorrection(q, proposedCorrections(q)[0].id, LATER);
    expect(proposedCorrections(q)).toEqual([]);
    expect(q.evidence!.corrections!.at(-1)!.status).toBe('withdrawn');
    expect(JSON.stringify(q.roots)).toBe(JSON.stringify(p.roots));
    // Plus rien à confirmer : sans effet
    expect(completeCorrection(q, q.evidence!.corrections!.at(-1)!.id, LATER)).toBe(q);
  });

  it('élément supprimé : la correction proposée est remplacée (superseded)', () => {
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    const q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    const alive = new Set([...walk(q.roots)].map((x) => x.node.id).filter((id) => id !== socket.id));
    expect(pruneEvidence(q.evidence!, alive).corrections![0].status).toBe('superseded');
  });

  it('différentiel choisi supprimé (le circuit existe encore) : la correction proposée est remplacée', () => {
    const { p, board, rcd30, sockets } = installation('existing');
    rcd30.children[0].children = [];
    board.children.splice(board.children.length - 1, 0, sockets);
    sockets.props.wetRoom = 'yes';
    p.meta.survey = { rcd30: 'absent' };
    const f = finding(p, 'R-RCD30', sockets.id)!;
    const fix = fixesFor(f, p)[0];
    expect(fix.changes).toEqual([{ op: 'moveUnder30', nodeId: sockets.id, boardId: board.id, rcdId: rcd30.id }]);
    const q = proposeCorrection(p, f, fix, NOW);
    const all = [...walk(q.roots)].map((x) => x.node.id);
    expect(pruneEvidence(q.evidence!, new Set(all)).corrections![0].status).toBe('proposed');
    expect(pruneEvidence(q.evidence!, new Set(all.filter((id) => id !== rcd30.id))).corrections![0].status).toBe('superseded');
  });

  it('circuit hors 30 mA (relevé) : proposé sans déplacement ; travaux → nouveau 30 mA confirmé, avant la terre', () => {
    const { p, board, rcd30, sockets } = installation('existing');
    // Le circuit est sorti du 30 mA, qui est plein (8 circuits)
    const group = rcd30.children[0];
    group.children = [];
    for (let i = 0; i < 8; i++) group.children.push(createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', circuitName: 'C' + i }, [createNode('cable', { section: 1.5 }, [createNode('light')])]));
    board.children.splice(board.children.length - 1, 0, sockets);
    // Salle de bains (30 mA exigé) ; relevé : absence de 30 mA en amont constatée
    sockets.props.wetRoom = 'yes';
    p.meta.survey = { rcd30: 'absent' };
    const f = finding(p, 'R-RCD30', sockets.id);
    expect(f).toBeDefined();
    const fix = fixesFor(f!, p)[0];
    expect(fix).toMatchObject({ label: 'fix.new30', changes: [{ op: 'moveUnder30', nodeId: sockets.id, boardId: board.id }] });
    let q = proposeCorrection(p, f!, fix, NOW);
    expect(JSON.stringify(q.roots)).toBe(JSON.stringify(p.roots));
    expect(finding(q, 'R-RCD30', sockets.id)).toBeDefined();
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    expect(finding(q, 'R-RCD30', sockets.id)).toBeUndefined();
    const qb = q.roots[0].children[0].children[0].children[0];
    expect(qb.children.at(-1)!.kind).toBe('earthBar');
    const before = new Set([...walk(p.roots)].map((x) => x.node.id));
    const added = [...walk(q.roots)].map((x) => x.node).filter((n) => !before.has(n.id));
    expect(added.map((n) => n.kind).sort()).toEqual(['board', 'protection']);
    const prov = q.evidence!.provenance;
    for (const n of added) expect(prov.find((x) => x.nodeId === n.id && x.prop === '@node')).toMatchObject({ basis: 'confirmed', origin: 'proposed' });
    expect(prov.find((x) => x.nodeId === sockets.id && x.prop === '@parent')).toMatchObject({ basis: 'confirmed', origin: 'proposed' });
  });

  it('conception : élément hors relevé, la correction reste directe', () => {
    const { p, socket } = installation('new');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    expect(isSurveyNode(p, socket.id)).toBe(false);
    const q = fixesFor(f, p)[0].apply(p);
    expect(node(q, socket.id)!.props.earth).toBe(true);
  });
});

describe('Aller-retour .voltaplan : corrections proposées conservées', () => {
  it('une correction proposée survit à l’enregistrement et à la relecture', async () => {
    const { AssetStore, MemoryAssetBackend } = await import('../src/format/assets');
    const { AssetSession } = await import('../src/format/session');
    const { openProjectData, serializeProject } = await import('../src/io/projectData');
    const session = () => {
      const store = new AssetStore(new MemoryAssetBackend());
      return new AssetSession(() => store);
    };
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    const q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    const blob = (await serializeProject(q, undefined, session()))!;
    const back = (await openProjectData(blob, 'releve.voltaplan', session(), { background: false })).project;
    expect(back.evidence!.corrections).toEqual(q.evidence!.corrections);
    expect(node(back, socket.id)!.props.earth).toBe(false);
    expect(finding(back, 'R-SOCKET-EARTH', socket.id)).toBeDefined();
  });
});

describe('Relecture du 29/11 : corrections et mesures', () => {
  it('prise de relevé dont la terre est inconnue : aucune correction en un clic (la donnée se renseigne)', () => {
    const { p, socket } = installation('existing');
    delete socket.props.earth;
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    expect(f.knowledge).toBe('unknown');
    expect(fixesFor(f, p)).toEqual([]);
  });

  it('30 mA à 7 circuits et deux circuits à y ranger : la seconde proposition ne promet pas une 9e place', () => {
    const { p, board, rcd30 } = installation('existing');
    const group = rcd30.children[0];
    group.children = [];
    for (let i = 0; i < 7; i++) group.children.push(createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', circuitName: 'C' + i }, [createNode('cable', { section: 1.5 }, [createNode('light')])]));
    const out = [0, 1].map((i) => {
      const c = createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Bain ' + i, wetRoom: 'yes' }, [createNode('cable', { section: 2.5 }, [createNode('socket', { earth: true, childSafety: true })])]);
      board.children.splice(board.children.length - 1, 0, c);
      return c;
    });
    p.meta.survey = { rcd30: 'absent' };
    let q = p;
    const f0 = finding(q, 'R-RCD30', out[0].id)!;
    expect(fixesFor(f0, q)[0]).toMatchObject({ label: 'fix.moveUnder30', params: { count: 8 } });
    q = proposeCorrection(q, f0, fixesFor(f0, q)[0], NOW);
    const f1 = finding(q, 'R-RCD30', out[1].id)!;
    expect(fixesFor(f1, q)[0]).toMatchObject({ label: 'fix.new30' });
    q = proposeCorrection(q, f1, fixesFor(f1, q)[0], NOW);
    for (const c of proposedCorrections(q)) q = completeCorrection(q, c.id, LATER);
    expect(checkProject(q).some((x) => x.ruleId === 'R-RCD30-MAX')).toBe(false);
  });

  it('applyChanges : différentiel choisi plein entre-temps → un nouveau 30 mA', () => {
    const { p, board, rcd30, sockets } = installation('existing');
    rcd30.children[0].children = [];
    board.children.splice(board.children.length - 1, 0, sockets);
    sockets.props.wetRoom = 'yes';
    p.meta.survey = { rcd30: 'absent' };
    const f = finding(p, 'R-RCD30', sockets.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    // Le 30 mA se remplit à la main (8 circuits) avant la confirmation des travaux
    const g = [...walk(q.roots)].find((x) => x.node.id === rcd30.id)!.node.children[0];
    for (let i = 0; i < 8; i++) g.children.push(createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', circuitName: 'X' + i }, [createNode('cable', { section: 1.5 }, [createNode('light')])]));
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    const rcds = [...walk(q.roots)].map((x) => x.node).filter((n) => n.kind === 'protection' && n.props.residualCurrent === 30);
    expect(rcds).toHaveLength(2);
    expect(checkProject(q).some((x) => x.ruleId === 'R-RCD30-MAX')).toBe(false);
  });

  it('circuit déplacé à la main sous un 30 mA avant la confirmation : la proposition est remplacée, rien n’est appliqué', () => {
    const { p, board, rcd30, sockets } = installation('existing');
    rcd30.children[0].children = [];
    board.children.splice(board.children.length - 1, 0, sockets);
    sockets.props.wetRoom = 'yes';
    p.meta.survey = { rcd30: 'absent' };
    const f = finding(p, 'R-RCD30', sockets.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    const b = q.roots[0].children[0].children[0].children[0];
    const moved = b.children.find((c) => c.id === sockets.id)!;
    b.children = b.children.filter((c) => c.id !== sockets.id);
    b.children.find((c) => c.id === rcd30.id)!.children[0].children.push(moved);
    const before = JSON.stringify(q.roots);
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    expect(JSON.stringify(q.roots)).toBe(before);
    expect(q.evidence!.corrections![0].status).toBe('superseded');
  });

  it('travaux : valeur modifiée à la main depuis la proposition → rien n’est écrasé (revue du 29/11, point 2)', () => {
    const { p, socket } = installation('existing');
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    [...walk(q.roots)].find((x) => x.node.id === socket.id)!.node.props.earth = 'unknown' as unknown as boolean;
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    expect(node(q, socket.id)!.props.earth).toBe('unknown');
    expect(q.evidence!.history.at(-1)).toMatchObject({ action: 'dismiss', note: 'edited' });
  });
});
