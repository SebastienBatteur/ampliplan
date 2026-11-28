/**
 * Valeurs non confirmées, marquées « ? » dans l'unifilaire, la liste des circuits, le dossier imprimé et l'export
 * (ADR-0010, « Rapports PDF, unifilaire ») : une valeur reprise d'une photo, d'un import ou d'un ancien relevé n'est
 * jamais présentée comme un fait constaté. Une légende explique la marque, dans les quatre langues.
 */
import type { Project } from '../model/types';
import { surveyNodeIds } from '../rules';
import { unconfirmed } from './apply';
import { hasHistoric } from './historic';

/** Propriétés non confirmées par élément : valeurs de l'assistant ou d'un import, valeurs historiques d'un relevé. */
export function unconfirmedMarks(project: Project): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (nodeId: string, prop: string) => {
    if (prop.startsWith('@')) return;
    const s = out.get(nodeId) ?? new Set<string>();
    s.add(prop);
    out.set(nodeId, s);
  };
  for (const p of unconfirmed(project)) add(p.nodeId, p.prop);
  // Valeurs historiques : seulement sur les parties existantes (comme le signalement R-HISTORIC)
  if (hasHistoric(project)) {
    const survey = surveyNodeIds(project);
    for (const h of project.evidence!.historic!) if (survey.has(h.nodeId)) add(h.nodeId, h.prop);
  }
  return out;
}

/** Marque ajoutée à une valeur non confirmée. */
export const MARK = ' ?';
