/**
 * Corrections des constats d'une partie relevée (ADR-0010, décision 3) : relevé et travaux sont séparés.
 *
 *  - état relevé : l'arbre (Project.roots), ce qui existe ; une correction proposée ne le modifie jamais ;
 *  - correction proposée : `Evidence.corrections`, statut `proposed` (proposée et retenue : liste des travaux) ;
 *  - état projeté : relevé + corrections proposées (`projectedProject`, pour un rapport avant / après) ;
 *  - travaux réalisés et exécution confirmée : une seule action de l'utilisateur (`completeCorrection`), datée et
 *    signée (nom de l'installateur s'il est renseigné) ; l'arbre est alors modifié et le contrôle se relance.
 *
 * Le constat reste donc sur l'état relevé tant que l'exécution n'est pas confirmée. Chaque fonction renvoie un
 * nouveau projet : une étape d'annulation.
 */
import type { Finding } from '../rules/types';
import { applyChanges, type Fix } from '../rules/fixes';
import { ancestors, findNode, walk } from '../model/tree';
import type { Project, PropValue } from '../model/types';
import { emptyEvidence, evidenceId, type Correction, type Evidence, type HistoryEntry, type Provenance } from './evidence';

const ev = (p: Project): Evidence => p.evidence ?? emptyEvidence();

/** Corrections proposées (en attente des travaux), dans l'ordre où elles ont été proposées. */
export const proposedCorrections = (p: Project): Correction[] => (p.evidence?.corrections ?? []).filter((c) => c.status === 'proposed');

/** Corrections proposées pour un constat (même règle, même élément). */
export const correctionsFor = (p: Project, ruleId: string, nodeId: string | undefined): Correction[] =>
  nodeId ? proposedCorrections(p).filter((c) => c.ruleId === ruleId && c.nodeId === nodeId) : [];

/**
 * Propose une correction (au lieu de l'appliquer) : la valeur relevée de chaque propriété visée est gardée
 * (`previous`). Une proposition identique encore en attente (même constat, même libellé) est remplacée.
 */
export function proposeCorrection(project: Project, f: Finding, fix: Fix, now = new Date().toISOString()): Project {
  if (!f.nodeId) return project;
  const e0 = ev(project);
  const changes = fix.changes.map((c) => (c.op === 'set' ? { ...c, previous: (findNode(project.roots, c.nodeId)?.props[c.prop] ?? null) as PropValue | null } : c));
  const c: Correction = {
    id: evidenceId('cor'),
    ruleId: f.ruleId,
    nodeId: f.nodeId,
    changes,
    text: { key: fix.label, ...(fix.params ? { params: fix.params } : {}) },
    status: 'proposed',
    at: now,
  };
  const same = (x: Correction) => x.status === 'proposed' && x.ruleId === c.ruleId && x.nodeId === c.nodeId && x.text.key === c.text.key;
  const corrections = [...(e0.corrections ?? []).map((x) => (same(x) ? { ...x, status: 'superseded' as const, decidedAt: now } : x)), c];
  const history: HistoryEntry[] = [...e0.history, { at: now, actor: 'user', action: 'propose', refs: { correction: c.id, nodeId: f.nodeId }, note: f.ruleId }];
  return { ...project, evidence: { ...e0, corrections, history } };
}

/** Retire une correction proposée (rien n'est modifié dans l'arbre). */
export function withdrawCorrection(project: Project, id: string, now = new Date().toISOString()): Project {
  const e0 = ev(project);
  const c = e0.corrections?.find((x) => x.id === id);
  if (!c || c.status !== 'proposed') return project;
  return {
    ...project,
    evidence: {
      ...e0,
      corrections: e0.corrections!.map((x) => (x.id === id ? { ...x, status: 'withdrawn' as const, decidedAt: now } : x)),
      history: [...e0.history, { at: now, actor: 'user', action: 'reject', refs: { correction: id, nodeId: c.nodeId } }],
    },
  };
}

/**
 * Travaux réalisés, exécution confirmée par l'utilisateur : les modifications sont appliquées à l'arbre ; chaque
 * valeur modifiée devient « confirmée » (origine : correction proposée, auteur, date) et quitte les valeurs
 * historiques ; l'historique garde la valeur relevée et la valeur après travaux.
 */
