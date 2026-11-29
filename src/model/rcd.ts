/**
 * Type d'un différentiel (AC, A, F, B) et caractéristique « S » (sélectif, temporisé), deux propriétés séparées
 * (revue du 29/11/2026, point 9). Des logiciels tiers les écrivent ensemble (« A S », « A-S », « AS ») : on les
 * sépare à l'import. Une valeur inconnue est gardée telle quelle, sans rien en déduire.
 */
const TYPES = ['AC', 'A', 'F', 'B'];

export function splitRcdType(raw: string | undefined): { rcdType?: string; rcdSelective?: true } {
  if (raw === undefined || !raw.trim()) return {};
  const v = raw.trim().toUpperCase();
  if (TYPES.includes(v)) return { rcdType: v };
  const m = /^(AC|A|F|B)[\s-]*S$/.exec(v);
  if (m) return { rcdType: m[1], rcdSelective: true };
  return { rcdType: raw.trim() };
}

/** Différentiel sélectif « S » : propriété saisie ; ancienne valeur importée qui le portait dans le type. */
export const isSelectiveRcd = (props: Record<string, unknown>): boolean =>
  props.rcdSelective === true || splitRcdType(typeof props.rcdType === 'string' ? props.rcdType : undefined).rcdSelective === true;
