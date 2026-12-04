import { create } from 'zustand';
import { useStore } from '../store';

/**
 * Sélection de plusieurs éléments de l'installation dans l'unifilaire et le tableau (Ctrl, Cmd ou Maj + clic, cadre).
 * Partagée entre les deux vues ; vide hors sélection multiple (un seul élément : sélection habituelle, `selectedId`).
 * Le plan a sa propre sélection multiple, qui comprend aussi murs, meubles et textes (src/plan/planGroup.ts).
 */
interface NodeGroup {
  ids: string[];
  set: (ids: string[]) => void;
  clear: () => void;
}

export const useNodeGroup = create<NodeGroup>((set) => ({
  ids: [],
  set: (ids) => set({ ids }),
  clear: () => set({ ids: [] }),
}));

/** Touche qui ajoute à la sélection au lieu de la remplacer. */
export const additive = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => e.ctrlKey || e.metaKey || e.shiftKey;

/** Sélection actuelle en liste : un élément sélectionné seul est le point de départ d'une sélection multiple. */
export function currentIds(): string[] {
  const ids = useNodeGroup.getState().ids;
  if (ids.length) return ids;
  const one = useStore.getState().selectedId;
  return one ? [one] : [];
}

/** Nouvelle sélection : plusieurs éléments forment un groupe ; un seul est sélectionné comme d'un simple clic. */
export function setSelection(ids: string[]) {
  const uniq = [...new Set(ids)];
  if (uniq.length > 1) {
    useStore.getState().select(null);
    useNodeGroup.getState().set(uniq);
  } else {
    useNodeGroup.getState().clear();
    useStore.getState().select(uniq[0] ?? null);
  }
}

/** Ajoute l'élément à la sélection, ou l'en retire s'il y est déjà. */
export function toggleInSelection(id: string) {
  const cur = currentIds();
  setSelection(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
}

// Un élément sélectionné seul (clic simple, liste, recherche…) ou un autre projet : fin de la sélection multiple
useStore.subscribe((s, prev) => {
  if ((s.selectedId && s.selectedId !== prev.selectedId) || s.loadSeq !== prev.loadSeq) {
    if (useNodeGroup.getState().ids.length) useNodeGroup.getState().clear();
  }
});

/**
 * Éléments de l'installation compris dans la sélection multiple du plan (symboles ; murs et meubles n'en font pas
 * partie) : le panneau des propriétés affiche leurs propriétés communes. Tenu à jour par la vue du plan.
 */
export const usePlanGroup = create<{ ids: string[] }>(() => ({ ids: [] }));
