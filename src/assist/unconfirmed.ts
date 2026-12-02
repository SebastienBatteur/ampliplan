/**
 * Informations de l'assistant ayant une incidence sur le contrôle (A6, ADR-0007 « inconnu ≠ absent »).
 *
 * Le moteur RGIE ne lit jamais le dossier de preuves : il contrôle l'arbre tel qu'il est. Ici, après coup :
 *  - valeurs DÉDUITES : chaque élément dont une valeur utile au contrôle vient de l'assistant (photo, document,
 *    déduction) sans avoir été confirmée reçoit un constat « R-UNCONFIRMED » (vérification, jamais bloquant) ; les
 *    constats du référentiel portant sur cet élément deviennent des « anomalies potentielles » (knowledge `deduced`) :
 *    une non-conformité qui repose sur une valeur non confirmée n'est pas établie ;
 *  - informations CONTRADICTOIRES : une question « contradiction » encore ouverte sur un élément donne un constat
 *    « R-CONTRADICTION », et les constats de cet élément passent au statut « Informations contradictoires » ;
 *  - valeurs HISTORIQUES (ADR-0010, décision 2) : valeurs d'un relevé enregistré avant le suivi de la provenance,
 *    pas encore confirmées → un constat « R-HISTORIC » (vérification, jamais bloquant) qui compte les éléments et les
 *    valeurs à confirmer. Les constats de ces éléments ne sont PAS reclassés : une non-conformité établie sur une
 *    valeur du fichier reste une non-conformité (le risque est le silence, pas l'excès de prudence) ;
 *  - informations INCONNUES : les constats « inconnu » portant sur un fait du relevé (terre, différentiel général,
 *    différentiel 30 mA) peuvent devenir des questions de l'assistant (`surveyQuestions`, crochet pour l'assistant ;
 *    rien n'est écrit ici dans le dossier de preuves).
 * Ces signalements apparaissent dans le contrôle et dans le dossier, même si la partie « Sources et hypothèses »
 * détaillée n'est pas imprimée.
 */
import type { ElNode, Project } from '../model/types';
import type { Finding, FindingStatus, RuleDependencies, SurveyFact } from '../rules/types';
import { severityOf } from '../rules/context';
import { isSeries } from '../model/tree';
import { BE_DEPENDENCIES, PART, propsOf } from '../regulations/be/dependencies';
import { UNCONFIRMED_BASES, type Question } from './evidence';
import { unconfirmed } from './apply';
import { historicByNode } from './historic';

/**
 * Propriétés qui influencent le contrôle réglementaire ou les calculs : déduites des dépendances déclarées des règles
 * (src/regulations/be/dependencies.ts), jamais une liste tenue à part (contrôle en CI : test/ruleDependencies.test.ts).
 */
export const REGULATORY_PROPS: ReadonlySet<string> = propsOf(BE_DEPENDENCIES);

/** Propriétés non confirmées par élément (seulement celles qui comptent pour le contrôle). */
export function unconfirmedByNode(project: Project): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of unconfirmed(project)) {
    if (!REGULATORY_PROPS.has(p.prop)) continue;
    out.set(p.nodeId, [...(out.get(p.nodeId) ?? []), p.prop]);
  }
  return out;
}

/** Questions « contradiction » encore ouvertes, par élément (propriétés concernées ; « @node » si non précisée). */
export function contradictionsByNode(project: Project): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const q of project.evidence?.questions ?? []) {
    if (q.kind !== 'contradiction' || q.status !== 'open' || !q.about.nodeId) continue;
    const prop = q.about.prop ?? '@node';
    if (prop !== '@node' && !REGULATORY_PROPS.has(prop)) continue;
    out.set(q.about.nodeId, [...(out.get(q.about.nodeId) ?? []), prop]);
  }
  return out;
}

/** Statuts qu'une information déduite ou contradictoire ne permet pas d'établir. */
const UNSETTLED: FindingStatus[] = ['nonCompliant', 'warning', 'recommendation', 'insufficientData', 'potential', 'manualCheck'];

function reclassify(f: Finding, status: FindingStatus, knowledge: 'deduced' | 'contradictory'): Finding {
  const g: Finding = { ...f, status, blocking: false, knowledge, inferred: true };
  g.severity = severityOf(status, false);
  return g;
}

/** Place d'un élément par rapport à l'élément d'un constat (clé de RuleDependencies). */
type Relation = 'node' | 'upstream' | 'downstream' | 'circuit' | 'tree';

