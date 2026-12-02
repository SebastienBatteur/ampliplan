/**
 * Données incertaines et résultat par exigence (audit de clôture RGIE, D et E) : une exigence n'est jamais
 * « satisfaite » si une donnée dont elle dépend vient d'une photo, d'une déduction ou d'un import sans avoir été
 * confirmée, ou fait l'objet d'une contradiction ouverte. Elle devient « à vérifier ».
 *
 * Données suivies :
 *  - propriétés des éléments (provenance de l'assistant, src/assist/evidence.ts), y compris l'existence de l'élément
 *    (`@node`) et son raccordement (`@parent`) ;
 *  - champs du projet (mesures, date…) : entrées de provenance sur l'élément réservé `@project`, propriété
 *    « measurements.<champ> » ou « meta.<champ> » (écrites par les imports, effacées par une saisie de l'utilisateur).
 * Les dépendances de chaque règle sont celles déclarées dans src/regulations/be/dependencies.ts.
 */
import type { Project } from '../model/types';
import type { RuleDependencies } from '../rules/types';
import { walk } from '../model/tree';
import { UNCONFIRMED_BASES } from '../assist/evidence';
import { propsOf } from './be/dependencies';

/** Élément réservé des entrées de provenance qui portent sur un champ du projet (mesures, métadonnées). */
export const PROJECT_NODE = '@project';

/**
 * Règles qui lisent la présence d'éléments dans l'arbre sans propriété déclarée (ex. prise de terre dessinée) :
 * l'existence incertaine d'un élément les concerne aussi.
 */
const TREE_READERS = new Set(['R-EARTH-MISSING']);

export interface UncertainInputs {
  /** Propriétés incertaines par élément encore présent dans l'arbre (`@node`, `@parent` compris). */
  nodes: Map<string, Set<string>>;
  /** Champs du projet incertains (« measurements.earthResistanceOhm », « meta.installationDate »…). */
  fields: Set<string>;
}

export function uncertainInputs(project: Project): UncertainInputs {
  const nodes = new Map<string, Set<string>>();
  const fields = new Set<string>();
  const ev = project.evidence;
  if (!ev) return { nodes, fields };
  const live = new Set([...walk(project.roots)].map((w) => w.node.id));
  const put = (nodeId: string, prop: string) => {
    if (nodeId === PROJECT_NODE) fields.add(prop);
    else if (live.has(nodeId)) nodes.set(nodeId, (nodes.get(nodeId) ?? new Set()).add(prop));
  };
  for (const p of ev.provenance ?? []) if (UNCONFIRMED_BASES.has(p.basis)) put(p.nodeId, p.prop);
  for (const q of ev.questions ?? []) if (q.kind === 'contradiction' && q.status === 'open' && q.about.nodeId) put(q.about.nodeId, q.about.prop ?? '@node');
  return { nodes, fields };
}

/** L'exigence portée par ces règles dépend-elle d'une donnée incertaine ? */
export function dependsOnUncertain(rules: string[], deps: Record<string, RuleDependencies>, inputs: UncertainInputs): boolean {
  if (!inputs.nodes.size && !inputs.fields.size) return false;
  const own = rules.map((r) => deps[r]).filter((d): d is RuleDependencies => !!d);
  const fieldHit = own.some((d) => d.meta.some((k) => inputs.fields.has('meta.' + k)) || d.measurements.some((k) => inputs.fields.has('measurements.' + k)));
  if (fieldHit) return true;
  const props = propsOf(Object.fromEntries(own.map((d, i) => [String(i), d])));
  const readsTree = rules.some((r) => TREE_READERS.has(r)) || own.some((d) => d.node.length + d.upstream.length + d.downstream.length + d.circuit.length + d.tree.length > 0);
  for (const set of inputs.nodes.values())
    for (const k of set) {
      if (k === '@node' || k === '@parent') {
        if (readsTree) return true;
      } else if (props.has(k)) return true;
    }
  return false;
}
