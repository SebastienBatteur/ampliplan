/**
 * Différentiel d'un élément (ou d'une sélection) dans l'interface : libellés des choix et action du clic droit
 * « Mettre sur le différentiel… » (src/model/rcdNetwork.ts pour la règle).
 */
import { useStore } from '../store';
import { computeNumbering } from '../model/tree';
import { groupNetwork, isRcdOnly, moveManyToNetwork, networkTargets } from '../model/rcdNetwork';
import { circuitOf, circuitRooms, circuitUnit, onLine, rankCircuits, roomOf, type CircuitRank } from '../model/circuitChoice';
import { ancestors, findNode, walk } from '../model/tree';
import type { ElNode, Project } from '../model/types';
import { fmtNum, shortLabel } from './labels';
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
 * Circuits proposés pour `units`, rangés (même pièce, puis du plus proche au plus loin sur le plan ; monophasé ou
 * triphasé différent en dernier), chacun avec son libellé : repère, disjoncteur, pièces alimentées
 * (« [C] Disjoncteur 16A — Garage - Chambre 2 ») et ce qui le distingue (« même pièce », « à 2,5 m », « triphasé »).
 * `room` : la pièce de l'élément.
 */
export function orderedCircuits(project: Project, units: ElNode[]): { ranks: CircuitRank[]; labels: Map<string, string>; room: string } {
  const { t, lang } = useStore.getState();
  const ranks = rankCircuits(project, units);
  const base = targetLabels(project, ranks.map((r) => r.node), []);
  const labels = new Map(
    ranks.map((r) => {
      const rooms = r.node.props.circuitName ? '' : circuitRooms(project, r.node);
      const name = rooms.length > 40 ? rooms.slice(0, 39) + '…' : rooms;
      const marks = [
        r.sameRoom ? t('circuit.sameRoomMark') : r.distance !== undefined ? t('circuit.distance', { d: fmtNum(Math.round(r.distance / 100) / 10, lang) }) : '',
        r.phaseMismatch ? t(/^[34]/.test(String(r.node.props.poles ?? '')) ? 'circuit.three' : 'circuit.single') : '',
      ].filter(Boolean);
      return [r.node.id, [base.get(r.node.id), name].filter(Boolean).join(' — ') + (marks.length ? ` (${marks.join(', ')})` : '')];
    }),
  );
  const room = units.flatMap((u) => [...walk([u])].map((x) => roomOf(project, x.node))).find(Boolean) ?? '';
  return { ranks, labels, room };
}

/** Un des éléments est un élément de ligne (prise, interrupteur…) : son différentiel ne se choisit pas, son circuit oui. */
export const anyOnLine = (project: Project, ids: string[]) =>
  ids.some((id) => {
    const n = findNode(project.roots, id) ?? findNode(project.loose, id);
    return !!n && onLine(n);
  });

/**
 * Clic droit : « Raccorder au circuit… », avec un choix par circuit (le circuit actuel coché), aussi pour des
 * éléments pas encore raccordés. Rien pour autre chose que des éléments de ligne (prise, interrupteur…).
 */
export function circuitAction(ids: string[]): MenuAction | undefined {
  const st = useStore.getState();
  const { project, t } = st;
  const units = circuitUnits(project, ids);
  if (!units) return undefined;
  const { ranks, labels } = orderedCircuits(project, units);
  if (!ranks.length) return undefined;
  const current = new Set(units.map((u) => circuitOf(project.roots, u.id)?.id ?? ''));
  const unitIds = units.map((u) => u.id);
  return {
    label: t('action.circuit'),
    run: () => {},
    sub: ranks.map(({ node: c, sameRoom }) => ({
      label: (current.size === 1 && current.has(c.id) ? '✓ ' : '') + labels.get(c.id),
      run: () => st.attachTo(unitIds, c.id),
      highlight: sameRoom,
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
  // Prise, interrupteur, lampe… : on choisit leur circuit (disjoncteur), pas leur différentiel
  if (anyOnLine(project, ids)) return undefined;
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
