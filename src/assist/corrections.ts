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
import { applyChanges, fixesFor, type Fix, requiredOnNew } from '../rules/fixes';
import { checkProject } from '../rules';
import { evaluateProject, type RequirementResult } from '../regulations';
import { findNode, walk } from '../model/tree';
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
  // Situation changée depuis la proposition (voir correctionState) : la correction est remplacée, rien n'est appliqué ;
  // la liste des travaux l'affichait déjà « à revoir » avec la raison ; l'utilisateur en propose une nouvelle.
  const state = correctionState(project, c);
  if (!state.ok) {
    return {
      ...project,
      evidence: {
        ...e0,
        corrections: e0.corrections!.map((x) => (x.id === id ? { ...x, status: 'superseded' as const, decidedAt: now } : x)),
        history: [...e0.history, { at: now, actor: 'user', action: 'dismiss', refs: { correction: id, nodeId: c.nodeId }, note: state.reason }],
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
  // Éléments ajoutés par les travaux (nouveau différentiel 30 mA et son groupe) : existence confirmée, et seulement
  // les valeurs que la correction exigeait ; les autres, choisies par l'outil, restent à vérifier sur le matériel posé
  // (revue du 29/11/2026, point 3).
  for (const { node } of walk(next.roots)) {
    if (before.has(node.id)) continue;
    confirm(node.id, '@node');
    const required = new Set(requiredOnNew(node));
    for (const k of Object.keys(node.props)) {
      if (required.has(k)) confirm(node.id, k);
      else provenance.push({ nodeId: node.id, prop: k, basis: 'proposed', observations: ['correction:' + id], confidence: 0.5, at: now });
    }
  }
  const historic = e0.historic?.filter((h) => !touched.has(h.nodeId + '\u0000' + h.prop));
  const corrections = e0.corrections!.map((x) => (x.id === id ? { ...x, status: 'done' as const, decidedAt: now, ...(by ? { by } : {}) } : x));
  return { ...next, evidence: { ...e0, provenance, ...(historic ? { historic } : {}), corrections, history } };
}

/**
 * Raison pour laquelle une correction proposée ne s'applique plus :
 *  - `missing` : un élément visé n'existe plus ;
 *  - `edited` : une valeur visée a été modifiée depuis la proposition (jamais écrasée en silence) ;
 *  - `resolved` : le constat a disparu (correction devenue inutile : autre travail, autre réseau…) ;
 *  - `unconfirmed` : le constat repose sur une valeur non confirmée ou contradictoire (photo, déduction, import) : la
 *    confirmer d'abord ;
 *  - `unsafe` : l'appliquer créerait un nouveau constat bloquant (global, sur un autre circuit, ou un constat existant
 *    qui devient bloquant), ou une exigence jusque-là non « non satisfaite » le deviendrait ;
 *  - `changed` : le moteur ne proposerait plus cette correction (section, protection amont… ont changé).
 */
export type StaleReason = 'missing' | 'edited' | 'resolved' | 'unconfirmed' | 'unsafe' | 'changed';
export type CorrectionState = { ok: true } | { ok: false; reason: StaleReason };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Corrections en un clic qui se valent : le 30 mA choisi peut changer (applyChanges le remplace s'il est plein). */
const labelGroup = (k: string) => (k === 'fix.moveUnder30' || k === 'fix.new30' ? 'rcd30' : k);
const shape = (c: Correction['changes']) => JSON.stringify(c.map((x) => (x.op === 'set' ? [x.op, x.nodeId, x.prop, x.value] : [x.op, x.nodeId, x.boardId])));
const findingKey = (f: Finding) => f.ruleId + '|' + (f.nodeId ?? '') + '|' + (f.fact ?? '');

/**
 * La correction aggrave-t-elle la situation ? Un constat bloquant après application qui n'était pas bloquant avant
 * (nouveau constat, y compris global sans élément ou sur un autre circuit, ou constat existant aggravé), hors le
 * constat corrigé lui-même (`own` = « règle|élément »). Audit de clôture, F.
 */
export function unsafeChange(before: Finding[], after: Finding[], own: string): boolean {
  const was = new Map(before.map((f) => [findingKey(f), f]));
  return after.some((f) => f.blocking && f.ruleId + '|' + (f.nodeId ?? '') !== own && !was.get(findingKey(f))?.blocking);
}

/**
 * Applicabilité (audit de clôture, F) : une exigence qui n'était pas « non satisfaite » le devient après la correction
 * (nouveau champ d'application, nouveau constat…).
 */
export function newlyUnsatisfied(before: RequirementResult[], after: RequirementResult[]): boolean {
  const was = new Map(before.map((r) => [r.id, r.outcome]));
  return after.some((r) => r.outcome === 'notSatisfied' && was.get(r.id) !== 'notSatisfied');
}

/**
 * Préconditions d'une correction proposée, vérifiées sur l'arbre tel qu'il est (revue du 29/11, point 2) : éléments
 * présents, valeurs inchangées depuis la proposition, constat toujours là, aucun nouveau constat bloquant après
 * application (éléments touchés et leur aval), et même correction proposée aujourd'hui par le moteur.
 */
export function correctionState(project: Project, c: Correction, findings: Finding[] = checkProject(project)): CorrectionState {
  if (!findNode(project.roots, c.nodeId) || !c.changes.every((x) => findNode(project.roots, x.nodeId))) return { ok: false, reason: 'missing' };
  for (const x of c.changes) if (x.op === 'set' && 'previous' in x && !same(findNode(project.roots, x.nodeId)!.props[x.prop], x.previous)) return { ok: false, reason: 'edited' };
  const f = findings.find((x) => x.ruleId === c.ruleId && x.nodeId === c.nodeId);
  if (!f) return { ok: false, reason: 'resolved' };
  // Constat établi sur une valeur non confirmée (anomalie potentielle) ou contradictoire : confirmer avant de corriger.
  if (f.status === 'potential' || f.status === 'contradictory' || f.knowledge === 'deduced' || f.knowledge === 'contradictory') return { ok: false, reason: 'unconfirmed' };
  const after = applyChanges(project, c.changes);
  const afterFindings = checkProject(after);
  if (unsafeChange(findings, afterFindings, c.ruleId + '|' + c.nodeId)) return { ok: false, reason: 'unsafe' };
  if (newlyUnsatisfied(evaluateProject(project, findings), evaluateProject(after, afterFindings))) return { ok: false, reason: 'unsafe' };
  const again = fixesFor(f, project).find((x) => labelGroup(x.label) === labelGroup(c.text.key));
  if (!again || shape(again.changes) !== shape(c.changes)) return { ok: false, reason: 'changed' };
  return { ok: true };
}

/**
 * État projeté : relevé + corrections proposées encore valables, appliquées dans l'ordre (chacune vérifiée sur l'état
 * qui résulte des précédentes) ; les autres sont listées avec leur raison, jamais appliquées. Aucune provenance, aucun
 * historique : sert à comparer avant / après ; ce n'est jamais l'état enregistré de l'installation.
 */
export function projection(project: Project): { project: Project; valid: Correction[]; stale: { correction: Correction; reason: StaleReason }[] } {
  let p = project;
  const valid: Correction[] = [];
  const stale: { correction: Correction; reason: StaleReason }[] = [];
  for (const c of proposedCorrections(project)) {
    const s = correctionState(p, c);
    if (s.ok) {
      valid.push(c);
      p = applyChanges(p, c.changes);
    } else stale.push({ correction: c, reason: s.reason });
  }
  return { project: p, valid, stale };
}

/** État projeté (corrections valables seulement), voir `projection`. */
export const projectedProject = (project: Project): Project => projection(project).project;
