/**
 * Données dont dépend chaque règle du moteur belge (traçabilité des évaluations, revue du 29/11, points 1 et 4).
 *
 * Version lisible par le programme de `dataNeeded` du registre (requirements.ts, texte libre) : pour chaque règle, les
 * propriétés lues, selon leur place par rapport à l'élément du constat :
 *  - `node` : l'élément du constat lui-même ;
 *  - `upstream` : ses ancêtres (protections, différentiels, tableaux en amont) ;
 *  - `downstream` : ses descendants (contenu du circuit, charges) ; pour un constat du projet (sans élément), tout l'arbre ;
 *  - `circuit` : les autres éléments du même circuit (ni amont ni aval de l'élément, ex. les autres charges) ;
 *  - `tree` : n'importe quel élément du projet (ex. puissance de tous les onduleurs) ;
 *  - `meta`, `measurements` : champs du projet (provenance pas encore suivie pour eux : documentaire pour l'instant) ;
 *  - `hints` : textes (noms, emplacement) qui ne servent que d'indice, jamais de valeur réglementaire.
 * Communes à toutes les règles (contexte de la partie : édition, neuf ou existant, src/rules/context.ts) : `PART`, lues sur
 * l'élément et ses ancêtres, et la position dans l'arbre (`@parent`, élément déplacé par l'assistant).
 *
 * Usage : un constat n'est reclassé « anomalie potentielle » (src/assist/unconfirmed.ts) que si une valeur non confirmée
 * figure parmi ses dépendances ; l'ensemble des propriétés réglementaires (marques « ? », valeurs historiques) en est
 * déduit. Contrôles en CI (test/ruleDependencies.test.ts) : toute propriété lue par le moteur figure ici ; retirer une
 * propriété qui change un constat n'est possible que si elle est déclarée pour cette règle (cas fonctionnels).
 */
import type { RuleDependencies } from '../../rules/types';

export type { RuleDependencies };

/** Contexte de la partie (édition applicable, neuve ou existante), lu sur l'élément et ses ancêtres pour toute règle. */
export const PART = ['installedOn', 'oldPart', 'installationKind'];
export const PART_META = ['installationKind', 'installationDate', 'rgieVersion', 'derogations', 'ruleset'];
/** Dates des modifications du Livre 1 (1/6/2023, 1/3/2025…) : réponse « tableau fait avant / après le 1/6/2023 ». */
const DATED = ['rgie2023'];

/** Différentiel reconnu (src/model/tree.ts isRcd) ; circuit terminal (isCircuit : protections en série exclues). */
const RCD = ['device', 'residualCurrent'];
const CIRCUIT = ['device', 'residualCurrent', 'series'];
/** Entrées du calcul de chute de tension et de court-circuit (src/calc/electrical.ts). */
const CALC_CIRCUIT = ['device', 'ratedCurrent', 'curve', 'poles', 'series', 'residualCurrent'];
const CALC_LOADS = ['length', 'lengthEstimated', 'farthestLength', 'section', 'material', 'power', 'cosPhi', 'count', 'series', 'device'];

const d = (x: Partial<RuleDependencies>): RuleDependencies => ({ node: [], upstream: [], downstream: [], circuit: [], tree: [], meta: [], measurements: [], hints: [], ...x });

