/**
 * Couper, copier, coller dans l'unifilaire (Ctrl+X, Ctrl+C, Ctrl+V et clic droit). Le presse-papiers est interne à
 * l'application (store) : une copie se colle avec de nouveaux identifiants, une coupe déplace les éléments au collage
 * (ils gardent leur symbole sur le plan, leurs mesures, leurs dérogations).
 */
import { useStore } from '../store';
import type { MenuAction } from './nodeActions';
import { currentIds, setSelection, useNodeGroup } from './nodeGroup';

/** Élément sous lequel coller : l'élément sélectionné, sinon le dernier de la sélection multiple. */
function pasteTarget(): string | null {
  const ids = currentIds();
  return useStore.getState().selectedId ?? ids[ids.length - 1] ?? null;
}

export const copyNow = (ids = currentIds()) => useStore.getState().copyNodes(ids);
export const cutNow = (ids = currentIds()) => useStore.getState().cutNodes(ids);

/** Colle sous `target` (par défaut la sélection) ; les éléments collés deviennent la sélection. */
export function pasteNow(target = pasteTarget()): boolean {
  if (!target || !useStore.getState().clipboard) return false;
  const res = useStore.getState().paste(target);
  if ('ids' in res) setSelection(res.ids);
  return 'ids' in res;
}

/** Entrées du clic droit sur `nodeId` (seul ou dans la sélection multiple `group`). */
export function clipActions(nodeId: string, group?: string[]): MenuAction[] {
  const { t, clipboard, project } = useStore.getState();
  const ids = group ?? [nodeId];
  const isOrigin = project.roots.some((r) => r.id === nodeId) && !group;
  const out: MenuAction[] = [];
  if (!isOrigin) out.push({ label: t('action.cut'), run: () => cutNow(ids) });
  out.push({ label: t('action.copy'), run: () => copyNow(ids) });
  if (clipboard)
    out.push({
      label: t('action.paste'),
      run: () => {
        // Coller sur un élément de la sélection multiple : sous celui qui a été cliqué
        if (group) useNodeGroup.getState().clear();
        pasteNow(nodeId);
      },
    });
  return out;
}