export function completeCorrection(project: Project, id: string, now = new Date().toISOString()): Project {
  const e0 = ev(project);
  const c = e0.corrections?.find((x) => x.id === id);
  if (!c || c.status !== 'proposed') return project;
  // Situation changée depuis la proposition (élément disparu, circuit déplacé ailleurs) : la correction est remplacée,
  // rien n'est appliqué ; l'utilisateur en propose une nouvelle à partir du constat actuel.
  if (!stillApplies(project, c)) {
    return {
      ...project,
      evidence: {
        ...e0,
        corrections: e0.corrections!.map((x) => (x.id === id ? { ...x, status: 'superseded' as const, decidedAt: now } : x)),
        history: [...e0.history, { at: now, actor: 'user', action: 'dismiss', refs: { correction: id, nodeId: c.nodeId }, note: 'situation changée' }],
      },
    };
  }
  const by = project.meta.installer?.name?.trim() || undefined;
  const before = new Set([...walk(project.roots)].map(({ node }) => node.id));
  const next = applyChanges(project, c.changes);
  const provenance: Provenance[] = [...e0.provenance];
  const confirm = (nodeId: string, prop: string) => {
    const entry: Provenance = { nodeId, prop, basis: 'confirmed', origin: 'proposed', ...(by ? { by } : {}), observations: [], confidence: 1, at: now };
    const i = provenance.findIndex((x) => x.nodeId === nodeId && x.prop === prop);
    if (i >= 0) provenance[i] = entry;
    else provenance.push(entry);
  };
  const touched = new Set<string>();
  const history: HistoryEntry[] = [...e0.history];
  for (const x of c.changes) {
    if (!findNode(next.roots, x.nodeId)) continue;
    if (x.op === 'set') {
      confirm(x.nodeId, x.prop);
      touched.add(x.nodeId + '\u0000' + x.prop);
      // Valeur avant travaux : celle de l'arbre au moment de la confirmation (elle a pu être modifiée à la main)
      const current = findNode(project.roots, x.nodeId)?.props[x.prop];
      history.push({ at: now, actor: 'user', action: 'works', refs: { correction: id, nodeId: x.nodeId, prop: x.prop }, before: current ?? null, after: x.value });
    } else {
      confirm(x.nodeId, '@parent');
      history.push({ at: now, actor: 'user', action: 'works', refs: { correction: id, nodeId: x.nodeId, prop: '@parent' } });
    }
  }
  // Éléments ajoutés par les travaux (nouveau différentiel 30 mA et son groupe) : existence et valeurs confirmées
  for (const { node } of walk(next.roots)) {
    if (before.has(node.id)) continue;
    confirm(node.id, '@node');
    for (const k of Object.keys(node.props)) confirm(node.id, k);
  }
  const historic = e0.historic?.filter((h) => !touched.has(h.nodeId + '\u0000' + h.prop));
  const corrections = e0.corrections!.map((x) => (x.id === id ? { ...x, status: 'done' as const, decidedAt: now, ...(by ? { by } : {}) } : x));
  return { ...next, evidence: { ...e0, provenance, ...(historic ? { historic } : {}), corrections, history } };
}

/** Une correction proposée s'applique-t-elle encore à l'arbre tel qu'il est ? */
function stillApplies(project: Project, c: Correction): boolean {
  return c.changes.every((x) => {
    if (!findNode(project.roots, x.nodeId)) return false;
    if (x.op === 'set') return true;
    // Circuit toujours dans le même tableau, et pas déjà rangé sous un 30 mA
    const up = ancestors(project.roots, x.nodeId);
    return up.some((a) => a.id === x.boardId) && !up.some((a) => a.kind === 'protection' && Number(a.props.residualCurrent) > 0 && Number(a.props.residualCurrent) <= 30);
  });
}

/**
 * État projeté : relevé + corrections proposées, dans l'ordre (aucune provenance, aucun historique). Sert à
 * comparer avant / après ; ce n'est jamais l'état enregistré de l'installation.
 */
export function projectedProject(project: Project): Project {
  return proposedCorrections(project).reduce((p, c) => applyChanges(p, c.changes), project);
}
