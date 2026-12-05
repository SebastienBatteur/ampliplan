/**
 * Différentiel d'un élément (ou d'une sélection) dans l'interface : libellés des choix et action du clic droit
 * « Mettre sur le différentiel… » (src/model/rcdNetwork.ts pour la règle).
 */
import { useStore } from '../store';
import { computeNumbering } from '../model/tree';
import { groupNetwork, isRcdOnly, moveManyToNetwork, networkTargets } from '../model/rcdNetwork';
import { circuitChoices, circuitOf, circuitUnit, onLine } from '../model/circuitChoice';
import { ancestors } from '../model/tree';
import type { ElNode, Project } from '../model/types';
import { shortLabel } from './labels';
import type { MenuAction } from './nodeActions';

/**
 * Libellés des choix : le tableau (« ligne d'entrée » pour un différentiel, « directement sur le tableau » sinon),
 * puis chaque différentiel ; deux différentiels au même libellé sont numérotés dans l'ordre du tableau.
 */
export function targetLabels(project: Project, targets: ElNode[], units: ElNode[]): Map<string, string> {
  const { t, lang } = useStore.getState();
  const numbering = computeNumbering(project.roots);
  const raw = targets.map((n) =>
    n.kind === 'board' ? t(units.every(isRcdOnly) ? 'network.boardIncoming' : 'network.board') : shortLabel(n, project, numbering, lang, t),
  );
  const count = (s: string) => raw.filter((x) => x === s).length;
  const seen = new Map<string, number>();
  return new Map(
    targets.map((n, i) => {
      const k = (seen.get(raw[i]) ?? 0) + 1;
      seen.set(raw[i], k);
      return [n.id, count(raw[i]) > 1 ? `${raw[i]} (${k})` : raw[i]];
    }),
  );
}

/** Ce qui change de circuit avec les éléments `ids` (sans doublon ni élément compris dans un autre) ; rien si l'un n'est pas un élément de ligne. */
export function circuitUnits(project: Project, ids: string[]): ElNode[] | undefined {
  const units = ids.map((id) => circuitUnit(project.roots, project.loose, id));
  if (!units.length || units.some((u) => !u || !onLine(u))) return undefined;
  const all = [...new Map((units as ElNode[]).map((u) => [u.id, u])).values()];
  const set = new Set(all.map((u) => u.id));
  const up = (u: ElNode) => [...ancestors(project.roots, u.id), ...ancestors(project.loose, u.id)];
  return all.filter((u) => !up(u).some((a) => set.has(a.id)));
}

/**
 * Clic droit : « Raccorder au circuit… », avec un choix par circuit (le circuit actuel coché), aussi pour des
 * éléments pas encore raccordés. Rien pour autre chose que des éléments de ligne (prise, interrupteur…).
 */
export function circuitAction(ids: string[]): MenuAction | undefined {
  const st = useStore.getState();
  const { project, t } = st;
  const units = circuitUnits(project, ids);
  const choices = circuitChoices(project.roots);
  if (!units || !choices.length) return undefined;
  const current = new Set(units.map((u) => circuitOf(project.roots, u.id)?.id ?? ''));
  const labels = targetLabels(project, choices, []);
  const unitIds = units.map((u) => u.id);
  return {
    label: t('action.circuit'),
    run: () => {},
    sub: choices.map((c) => ({
      label: (current.size === 1 && current.has(c.id) ? '✓ ' : '') + labels.get(c.id),
      run: () => st.attachTo(unitIds, c.id),
    })),
  };
}

/**
 * Clic droit : « Mettre sur le différentiel… », avec un choix par différentiel du tableau (le choix actuel coché).
 * Rien quand les éléments ne sont pas sous un même tableau ou qu'aucun autre choix n'existe.
 */
export function networkAction(ids: string[]): MenuAction | undefined {
  const st = useStore.getState();
  const { project, t } = st;
  const g = groupNetwork(project.roots, ids);
  if (!g || !g.units.length) return undefined;
  const targets = networkTargets(g.board, g.units);
  if (!targets.some((tg) => [...g.parents].some((pid) => pid !== tg.id))) return undefined;
  const labels = targetLabels(project, targets, g.units);
  const unitIds = g.units.map((u) => u.id);
  return {
    label: t('action.network'),
    run: () => {},
    sub: targets.map((tg) => ({
      label: (g.parents.size === 1 && g.parents.has(tg.id) ? '✓ ' : '') + labels.get(tg.id),
      run: () => st.applyProject((p) => moveManyToNetwork(p, unitIds, tg.id)),
    })),
  };
}
