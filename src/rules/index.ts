/**
 * Registre des référentiels. Pour ajouter un pays : créer src/rules/<pays>/… qui exporte un RulePack,
 * puis l'ajouter ici. Rien d'autre à modifier.
 */
import type { ElNode, Project } from '../model/types';
import { findNode, walk } from '../model/tree';
import { addMessages, type Lang } from '../i18n';
import { belgium } from './be/rgie';
import type { Finding, RulePack, Severity } from './types';
import { classify, partContext, projectContext } from './context';
import { ancestors } from '../model/tree';
import { withUnconfirmed } from '../assist/unconfirmed';
import { hasHistoric } from '../assist/historic';

export type { Derogation, Edition, Finding, FindingStatus, Hazard, Knowledge, Requirement, RuleMeta, RulePack, Severity, SurveyFact } from './types';
export { severityOf } from './context';
export { DRAFT_KEYS, draftLevel, FINDING_GROUPS, findingGroup, type FindingGroup, isDocumentary, isPhysicalNonCompliance, leftToInspection, needsVerification, presence, surveyStatement, SURVEY_FACTS, type DraftLevel } from './knowledge';

export const RULE_PACKS: RulePack[] = [belgium];
export const DEFAULT_RULE_PACK = belgium.id;

for (const p of RULE_PACKS) if (p.messages) addMessages(p.messages);

/** Référentiel du projet : absent = Belgique (défaut historique) ; inconnu = undefined (jamais de repli silencieux). */
export function findRulePack(id: string | undefined): RulePack | undefined {
  return RULE_PACKS.find((p) => p.id === (id || DEFAULT_RULE_PACK));
}

/**
 * Référentiel pour l'affichage (listes de choix, libellés). Un id inconnu retombe sur la Belgique pour l'interface
 * seulement : le contrôle (checkProject) signale, lui, le référentiel inconnu et n'applique aucune règle.
 */
export function getRulePack(id: string | undefined): RulePack {
  return findRulePack(id) ?? belgium;
}

export function packLabel(p: RulePack, lang: Lang): string {
  return p.label[lang] ?? p.label.en ?? p.label.fr ?? p.id;
}

/** Contrôle du projet selon son référentiel (Belgique par défaut). */
export function checkProject(project: Project): Finding[] {
  const pack = findRulePack(project.meta.ruleset);
  if (!pack)
    // Aucune règle évaluée : « Règle non évaluée », bloquant (jamais présenté comme une non-conformité de l'installation).
    return [{ ruleId: 'R-RULESET-UNKNOWN', severity: 'error', status: 'notEvaluated', blocking: true, hazard: 'none', params: { id: String(project.meta.ruleset) } }];
  // Un référentiel tiers qui ne fournit que la sévérité reste accepté : le statut en est déduit.
  const own = pack.check(project).map((f) => (f.status ? f : { ...f, status: f.severity === 'error' ? 'nonCompliant' : f.severity === 'warning' ? 'warning' : 'recommendation', blocking: f.severity === 'error' } as Finding));
  // Valeurs reprises par l'assistant et non confirmées : signalées, et constats concernés marqués « déduits » (A6) ;
  // valeurs historiques des parties existantes : à confirmer (ADR-0010)
  return withUnconfirmed(project, [...own, ...countryOptionFindings(project, pack)], hasHistoric(project) ? surveyNodeIds(project) : undefined, pack.dependencies);
}

/** Éléments des parties existantes (relevé) du projet. */
export function surveyNodeIds(project: Project): Set<string> {
  const out = new Set<string>();
  const visit = (nodes: ElNode[], chain: ElNode[]) => {
    for (const n of nodes) {
      const c = [...chain, n];
      if (isSurveyPart(project, c)) out.add(n.id);
      visit(n.children, c);
    }
  };
  visit(project.roots, []);
  return out;
}

/**
 * Valeurs qui n'existent pas dans le pays du référentiel (ex. un câble « VOB » belge dans un projet
 * néerlandais) : désignations et matériel ne sont pas interchangeables d'un pays à l'autre.
 * Ne s'applique qu'aux listes que le référentiel définit lui-même (RulePack.options).
 */
export function countryOptionFindings(project: Project, pack: RulePack): Finding[] {
  const opts = pack.options;
  if (!opts) return [];
  const out: Finding[] = [];
  for (const { node } of walk(project.roots))
    for (const [key, allowed] of Object.entries(opts)) {
      const v = node.props[key];
      if (allowed && v !== undefined && v !== '' && !allowed.includes(String(v)))
        out.push(
          classify(
            { ruleId: 'R-COUNTRY-OPTION', nodeId: node.id, params: { prop: key, value: String(v), country: pack.country } },
            pack.rules?.['R-COUNTRY-OPTION'] ?? { id: 'R-COUNTRY-OPTION', kind: 'warning', hazard: 'none' },
            partContext(project, pack, [...ancestors(project.roots, node.id), node]),
            project.meta?.derogations,
          ),
        );
    }
  return out;
}

export function isBlocking(findings: Finding[]): boolean {
  return findings.some((f) => f.blocking ?? f.severity === 'error');
}

export { projectContext };

/** Pour les tests et le rapport : nombre de constats par sévérité. */
export function summarize(findings: Finding[]): Record<Severity, number> {
  const s: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const f of findings) s[f.severity]++;
  return s;
}

/**
 * Un élément créé sous `chain` (racine → parent) appartient-il au relevé d'une partie existante ? Alors il est créé sans
 * les valeurs par défaut qui décident d'un résultat de conformité (createNode `survey`, ADR-0010).
 */
export function isSurveyPart(project: Project, chain: ElNode[]): boolean {
  return !partContext(project, belgium, chain).isNew;
}

/**
 * Un élément de l'arbre appartient-il au relevé d'une partie existante ? Une correction d'un constat sur cet élément
 * est alors proposée, jamais appliquée à l'état relevé (ADR-0010, décision 3).
 */
export function isSurveyNode(project: Project, id: string): boolean {
  const node = findNode(project.roots, id);
  return !!node && isSurveyPart(project, [...ancestors(project.roots, id), node]);
}
