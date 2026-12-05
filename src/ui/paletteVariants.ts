/**
 * Variantes d'un élément proposées directement dans la palette « Éléments » : un pictogramme par type d'appareil
 * (chauffage électrique, chauffage à accumulation, boiler…), d'éclairage, d'interrupteur, de détecteur, de sonnerie,
 * de relais et d'élément « autre ». La variante par défaut est l'élément de base de la palette.
 */
import { PROP_SCHEMAS } from '../model/schema';
import type { NodeKind, PropValue } from '../model/types';

export interface Variant {
  kind: NodeKind;
  prop: string;
  value: string;
}

/** Propriété qui choisit le dessin, par élément. */
const VARIANT_PROP: Partial<Record<NodeKind, string>> = {
  appliance: 'applianceType',
  light: 'lightType',
  switch: 'switchType',
  detector: 'detectorType',
  bell: 'bellType',
  relay: 'relayType',
  other: 'otherType',
};

/** Variantes d'un élément (sans la valeur par défaut, ni « autre » / non précisé : c'est l'élément de base). */
export function variantsOf(kind: NodeKind): Variant[] {
  const prop = VARIANT_PROP[kind];
  const def = prop ? (PROP_SCHEMAS[kind] ?? []).find((d) => d.key === prop) : undefined;
  if (!prop || !def?.options) return [];
  return def.options.filter((o) => o && o !== 'other' && o !== def.default).map((value) => ({ kind, prop, value: String(value) }));
}

export const variantProps = (v: Variant | null | undefined): Record<string, PropValue> => (v ? { [v.prop]: v.value } : {});
export const variantKey = (v: Variant) => `${v.kind}.${v.prop}.${v.value}`;