/** Parents de chaque élément de l'arbre (id → parent), pour situer une valeur incertaine par rapport à un constat. */
function parents(project: Project): Map<string, ElNode | undefined> {
  const out = new Map<string, ElNode | undefined>();
  const rec = (list: ElNode[], parent: ElNode | undefined) => {
    for (const n of list) {
      out.set(n.id, parent);
      rec(n.children, n);
    }
  };
  rec(project.roots, undefined);
  return out;
}

/** Circuit (protection non en série) le plus proche au-dessus d'un élément, lui compris. */
function circuitOf(id: string, parentOf: Map<string, ElNode | undefined>, byId: Map<string, ElNode>): string | undefined {
  for (let n: ElNode | undefined = byId.get(id); n; n = parentOf.get(n.id)) if (n.kind === 'protection' && !isSeries(n)) return n.id;
  return undefined;
}

/**
 * Une valeur incertaine (élément `at`, propriétés `props`) porte-t-elle sur la conclusion du constat `f` ? D'après les
 * dépendances déclarées de la règle ; le contexte de la partie (édition, neuf / existant) et la position dans l'arbre
 * (`@parent`) comptent sur l'élément et ses ancêtres pour toute règle. Règle sans dépendances déclarées (référentiel
 * tiers) : toute valeur de l'élément du constat (comportement prudent d'origine).
 */
function concerns(f: Finding, at: string, props: string[], deps: RuleDependencies | undefined, rel: (a: string, b: string | undefined) => Relation): boolean {
  if (!deps) return at === f.nodeId;
  const r = rel(at, f.nodeId);
  const want = new Set<string>(deps.tree);
  if (r === 'node' || r === 'upstream') for (const k of [...deps[r], ...PART, '@parent']) want.add(k);
  else if (r === 'downstream' || r === 'circuit') {
    for (const k of deps[r]) want.add(k);
    if (deps[r].length) want.add('@parent');
  }
  // Contradiction sur l'élément sans propriété précisée : elle porte sur l'élément lui-même
  return props.some((k) => want.has(k) || (k === '@node' && r === 'node'));
}

/**
 * Ajoute les signalements et reclasse les constats concernés. Sans dossier de preuves : inchangé.
 * @param surveyIds éléments des parties existantes (relevé) : seuls leurs valeurs historiques sont signalées.
 * @param dependencies données dont dépend chaque règle : un constat n'est reclassé que par une valeur incertaine qui en
 *   fait partie (élément, amont, aval, même circuit) ; un constat du projet (sans élément) l'est par tout l'arbre.
 */
export function withUnconfirmed(project: Project, findings: Finding[], surveyIds: Set<string> = new Set(), dependencies?: Record<string, RuleDependencies>): Finding[] {
  if (!project.evidence) return findings;
  const deduced = unconfirmedByNode(project);
  const contra = contradictionsByNode(project);
  const historic = historicByNode(project, surveyIds);
  // Champs du projet lus automatiquement et non confirmés (mesures, date : audit de clôture RGIE, D)
  const fields = [...new Set((project.evidence.provenance ?? []).filter((p) => p.nodeId === '@project' && UNCONFIRMED_BASES.has(p.basis)).map((p) => p.prop))];
  if (!deduced.size && !contra.size && !historic.size && !fields.length) return findings;
  const parentOf = parents(project);
  const byId = new Map<string, ElNode>();
  const index = (list: ElNode[]): void => list.forEach((n) => (byId.set(n.id, n), index(n.children)));
  index(project.roots);
  const isAncestor = (a: string, of: string) => {
    for (let p = parentOf.get(of); p; p = parentOf.get(p.id)) if (p.id === a) return true;
    return false;
  };
  const rel = (at: string, nodeId: string | undefined): Relation => {
    if (!nodeId) return byId.has(at) ? 'downstream' : 'tree';
    if (at === nodeId) return 'node';
    if (isAncestor(at, nodeId)) return 'upstream';
    if (isAncestor(nodeId, at)) return 'downstream';
    const c = circuitOf(nodeId, parentOf, byId);
    return c && isAncestor(c, at) ? 'circuit' : 'tree';
  };
  const hits = (f: Finding, m: Map<string, string[]>) => {
    const deps = dependencies?.[f.ruleId];
    if (!deps && !f.nodeId) return false;
    for (const [at, props] of m) if (concerns(f, at, props, deps, rel)) return true;
    return false;
  };
  const fieldHit = (f: Finding) => {
    const deps = dependencies?.[f.ruleId];
    return !!deps && fields.some((k) => (k.startsWith('meta.') && deps.meta.includes(k.slice(5))) || (k.startsWith('measurements.') && deps.measurements.includes(k.slice(13))));
  };
  const marked = findings.map((f) => {
    if (f.status === 'derogation' || f.requirement === 'documentary') return f;
    if (fieldHit(f)) {
      if (f.status === 'nonCompliant' || f.status === 'warning') return reclassify(f, 'potential', 'deduced');
      return f.inferred ? f : { ...f, inferred: true };
    }
    if (UNSETTLED.includes(f.status ?? 'warning') && hits(f, contra)) return reclassify(f, 'contradictory', 'contradictory');
    if (hits(f, deduced)) {
      // Une non-conformité (ou un avertissement) qui repose sur une valeur non confirmée devient une anomalie potentielle.
      if (f.status === 'nonCompliant' || f.status === 'warning') return reclassify(f, 'potential', 'deduced');
      return f.inferred ? f : { ...f, inferred: true };
    }
    return f;
  });
  const extra: Finding[] = [
    ...[...deduced].map(
      ([nodeId, props]): Finding => ({
        ruleId: 'R-UNCONFIRMED',
        severity: 'info',
        status: 'manualCheck',
        hazard: 'none',
        blocking: false,
        requirement: 'physical',
        knowledge: 'deduced',
        nodeId,
        params: { props: props.join(', ') },
      }),
    ),
    ...[...contra].map(
      ([nodeId, props]): Finding => ({
        ruleId: 'R-CONTRADICTION',
        severity: 'warning',
        status: 'contradictory',
        hazard: 'none',
        blocking: false,
        requirement: 'physical',
        knowledge: 'contradictory',
        nodeId,
        params: { props: props.join(', ') },
      }),
    ),
  ];
  if (fields.length)
    extra.push({
      ruleId: 'R-UNCONFIRMED',
      severity: 'info',
      status: 'manualCheck',
      hazard: 'none',
      blocking: false,
      requirement: 'physical',
      knowledge: 'deduced',
      params: { props: fields.join(', ') },
    });
  if (historic.size)
    extra.push({
      ruleId: 'R-HISTORIC',
      severity: 'info',
      status: 'manualCheck',
      hazard: 'none',
      blocking: false,
      requirement: 'physical',
      knowledge: 'unknown',
      params: { count: historic.size, values: [...historic.values()].reduce((n, l) => n + l.length, 0) },
    });
  return [...marked, ...extra];
}

