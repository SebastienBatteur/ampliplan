// @vitest-environment node
/**
 * Corrections proposées : préconditions vérifiées à la confirmation des travaux (revue du 29/11, point 2). Une
 * proposition n'est appliquée que si la situation est celle de la proposition : éléments présents, valeurs non
 * modifiées depuis, constat toujours là, même correction proposée aujourd'hui par le moteur, et aucun nouveau constat
 * bloquant après application. Sinon elle est « à revoir » (raison), jamais appliquée en silence ; l'état projeté
 * distingue les propositions valables des propositions périmées.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { fixesFor } from '../src/rules/fixes';
import { completeCorrection, correctionState, projection, proposeCorrection, proposedCorrections } from '../src/assist/corrections';
import { createNode as baseNode, emptyProject, walk } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';

const createNode = (kind: Parameters<typeof baseNode>[0], props: ElNode['props'] = {}, children: ElNode[] = []): ElNode => ({ ...baseNode(kind, props), children });
const NOW = '2026-11-29T10:00:00.000Z';
const LATER = '2026-12-03T15:00:00.000Z';

/** Relevé (1998) : tableau avec un 30 mA, un circuit de prises protégé en 20 A sur une section donnée. */
function survey(section: number, extra: ElNode['props'] = {}) {
  const p = emptyProject();
  p.meta.installationKind = 'existing';
  p.meta.installationDate = '1998-01-01';
  p.meta.installer = { name: 'Installateur Essai', address: {} };
  const board = p.roots[0].children[0].children[0].children[0];
  board.children.push(createNode('earthBar', {}, [createNode('earth')]));
  const socket = createNode('socket', { earth: true, childSafety: true });
  const cable = createNode('cable', { section }, [socket]);
  const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises', ...extra }, [cable]);
  board.children.find((c) => c.kind === 'protection')!.children[0].children.push(prot);
  return { p, prot, cable, socket };
}

const finding = (p: Project, ruleId: string, nodeId: string) => checkProject(p).find((f) => f.ruleId === ruleId && f.nodeId === nodeId);
const node = (p: Project, id: string) => [...walk(p.roots)].find((x) => x.node.id === id)!.node;
/** Copie du projet avec une modification à la main d'un élément. */
const edit = (p: Project, id: string, f: (n: ElNode) => void): Project => {
  const q = structuredClone(p);
  f(node(q, id));
  return q;
};
const propose = (p: Project, ruleId: string, nodeId: string, label?: string) => {
  const f = finding(p, ruleId, nodeId)!;
  expect(f, ruleId).toBeDefined();
  const fix = fixesFor(f, p).find((x) => !label || x.label === label)!;
  expect(fix, ruleId + ' : correction').toBeDefined();
  return proposeCorrection(p, f, fix, NOW);
};
/** Confirme la dernière proposition ; renvoie le projet et la correction après coup. */
function complete(p: Project) {
  const c = proposedCorrections(p).at(-1)!;
  const q = completeCorrection(p, c.id, LATER);
  return { q, c: q.evidence!.corrections!.find((x) => x.id === c.id)! };
}