export const BE_DEPENDENCIES: Record<string, RuleDependencies> = {
  'R-RULESET-UNKNOWN': d({ meta: ['ruleset'] }),
  'R-COUNTRY-OPTION': d({ node: ['cableType'], meta: ['ruleset'] }),
  'R-OLD-RGIE': d({ meta: ['installationDate', 'rgieVersion', 'installationKind'] }),
  'R-INSTALL-DATE': d({ meta: ['installationDate', 'installationKind'] }),
  'R-DOC-INSTALLER': d({ meta: ['installer.name'] }),
  'R-DOC-ADDRESS': d({ meta: ['site.street', 'site.city'] }),
  'R-DOC-SUPPLY': d({ meta: ['supply'] }),
  'R-EARTHING-UNKNOWN': d({ meta: ['earthing'] }),
  'R-TNC': d({ node: ['applianceType', ...CIRCUIT], meta: ['earthing', 'tnVariant', ...PART_META] }),
  'R-KIND-UNKNOWN': d({ meta: ['installationKind'] }),
  'R-DOC-NUMBER': d({ meta: ['docNumber'] }),
  'R-DOC-QUALITY': d({ meta: ['installer.name', 'installer.quality'] }),
  'R-DOC-LOOSE': d({ tree: ['@parent'] }),
  'R-DOC-NOT-DRAWN': d({ downstream: [...CIRCUIT, 'wetRoom', 'applianceType', 'power', ...DATED], meta: ['survey'] }),
  'R-EARTH-MISSING': d({ meta: ['survey.earth', 'commonEarth'] }),
  'R-EARTH-VALUE': d({ meta: ['commonEarth'], measurements: ['earthResistanceOhm'] }),
  'R-EARTH-COMMON': d({ meta: ['commonEarth'], measurements: ['earthResistanceOhm'] }),
  // Seuls comptent les 30 mA qui alimentent un circuit du 5e alinéa de 4.2.4.3 b (type d'appareil, salle de bain).
  'R-EARTH-30': d({ downstream: [...CIRCUIT, 'applianceType', 'wetRoom'], meta: ['commonEarth'], measurements: ['earthResistanceOhm'] }),
  'R-INSULATION': d({ node: CIRCUIT, downstream: CIRCUIT, measurements: ['insulationMOhm', 'insulationGeneral', 'insulationByCircuit'] }),
  'R-BONDING': d({ measurements: ['bondingOk'] }),
  'R-BONDING-SUPP': d({ tree: ['wetRoom'], measurements: ['supplementaryBonding'] }),
  'R-RCD-TEST': d({ node: RCD, measurements: ['rcdTests'] }),
  'R-RCD-TRIP': d({ node: [...RCD, 'rcdType', 'rcdSelective'], measurements: ['rcdTests'] }),
  'R-MEAS-MISSING': d({ downstream: CIRCUIT, measurements: ['earthResistanceOhm', 'insulationMOhm', 'insulationByCircuit'] }),
  'R-PROT-RATING-MISSING': d({ node: ['ratedCurrent'] }),
  'R-POLES-NO-NEUTRAL': d({ node: ['device', 'poles'], meta: ['supply'] }),
  'R-PROT-KA-MISSING': d({ node: ['device', 'breakingCapacity'] }),
  'R-RCD-SENS-MISSING': d({ node: RCD }),
  'R-RCD-SELECTIVITY': d({ node: RCD, upstream: RCD }),
  'R-RCD-TYPE-A': d({ node: [...RCD, 'rcdType'] }),
  'R-RCD-HEAD-RATING': d({ node: [...RCD, 'ratedCurrent'], upstream: RCD }),
  'R-CABLE-SECTION-MISSING': d({ node: ['section', 'cableType', 'conductors', 'current'] }),
  'R-CABLE-DATA-MISSING': d({ node: ['section', 'cableType', 'conductors', 'current'] }),
  'R-CABLE-MIN': d({ node: ['section', 'current'], upstream: ['device', 'ratedCurrent', ...DATED], downstream: [] }),
  'R-CABLE-PROT': d({ node: ['section', 'current'], upstream: ['device', 'ratedCurrent'] }),
  'R-CABLE-CURRENT-UNKNOWN': d({ node: ['current'] }),
  'R-CABLE-IZ': d({ node: ['section', 'current'], upstream: ['device', 'ratedCurrent'] }),
  'R-CABLE-NO-OVERCURRENT': d({ node: ['section', 'current'], upstream: ['device'] }),
  'R-SOCKET-EARTH': d({ node: ['earth', 'socketKind'], upstream: RCD }),
  'R-SOCKET-CHILD': d({ node: ['childSafety', 'threePhase', ...DATED], upstream: DATED }),
  'R-SOCKET-IPXXD': d({ node: ['childSafety', 'threePhase', 'inBoard', 'socketKind', ...DATED], upstream: DATED }),
  'R-SOCKET-MAX': d({ node: CIRCUIT, downstream: ['series'] }),
  'R-SOCKET-SECTION': d({ node: [...CIRCUIT, 'ratedCurrent'], downstream: ['section', 'inBoard', 'count', 'series'] }),
  'R-DEDICATED-CIRCUIT': d({ node: ['applianceType', 'power'], upstream: ['series'], circuit: ['applianceType', 'power'] }),
  'R-CIRCUIT-NAME': d({ node: CIRCUIT, hints: ['circuitName'] }),
  'R-WETROOM-NAME': d({ node: [...CIRCUIT, 'wetRoom', 'applianceType'], upstream: RCD, downstream: ['wetRoom', 'applianceType', 'power', 'series'], hints: ['circuitName', 'name'] }),
  'R-BATH-SOCKET': d({ node: ['wetRoom'], hints: ['location', 'circuitName', 'name'] }),
  'R-BATH-IP': d({ node: ['wetRoom', 'splashProof', 'lightType'], hints: ['location', 'circuitName', 'name'] }),
  'R-SOCKET-APPLIANCES': d({ node: ['count'], downstream: ['@parent'] }),
  'R-EV-MANUAL': d({ node: ['applianceType', ...DATED], upstream: DATED }),
  'R-PV-MANUAL': d({ node: ['inverterType'], tree: ['inverterType', 'power'] }),
  'R-RCD-MAIN': d({ node: CIRCUIT, upstream: RCD, downstream: ['series'], tree: RCD, meta: ['survey.rcd'] }),
  'R-RCD30': d({ node: [...CIRCUIT, 'wetRoom'], upstream: [...RCD, ...DATED], downstream: ['wetRoom', 'applianceType', 'power', 'series'], meta: ['survey.rcd30'] }),
  // Un circuit ajouté à partir du 1/6/2023 suit la règle (6.5.8.1, 1) : dates des circuits en aval
  // Limite de 8 seulement si le 30 mA alimente un circuit du 5e alinéa de 4.2.4.3 b (type d'appareil, salle de bain).
  'R-RCD30-MAX': d({ node: [...RCD, ...DATED], upstream: DATED, downstream: [...CIRCUIT, ...DATED, ...PART, 'applianceType', 'wetRoom'] }),
  'R-RCD30-DATE': d({ node: [...CIRCUIT, ...DATED], upstream: [...RCD, ...DATED], downstream: [...CIRCUIT, 'wetRoom', 'applianceType', 'power', ...DATED] }),
  'R-VDROP': d({ node: CALC_CIRCUIT, upstream: [...CALC_CIRCUIT, ...CALC_LOADS], downstream: CALC_LOADS, meta: ['supply', 'mainCurrent'] }),
  'R-VDROP-RATING': d({ node: CALC_CIRCUIT, upstream: [...CALC_CIRCUIT, ...CALC_LOADS], downstream: CALC_LOADS, meta: ['supply', 'mainCurrent'] }),
  'R-ICC-LMAX': d({ node: CALC_CIRCUIT, upstream: [...CALC_CIRCUIT, ...CALC_LOADS], downstream: CALC_LOADS, meta: ['supply', 'mainCurrent'] }),
};

/** Toutes les propriétés d'élément dont dépend au moins une règle (hors indices textuels), contexte de la partie compris. */
export function propsOf(deps: Record<string, RuleDependencies>): Set<string> {
  const out = new Set<string>([...PART, ...DATED, '@parent']);
  for (const x of Object.values(deps)) for (const k of [...x.node, ...x.upstream, ...x.downstream, ...x.circuit, ...x.tree]) out.add(k);
  return out;
}