/** Identifiant stable de la question de relevé d'un fait (une seule question par fait). */
export const surveyQuestionId = (fact: SurveyFact) => 'q_survey_' + fact;

/**
 * Crochet pour l'assistant : questions à poser pour les faits du relevé restés inconnus (ou contradictoires) d'après
 * le contrôle. Seulement pour un projet avec dossier de preuves ; une question déjà présente (même ouverte, répondue
 * ou écartée) n'est jamais reproposée. La réponse s'écrit dans `meta.survey[fact]` (« present » / « absent ») ; « je
 * ne sais pas » laisse l'information inconnue. Rien n'est ajouté ici au dossier : l'assistant décide.
 */
export function surveyQuestions(project: Project, findings: Finding[]): Question[] {
  if (!project.evidence) return [];
  const known = new Set(project.evidence.questions.map((q) => q.id));
  const facts = new Set<SurveyFact>();
  for (const f of findings) if (f.fact && (f.knowledge === 'unknown' || f.knowledge === 'contradictory')) facts.add(f.fact);
  // Tableau fait ou refait avant ou après le 1/6/2023 (règles 30 mA de 2023) : une question par tableau
  const boards: Question[] = findings
    .filter((f) => f.ruleId === 'R-RCD30-DATE' && typeof f.params?.board2023 === 'string')
    .map((f) => String(f.params!.board2023))
    .filter((id) => !known.has('q_board2023_' + id))
    .map((id) => ({
      id: 'q_board2023_' + id,
      kind: 'choice' as const,
      about: { nodeId: id, prop: 'rgie2023' },
      text: { key: 'survey.question.board2023' },
      options: [
        { value: 'before', observations: [], label: 'enum.rgie2023.before' },
        { value: 'after', observations: [], label: 'enum.rgie2023.after' },
      ],
      priority: 'high' as const,
      status: 'open' as const,
    }));
  const factQuestions: Question[] = [...facts]
    .filter((fact) => !known.has(surveyQuestionId(fact)))
    .map((fact) => ({
      id: surveyQuestionId(fact),
      kind: 'unknown' as const,
      about: { prop: 'survey.' + fact },
      text: { key: 'survey.question.' + fact },
      options: [
        { value: 'present', observations: [], label: 'survey.present' },
        { value: 'absent', observations: [], label: 'survey.absent' },
      ],
      priority: 'high' as const,
      status: 'open' as const,
    }));
  return [...factQuestions, ...boards];
}
