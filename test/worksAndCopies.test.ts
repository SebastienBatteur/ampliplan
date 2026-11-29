// @vitest-environment node
/**
 * Revue du 29/11/2026 :
 *  - point 3 : « Travaux réalisés » ne confirme, pour le matériel ajouté, que son existence et les valeurs que la
 *    correction exigeait ; les autres valeurs (calibre, type, pôles…) restent à vérifier sur place ;
 *  - point 7 : la copie d'un élément relevé n'hérite pas de la confirmation de l'original ; ses valeurs deviennent
 *    « déduites (copie) ». Une copie dans un projet de conception reste inchangée.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { fixesFor } from '../src/rules/fixes';
import { completeCorrection, proposeCorrection, proposedCorrections } from '../src/assist/corrections';
import { copyProvenance } from '../src/assist/apply';
import { emptyEvidence } from '../src/assist/evidence';
import { unconfirmedByNode } from '../src/assist/unconfirmed';
import { cloneWithNewIds, createNode as baseNode, emptyProject, insertChild, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';

const createNode = (kind: Parameters<typeof baseNode>[0], props: ElNode['props'] = {}, children: ElNode[] = []): ElNode => ({ ...baseNode(kind, props), children });
const NOW = '2026-11-28T10:00:00.000Z';
const LATER = '2026-12-02T15:00:00.000Z';

function installation(kind: 'existing' | 'new') {
  const p = emptyProject();
  p.meta.installationKind = kind;
  if (kind === 'existing') p.meta.installationDate = '1998-01-01';
  p.meta.installer = { name: 'Installateur Essai', address: {} };
  const board = p.roots[0].children[0].children[0].children[0];
  board.children.push(createNode('earthBar', {}, [createNode('earth')]));
  const socket = createNode('socket', { earth: true, childSafety: true });
  const sockets = createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises' }, [createNode('cable', { section: 2.5 }, [socket])]);
  const rcd30 = board.children.find((c) => c.kind === 'protection')!;
  return { p, board, rcd30, sockets, socket };
}

describe('point 3 : matériel posé par les travaux', () => {
  function worksOnNew30() {
    const { p, board, rcd30, sockets } = installation('existing');
    const group = rcd30.children[0];
    group.children = [];
    for (let i = 0; i < 8; i++) group.children.push(createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N', circuitName: 'C' + i }, [createNode('cable', { section: 1.5 }, [createNode('light')])]));
    board.children.splice(board.children.length - 1, 0, sockets);
    sockets.props.wetRoom = 'yes';
    p.meta.survey = { rcd30: 'absent' };
    const f = checkProject(p).find((x) => x.ruleId === 'R-RCD30' && x.nodeId === sockets.id)!;
    let q = proposeCorrection(p, f, fixesFor(f, p)[0], NOW);
    q = completeCorrection(q, proposedCorrections(q)[0].id, LATER);
    const before = new Set([...walk(p.roots)].map((x) => x.node.id));
    const rcd = [...walk(q.roots)].map((x) => x.node).find((n) => !before.has(n.id) && n.kind === 'protection')!;
    return { q, rcd };
  }
  const prov = (q: Project, nodeId: string, prop: string) => q.evidence!.provenance.find((x) => x.nodeId === nodeId && x.prop === prop);

  it('existence et sensibilité exigée (30 mA) : confirmées', () => {
    const { q, rcd } = worksOnNew30();
    expect(prov(q, rcd.id, '@node')).toMatchObject({ basis: 'confirmed', origin: 'proposed' });
    expect(prov(q, rcd.id, 'residualCurrent')).toMatchObject({ basis: 'confirmed', origin: 'proposed' });
    expect(prov(q, rcd.id, 'device')).toMatchObject({ basis: 'confirmed', origin: 'proposed' });
  });

  it('calibre, type et pôles choisis par l’outil : à vérifier (proposés, non confirmés)', () => {
    const { q, rcd } = worksOnNew30();
    for (const k of ['ratedCurrent', 'rcdType', 'poles']) expect(prov(q, rcd.id, k), k).toMatchObject({ basis: 'proposed' });
    expect(unconfirmedByNode(q).get(rcd.id)).toEqual(expect.arrayContaining(['ratedCurrent', 'rcdType']));
    expect(checkProject(q).some((f) => f.ruleId === 'R-UNCONFIRMED' && f.nodeId === rcd.id)).toBe(true);
  });
});

describe('point 7 : copie d’un élément confirmé', () => {
  function copyOf(kind: 'existing' | 'new') {
    const { p, rcd30, sockets, socket } = installation(kind);
    rcd30.children[0].children.push(sockets);
    p.evidence = { ...emptyEvidence(), provenance: [{ nodeId: socket.id, prop: 'earth', basis: 'confirmed', origin: 'observed', observations: [], confidence: 1, at: NOW }] };
    const ids = new Map<string, string>();
    const copy = cloneWithNewIds(sockets, ids);
    const q = copyProvenance({ ...p, roots: insertChild(p.roots, rcd30.children[0].id, copy, 1) }, ids);
    return { q, copyId: ids.get(socket.id)!, socket };
  }

  it('partie relevée : la valeur confirmée de l’original devient « déduite (copie) » sur la copie', () => {
    const { q, copyId, socket } = copyOf('existing');
    const e = q.evidence!.provenance.find((x) => x.nodeId === copyId && x.prop === 'earth');
    expect(e).toMatchObject({ basis: 'deduced' });
    expect(e!.observations).toContain('copy:' + socket.id);
    // L'original reste confirmé
    expect(q.evidence!.provenance.find((x) => x.nodeId === socket.id && x.prop === 'earth')).toMatchObject({ basis: 'confirmed' });
  });

  it('projet de conception : la copie garde l’état de l’original', () => {
    const { q, copyId } = copyOf('new');
    expect(q.evidence!.provenance.find((x) => x.nodeId === copyId && x.prop === 'earth')).toMatchObject({ basis: 'confirmed' });
  });
});
