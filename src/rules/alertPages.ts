/**
 * Fiche publique de chaque alerte du contrôle (site/apprendre/alerte-<slug>.html en français, site/<langue>/apprendre/
 * pour le néerlandais, l'anglais et l'allemand, même slug) : le message reformulé, pourquoi la règle existe et comment
 * résoudre le problème. Le lien « En savoir plus » d'un constat y mène, dans la langue de l'application.
 * Sources des fiches : learn/<langue>/alertes/<slug>.json ; test/learn.test.ts vérifie que chaque alerte a sa fiche,
 * dans chaque langue.
 */
import type { Lang } from '../i18n';

export const ALERT_PAGES: Readonly<Record<string, string>> = {
  'R-RULESET-UNKNOWN': 'referentiel-inconnu',
  'R-OLD-RGIE': 'projet-ancien-rgie',
  'R-INSTALL-DATE': 'installation-neuve-avant-2020',
  'R-EARTHING-UNKNOWN': 'schema-de-liaison-a-la-terre-inconnu',
  'R-TNC': 'schema-tn-c-interdit',
  'R-KIND-UNKNOWN': 'installation-neuve-ou-existante',
  'R-DOC-INSTALLER': 'nom-du-responsable-manquant',
  'R-DOC-ADDRESS': 'adresse-manquante',
  'R-DOC-SUPPLY': 'tension-d-alimentation-manquante',
  'R-DOC-NUMBER': 'numero-du-dossier-manquant',
  'R-DOC-QUALITY': 'qualite-du-responsable-manquante',
  'R-DOC-LOOSE': 'element-non-raccorde',
  'R-DOC-NOT-DRAWN': 'element-present-non-dessine',
  'R-EARTH-MISSING': 'prise-de-terre-absente',
  'R-EARTH-VALUE': 'resistance-de-terre-trop-elevee',
  'R-EARTH-30': 'terre-au-dela-de-30-ohms',
  'R-EARTH-COMMON': 'prise-de-terre-commune',
  'R-INSULATION': 'isolement-insuffisant',
  'R-BONDING': 'liaisons-equipotentielles-non-conformes',
  'R-BONDING-SUPP': 'liaison-equipotentielle-salle-de-bain',
  'R-RCD-TEST': 'essai-du-differentiel-non-conforme',
  'R-RCD-TRIP': 'differentiel-trop-lent',
  'R-MEAS-MISSING': 'mesures-non-encodees',
  'R-PROT-RATING-MISSING': 'calibre-non-renseigne',
  'R-POLES-NO-NEUTRAL': 'disjoncteur-sur-reseau-sans-neutre',
  'R-PROT-KA-MISSING': 'pouvoir-de-coupure-non-renseigne',
  'R-RCD-SENS-MISSING': 'sensibilite-du-differentiel-non-renseignee',
  'R-RCD-SELECTIVITY': 'differentiels-non-selectifs',
  'R-RCD-MAIN': 'differentiel-300-ma-absent',
  'R-RCD30': 'differentiel-30-ma-exige',
  'R-RCD30-MAX': 'plus-de-8-circuits-sous-un-30-ma',
  'R-RCD30-DATE': 'date-du-tableau-inconnue',
  'R-RCD-TYPE-A': 'differentiel-de-type-ac',
  'R-CABLE-IZ': 'courant-admissible-a-verifier',
  'R-RCD-HEAD-RATING': 'differentiel-de-tete-sous-40-a',
  'R-CABLE-SECTION-MISSING': 'section-non-renseignee',
  'R-CABLE-DATA-MISSING': 'cable-sans-caracteristiques',
  'R-CABLE-MIN': 'section-de-cable-trop-faible',
  'R-CABLE-PROT': 'protection-trop-forte-pour-le-cable',
  'R-CABLE-CURRENT-UNKNOWN': 'courant-alternatif-ou-continu-inconnu',
  'R-CABLE-NO-OVERCURRENT': 'circuit-sans-disjoncteur',
  'R-SOCKET-EARTH': 'prise-sans-terre',
  'R-SOCKET-CHILD': 'prise-sans-securite-enfant',
  'R-SOCKET-IPXXD': 'prise-sans-obturateurs-ipxx-d',
  'R-SOCKET-MAX': 'plus-de-8-points-sur-un-circuit',
  'R-SOCKET-SECTION': 'circuit-de-prises-sous-2-5-mm2',
  'R-DEDICATED-CIRCUIT': 'appareil-sans-circuit-dedie',
  'R-CIRCUIT-NAME': 'circuit-sans-nom',
  'R-WETROOM-NAME': 'salle-de-bain-sans-30-ma',
  'R-BATH-SOCKET': 'prise-dans-une-salle-de-bain',
  'R-BATH-IP': 'materiel-non-etanche-salle-de-bain',
  'R-SOCKET-APPLIANCES': 'plus-d-appareils-que-de-socles',
  'R-EV-MANUAL': 'borne-de-recharge-a-verifier',
  'R-PV-MANUAL': 'photovoltaique-a-verifier',
  'R-VDROP': 'chute-de-tension-trop-forte',
  'R-VDROP-RATING': 'chute-de-tension-au-calibre',
  'R-ICC-LMAX': 'circuit-trop-long-pour-le-court-circuit',
  'R-COUNTRY-OPTION': 'valeur-d-un-autre-pays',
  'R-UNCONFIRMED': 'valeurs-non-confirmees',
  'R-HISTORIC': 'valeurs-anciennes-a-confirmer',
  'R-CONTRADICTION': 'informations-contradictoires',
};

export const ALERT_PAGE_BASE = 'https://ampliplan.org/apprendre/';

/** Adresse de la fiche d'une alerte dans la langue donnée (français par défaut), ou undefined si elle n'en a pas. */
export function alertPageUrl(ruleId: string, lang: Lang = 'fr'): string | undefined {
  const slug = ALERT_PAGES[ruleId];
  const base = lang === 'fr' ? ALERT_PAGE_BASE : `https://ampliplan.org/${lang}/apprendre/`;
  return slug ? `${base}alerte-${slug}.html` : undefined;
}
