import type { PropDef } from '../model/schema';
import type { ElNode } from '../model/types';

/**
 * Champ propre à certains appareils (courbe, sensibilité…) : masqué pour les autres, sauf s'il a une valeur saisie
 * (autre que la valeur par défaut d'un nouvel élément), pour qu'on puisse la voir et l'effacer.
 */
export const shownFor = (d: PropDef, node: ElNode): boolean => {
  if (!d.devices || d.devices.includes(String(node.props.device ?? 'mcb'))) return true;
  const v = node.props[d.key];
  return v !== undefined && v !== '' && v !== d.default;
};
