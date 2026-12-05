/**
 * Actions sur un élément de l'installation, proposées au clic droit (appui long au doigt) sur le plan, l'unifilaire
 * et l'arborescence : voir l'élément dans l'autre vue ou le placer sur le plan, le raccorder sous un autre, le monter
 * ou le descendre parmi ses voisins, le mettre sur un autre différentiel, le dupliquer, le supprimer ; ranger un va-et-vient d'après le plan.
 */
import { useStore, type View } from '../store';
import { findParent } from '../model/tree';
import { orderCommandGroup } from '../plan/commandOrder';
import type { ElNode } from '../model/types';
import { circuitAction, networkAction } from './networkUi';

/** `sub` : sous-choix dépliés au clic (voir MenuItems) ; `run` n'est alors pas appelé. */
export type MenuAction = { label: string; run: () => void; danger?: boolean; sub?: MenuAction[]; /** Choix mis en évidence (ex. circuit de la même pièce). */ highlight?: boolean };

/** Clic droit sur une sélection de plusieurs éléments de l'installation : les raccorder à un même circuit, les mettre sur un même différentiel. */
export function groupActions(ids: string[]): MenuAction[] {
  return [circuitAction(ids), networkAction(ids)].filter((a): a is MenuAction => !!a);
}

export function nodeActions(node: ElNode, view: View, opts: { delete?: boolean } = {}): MenuAction[] {
  const st = useStore.getState();
  const { t, project } = st;
  if (node.kind === 'origin') return [];
  const out: MenuAction[] = [];
  const placed = project.plan.pages.some((p) => p.symbols.some((s) => s.nodeId === node.id));
  if (view === 'plan') out.push({ label: t('action.showOnUnifilar'), run: () => st.setView('unifilar') });
  else if (placed) out.push({ label: t('action.showOnPlan'), run: () => st.setView('plan') });
  else if (node.kind !== 'cable')
    out.push({
      label: t('action.placeOnPlan'),
      run: () => {
        st.setView('plan');
        st.startPlacing(node.id);
      },
    });
  out.push({
    label: t('action.attachUnder'),
    run: () => {
      st.select(node.id);
      st.startLinking(node.id);
    },
  });
  // Circuit de l'élément (aussi pour un élément pas encore raccordé), puis son différentiel (tout le circuit)
  const circuit = circuitAction([node.id]);
  if (circuit) out.push(circuit);
  const network = networkAction([node.id]);
  if (network) out.push(network);
  // Va-et-vient dans un autre ordre que celui du plan : le ranger (proposé seulement si cela change quelque chose)
  if (orderCommandGroup(project, node.id) !== project)
    out.push({
      label: t('action.autoOrder'),
      run: () => {
        st.applyProject((p) => orderCommandGroup(p, node.id));
        useStore.setState({ linkNote: { key: 'chain.ordered' } });
      },
    });
  // Monter et descendre : seulement s'il y a un voisin de ce côté (dans l'installation, pas parmi les non raccordés)
  const siblings = findParent(project.roots, node.id)?.children ?? [];
  const i = siblings.findIndex((c) => c.id === node.id);
  if (i > 0) out.push({ label: '↑ ' + t('action.moveUp'), run: () => st.move(node.id, -1) });
  if (i >= 0 && i < siblings.length - 1) out.push({ label: '↓ ' + t('action.moveDown'), run: () => st.move(node.id, 1) });
  if (i >= 0) out.push({ label: t('action.duplicate'), run: () => st.duplicate(node.id) });
  if (opts.delete !== false) out.push({ label: t('action.delete'), run: () => st.remove(node.id), danger: true });
  return out;
}