describe('confirmation des travaux : préconditions', () => {
  it('cas nominal : situation inchangée → appliquée', () => {
    const { p, prot, cable } = survey(1.5);
    const r = complete(propose(p, 'R-CABLE-PROT', cable.id));
    expect(r.c.status).toBe('done');
    expect(node(r.q, prot.id).props.ratedCurrent).toBe(16);
  });

  it('section du câble modifiée après une proposition de calibre → à revoir, rien appliqué', () => {
    const { p, prot, cable } = survey(1.5);
    const q = edit(propose(p, 'R-CABLE-PROT', cable.id), cable.id, (n) => (n.props.section = 1));
    const c = proposedCorrections(q)[0];
    expect(correctionState(q, c)).toMatchObject({ ok: false, reason: 'changed' });
    const r = complete(q);
    expect(r.c.status).toBe('superseded');
    expect(node(r.q, prot.id).props.ratedCurrent).toBe(20);
    expect(r.q.evidence!.history.at(-1)).toMatchObject({ action: 'dismiss', note: 'changed' });
  });

  it('section portée à 2,5 mm² entre-temps : proposition devenue inutile → à revoir', () => {
    const { p, prot, cable } = survey(1.5);
    const q = edit(propose(p, 'R-CABLE-PROT', cable.id), cable.id, (n) => (n.props.section = 2.5));
    expect(correctionState(q, proposedCorrections(q)[0])).toMatchObject({ ok: false, reason: 'resolved' });
    expect(node(complete(q).q, prot.id).props.ratedCurrent).toBe(20);
  });

  it('nature du réseau modifiée : 2P proposé pour un 3 × 230 V, réseau corrigé en 3N × 400 V → à revoir', () => {
    const { p, prot } = survey(2.5);
    p.meta.supply = '3 x 230V';
    let q = propose(p, 'R-POLES-NO-NEUTRAL', prot.id);
    q = { ...q, meta: { ...q.meta, supply: '3N x 400V' } };
    expect(correctionState(q, proposedCorrections(q)[0])).toMatchObject({ ok: false, reason: 'resolved' });
    expect(node(complete(q).q, prot.id).props.poles).toBe('1P+N');
  });

  it('protection en amont modifiée (fusible au lieu d’un disjoncteur) : autre calibre maximal → à revoir', () => {
    const { p, prot, cable } = survey(1.5);
    const q = edit(propose(p, 'R-CABLE-PROT', cable.id), prot.id, (n) => (n.props.device = 'fuse'));
    expect(correctionState(q, proposedCorrections(q)[0]).ok).toBe(false);
    expect(complete(q).c.status).toBe('superseded');
  });

  it('valeur modifiée à la main depuis la proposition → à revoir (jamais écrasée)', () => {
    const { p, prot, cable } = survey(1.5);
    const q = edit(propose(p, 'R-CABLE-PROT', cable.id), prot.id, (n) => (n.props.ratedCurrent = 25));
    expect(correctionState(q, proposedCorrections(q)[0])).toMatchObject({ ok: false, reason: 'edited' });
    expect(node(complete(q).q, prot.id).props.ratedCurrent).toBe(25);
  });

  it('propositions contradictoires : la section passée à 2,5 mm² rend la baisse du calibre inutile', () => {
    const { p, prot, cable } = survey(1.5);
    let q = propose(p, 'R-CABLE-PROT', cable.id); // calibre 16 A
    q = propose(q, 'R-SOCKET-SECTION', prot.id); // section 2,5 mm²
    const [rating, section] = proposedCorrections(q);
    q = completeCorrection(q, section.id, LATER);
    expect(node(q, cable.id).props.section).toBe(2.5);
    expect(correctionState(q, rating)).toMatchObject({ ok: false, reason: 'resolved' });
    q = completeCorrection(q, rating.id, LATER);
    expect(node(q, prot.id).props.ratedCurrent).toBe(20);
  });

  it('proposition dangereuse (enregistrée par une autre version ou modifiée) : nouveau constat bloquant → à revoir', () => {
    // Filet de sécurité : les corrections du moteur n'en créent pas, mais une proposition du fichier peut avoir été
    // enregistrée autrement. Ici la terre du socle ET un calibre de 32 A sur 2,5 mm² (R-CABLE-PROT bloquant).
    const { p, prot, socket } = survey(2.5);
    node(p, socket.id).props.earth = false;
    const f = finding(p, 'R-SOCKET-EARTH', socket.id)!;
    const fix = fixesFor(f, p)[0];
    const q = proposeCorrection(p, f, { ...fix, changes: [...fix.changes, { op: 'set', nodeId: prot.id, prop: 'ratedCurrent', value: 32, previous: 20 }] }, NOW);
    expect(correctionState(q, proposedCorrections(q)[0])).toMatchObject({ ok: false, reason: 'unsafe' });
    const r = complete(q);
    expect(r.c.status).toBe('superseded');
    expect(node(r.q, prot.id).props.ratedCurrent).toBe(20);
    expect(node(r.q, socket.id).props.earth).toBe(false);
  });

  it('élément disparu → à revoir', () => {
    const { p, prot, cable } = survey(1.5);
    const q = propose(p, 'R-CABLE-PROT', cable.id);
    const r = structuredClone(q);
    const parent = [...walk(r.roots)].find((x) => x.node.children.some((c) => c.id === prot.id))!.node;
    parent.children = parent.children.filter((c) => c.id !== prot.id);
    expect(correctionState(r, proposedCorrections(r)[0])).toMatchObject({ ok: false, reason: 'missing' });
  });
});

describe('état projeté : propositions valables et périmées', () => {
  it('applique les valables dans l’ordre et liste les périmées sans les appliquer', () => {
    const { p, prot, cable } = survey(1.5);
    let q = propose(p, 'R-SOCKET-SECTION', prot.id); // section 2,5 mm²
    q = propose(q, 'R-CABLE-PROT', cable.id); // calibre 16 A : inutile une fois la section portée à 2,5 mm²
    const r = projection(q);
    const [section, rating] = proposedCorrections(q);
    expect(r.valid.map((c) => c.id)).toEqual([section.id]);
    expect(r.stale).toEqual([{ correction: rating, reason: 'resolved' }]);
    expect(node(r.project, cable.id).props.section).toBe(2.5);
    expect(node(r.project, prot.id).props.ratedCurrent).toBe(20);
  });
});

describe('corrections en un clic : jamais une correction qui crée un défaut bloquant', () => {
  it('R-CABLE-MIN : pas de « 1,5 mm² » proposé sous un disjoncteur de 20 A (tableau 4.11 : 16 A au plus)', () => {
    const { p, cable } = survey(1);
    p.meta.installationKind = 'new';
    delete p.meta.installationDate;
    const f = finding(p, 'R-CABLE-MIN', cable.id)!;
    expect(f).toBeDefined();
    expect(fixesFor(f, p).map((x) => x.label)).not.toContain('fix.section');
  });
});
