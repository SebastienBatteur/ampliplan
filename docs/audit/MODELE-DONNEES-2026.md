# Fiabilité du modèle de données : analyse et plan (version courte)

Date : 28/11/2026 · Branche `data-provenance` (depuis `main` à 9b4e30d) · Analyse seulement : **aucune modification du
modèle avant validation de l'ADR-0010**.

## 1. Constat principal

Les valeurs par défaut du schéma sont écrites dans le projet et ne se distinguent plus d'une saisie (annexe
`provenance/valeurs-par-defaut.md`, 49 propriétés tracées fichier:ligne). Sur un relevé d'installation existante :

| Criticité | Propriétés | Effet type |
|---|---|---|
| Haute (7) | protection `device`, `ratedCurrent`, `poles`, `curve` ; câble `section` ; prise `earth`, `childSafety` | masque « calibre / section inconnus » ; fusible traité comme disjoncteur (tableau 4.11) ; Lmax et chute faussés ; prise sans terre ni obturateurs non signalée |
| Moyenne (6) | `breakingCapacity`, `cableType`, `conductors`, `light.count`, `applianceType`, `inverterType` | mentions du schéma inventées ; charge sous-estimée ; PV confondu avec une batterie |
| Basse (36) | symboles, placement, domotique | affichage seulement |

Défauts posés hors du schéma, criticité haute : imports Volter, Condui, Draadwijs, PlanElec et Trikker contrôlés comme
du **neuf** (`installationKind: 'new'` du projet vide) ; import PDF qui garde un différentiel général 300 mA / 40 A /
type A inventé ; corrections en un clic qui **réécrivent le fait relevé** (la non-conformité disparaît sans travaux).

Architecture proposée : `docs/adr/0010-provenance-des-valeurs.md` (relevé sans défaut écrit + dossier de preuves
existant étendu ; quatre options comparées).

## 2. Les 13 anomalies connues

FN = faux négatif (non-conformité masquée), FP = faux positif. « Modèle » : la correction dépend de l'ADR-0010.

| # | Règle | Cause | Risque | Criticité | Correction envisagée | Dépend du modèle |
|---|---|---|---|---|---|---|
| 1 | R-RCD30-DATE | sans tableau dans la chaîne, aucune question de date n'est posée | **FN** : prises sans 30 mA non signalées sur un relevé non daté | **Haute** | poser la question au niveau du projet quand aucun tableau n'est dans la chaîne | non — **corrigée le 28/11 (1fae249)** |
| 2 | R-WETROOM-NAME | la déclaration globale « 30 mA présent » efface l'indice pour tous les circuits | **FN** : salle de bain hors 30 mA non signalée | **Haute** | ne retenir la déclaration que pour les circuits sans 30 mA dessiné… à condition qu'elle les vise ; sinon indice maintenu | non — **corrigée le 28/11 (1fae249)** |
| 3 | R-ICC-LMAX | fusible : aucun calcul, aucun constat | **FN** : longueur protégée non vérifiée en silence | Haute | constat « à vérifier » (fusible : caractéristique non modélisée) | non — **corrigée le 28/11 (1fae249)** |
| 4 | R-ICC-LMAX | longueur inconnue : aucun constat | FN silencieux (le registre dit déjà « données insuffisantes ») | Moyenne | constat « données insuffisantes » non bloquant, regroupé | non — **corrigée le 28/11 (1fae249)** |
| 5 | R-VDROP | longueur inconnue : aucun constat | idem (avertissement, pas sécurité) | Basse | idem #4 | non — **corrigée le 28/11 (1fae249)** |
| 6 | R-RCD30-MAX | date lue sur le différentiel, pas sur les circuits comptés | **FN** : 9e circuit ajouté après 2023 non signalé | Moyenne | date la plus récente des circuits comptés | non — **corrigée le 28/11 (1fae249)** |
| 7 | R-PROT-RATING-MISSING | calibre par défaut 20 A | **FN** : calibre inconnu non signalé | **Haute** | ADR-0010 | **oui** |
| 8 | R-RCD-HEAD-RATING | calibre par défaut 20 A | **FP** : « < 40 A » sur une valeur jamais saisie | Moyenne | ADR-0010 | **oui** |
| 9 | R-OLD-RGIE | contexte du projet seulement | information manquante sur une partie ancienne | Basse | contexte par partie | non |
| 10 | R-INSTALL-DATE | date au format non reconnu ignorée | projet supposé neuf (plutôt FP) | Basse | constat « date non reconnue » | non |
| 11 | R-INSTALL-DATE | partie « neuve » datée d'avant 2020 | partie basculée en existant sans avertissement | Basse | constat sur la partie | non |
| 12 | R-DOC-INSTALLER | constat classé selon le projet | mention non bloquante pour une extension neuve | Basse (documentaire) | classement par partie | non |
| 13 | R-DOC-SUPPLY | seul un champ non vide est vérifié | nature du courant non contrôlée (3.1.2.1) | Basse (documentaire) | valeur structurée (réseau + nature) | **oui** (format de `supply`) |

**Priorité (peuvent masquer une non-conformité, sans dépendre du modèle)** : #1, #2, #3, puis #6, #4 — **corrigées le 28/11** avec #5 (commit 1fae249), cas devenus tests de non-régression, 6 mutants tués. Effet visible : un projet sans longueurs de câbles reçoit « vérifications à faire ». Corrigé aussi : un transformateur ne suffit plus à conclure (TBTS ou secondaire protégé non établis → « à vérifier »), voir ADR-0010, décision 5. Ce sont des
corrections du moteur seul ; elles peuvent être faites avant ou pendant l'ADR-0010. Limite du runner (corrigée le 28/11, commit 762b56c) : un cas « doit échouer » était exécuté avec `it.fails`, aussi satisfait par une exception pendant la
construction du projet, pas seulement par l'écart documenté. Les auteurs des cas ont vérifié l'échec par sondage, mais
rien ne le garantissait. Désormais, le projet est construit hors de toute attente d’échec et seul le résultat comparé
peut différer : une exception fait échouer le test.

## 3. Les 19 cas non modélisés, par priorité

Aucun ne justifie une règle bloquante sur une interprétation non établie. Fréquence : estimation pour les logements
belges.

| Priorité | Cas (nombre) | Risque électrique | Fréquence | Effet sur la fiabilité | Complexité | Validation humaine |
|---|---|---|---|---|---|---|
| 1 | **Prise de terre commune** des immeubles (4 : seuil de 30 Ω, sectionneur commun, obligation depuis le 1/6/2020) | élevé (protection contre les contacts indirects) | élevée (appartements) | élevée : seuil 100 / 30 Ω faux pour un appartement | faible : une propriété de projet « terre commune » | non (texte clair, 5.4.2.1 c) |
| 2 | **Isolement par circuit** (2 : valeur générale vs par circuit ; TBTS 0,25 MΩ) | moyen | élevée (tout contrôle) | moyenne : faux « non conforme » sur une valeur générale | moyenne : mesures par circuit | non |
| 3 | **Liaison équipotentielle supplémentaire** de la salle de bain avant le 1/3/2025 (1) | élevé | moyenne | moyenne | faible : deux booléens au lieu d'un | non |
| 4 | **Différentiels sélectifs / retardés** (2 : temps 500 ms, sélectivité temporelle) | faible (sélectivité) | moyenne (tête 300 mA S) | faible : faux avertissement | faible : option « S » de `rcdType` | non |
| 5 | **Circuits TBTS / séparation** (1 : salle de bain sans 30 mA) | faible | faible | faible | faible : propriété de circuit | non |
| 6 | **Modification ou extension importante** (1 : dérogation 2023 perdue) | moyen | moyenne | moyenne | moyenne : notion de chantier, liée aux dates par partie | **oui** (notion d'« importante ») |
| 7 | Projet entamé avant 2023, contrôlé après, organisme informé (1) | faible | faible | faible | faible | oui |
| 8 | 2 × 230 V entre deux phases d'un réseau 3 × 230 V (1) | moyen | faible | faible | faible : tension entre conducteurs | non |
| 9 | Canalisations en parallèle (1) | moyen | très faible (logement) | faible | moyenne | non |
| 10 | Liaison courte génératrice / batterie (4.4.2.2 b) (1) | moyen | croissante (batteries) | faible : FP « sans protection » | moyenne : dépend de la modélisation AC/DC | oui |
| 11 | Différentiel à l'origine avec alimentation classe II (1) ; 30 mA supplémentaire à l'origine (1) | faible | faible | faible | moyenne | oui |
| 12 | Alimentation par poste privé (chute de tension) (1) | faible | très faible (logement) | faible | faible | oui (norme non consultée) |
| 13 | Installation entièrement en TBT (isolement facultatif) (1) | nul | très faible | nul | faible | non |

**AC / DC, photovoltaïque, batteries.** La propriété de câble `current` (ac / dc) existe depuis la branche
`regulatory-registry`. Elle est saisie à la main, sinon déduite (en aval d'un panneau, d'un onduleur ou d'une
batterie). La suite logique est de déduire la nature du courant des **ports** des appareils (onduleur : entrée DC,
sortie AC ; batterie : DC), plutôt que de la position dans l'arbre. Cela supprime l'heuristique et prépare le cas 10.
Les règles propres au côté DC (sectionnement, IP, câbles PV) relèvent de normes non consultées : ce sont des
rappels, pas des règles bloquantes.

**Courant admissible.** Au-delà du tableau 4.11 (35 mm²), R-CABLE-IZ demande une vérification. Calculer IZ
(mode de pose, groupement, température) relève de la norme HD 60364-5-52, non consultée : à ne pas automatiser sans
cette source.

## 4. Les 24 tests ignorés

| Nombre | Tests | Pourquoi ignorés | Justifié ? |
|---|---|---|---|
| 19 | `test/rules.cases.test.ts`, cas `notModelled` (§3) | l'information n'est pas représentable dans le modèle ; le cas documente la limite | oui ; chaque cas disparaîtra quand le modèle le permettra |
| 1 | `importCondui.test.ts` « exports réels » | fichiers réels d'un autre logiciel, lus seulement si `CONDUI_SAMPLES` désigne des fichiers locaux | oui : ces fichiers ne doivent pas être versionnés (droits, données de clients) ; des fichiers d'essai synthétiques couvrent le format |
| 1 | `importDraadwijs.test.ts` « fichiers d'exemple réels » | idem, `DRAADWIJS_SAMPLES` | oui |
| 1 | `importPlanelec.test.ts` « exports réels » | idem, `PLANELEC_SAMPLES` | oui |
| 1 | `importVolter.test.ts` « fichiers d'essai réels » | idem, `VOLTER_SAMPLES` | oui |
| 1 | `importPdfDossier.test.ts` « dossiers réels » | idem, `PDF_TEXT_SAMPLES` (dossiers de clients) | oui |

## 5. Plan

| Étape | Contenu | Modifie le modèle ? |
|---|---|---|
| 1 | Validation de l'ADR-0010 | — |
| 2 | Anomalies #1, #2, #3, #6, #4 (moteur seul) ; le runner vérifie aussi qu'un cas « doit échouer » construit son projet sans erreur | non |
| 3 | Relevé : plus de défaut écrit ; imports : `installationKind` jamais « neuf » par défaut, plus de différentiel général inventé | **oui** |
| 4 | Dossier de preuves : base `default` / `imported` / `measured`, écrite par tous les chemins ; duplication ; migration des anciens relevés (« proposée (héritée) ») | **oui** |
| 5 | Corrections en un clic sur un relevé : proposition de travaux au lieu de réécrire le fait | **oui** (comportement à valider) |
| 6 | Interface et PDF : état « proposé » lisible, 4 langues ; le résumé du contrôle dit « aucun constat ≠ conformité » | non |
| 7 | Terre commune, isolement par circuit, liaison supplémentaire (priorités 1 à 3 du §3) — fait, voir §8 | **oui** |
| 8 | Tests : migration d'anciens fichiers, provenance par chemin de création, photo, non-régression, mutation — fait, voir §8 | — |

## 6. Risques résiduels de cette analyse

- Les références fichier:ligne de l'annexe datent du commit 9b4e30d.
- Fréquences du §3 : estimations, pas des statistiques.
- L'effet de l'étape 4 sur les anciens relevés (nombre de « à confirmer ») n'est pas mesuré : à mesurer sur des
  projets d'essai avant la publication.

## 7. Retour arrière

Ce document et l'ADR ne changent pas le code. Pour les étapes suivantes : chaque étape sur des commits séparés ; la
migration n'écrit la provenance qu'au prochain enregistrement et ne modifie jamais une valeur, de sorte qu'un retour
à la version précédente relit les fichiers (bases inconnues ignorées, à couvrir par un test).

## 8. Journal de réalisation

### Étape 2 — moteur seul (28/11, commits 762b56c, 1fae249, d93e41a)

Voir §2 : runner renforcé, anomalies #1 à #6 corrigées, transformateur ≠ TBTS, 6 mutants tués.

### Étape 3 — relevé sans valeur par défaut, imports (28/11, commits d5f281c, 3e6ba12)

| Changement | Impact sur les projets | Compatibilité |
|---|---|---|
| Création dans une partie existante (relevé) sans les valeurs de `SURVEY_UNSET` : appareil, calibre, pôles, courbe, pouvoir de coupure ; type, section, conducteurs du câble ; terre et obturateurs de la prise ; transformateur « de sécurité ». Chemins : ajout dans l'arbre, appareil en série (n'hérite plus du calibre du dessus), ajout depuis le plan, pictogrammes lus par l'IA, appareil vu sur la photo | Relevés **nouvellement saisis** : plus de « données insuffisantes » tant que les valeurs ne sont pas renseignées. Conception : inchangée. Projets existants : inchangés (valeurs déjà écrites ; traitées à l'étape 4, provenance historique) | aucun changement de format |
| Moteur : dans un relevé, prise sans terre ou sans obturateurs renseignés → « informations insuffisantes » (non bloquant) au lieu d'être supposée conforme | idem ; en conception, une valeur absente reste le symbole par défaut | — |
| Import PDF : plus de différentiel général inventé ; seules les valeurs lues | Dossiers PDF réimportés : le tableau est sous le compteur, « différentiel général » à dessiner ; le contrôle le signale (R-RCD-MAIN : « informations insuffisantes », vérifié) | — |
| Imports (Condui, Draadwijs, PlanElec, Volter, Trikker, PDF) : éléments sans valeur par défaut, réseau vide s'il n'est pas dans le fichier, projet « installation existante » avec un avertissement | Un import devient un relevé : plus de constats « données insuffisantes », moins de non-conformités bloquantes. L'utilisateur repasse le projet en « neuf » s'il s'agit d'une conception | `installationKind` reste `new` ou `existing` : une valeur « inconnu » ferait refuser le fichier par les versions publiées (énumération stricte, `src/model/migrate.ts`) |

Non traité à cette étape (suite du plan) : corrections en un clic sur un relevé (ADR-0010, décision 3), provenance
historique et dossier de preuves (décisions 1 et 2), duplication, valeurs implicites à la lecture (décision 7 :
`device ?? 'mcb'` dans le moteur, les calculs, les étiquettes), types de transformateur et caractéristique S, essai
d'ouverture dans la version précédente. Les kits de pièce (`plan/roomKit.ts`) et les modèles (`model/templates.ts`)
gardent des valeurs de conception : ce sont des aides à la conception.

Retour arrière : `git revert` des deux commits ; aucun fichier n'est migré.

### Étape 4 — origine et confirmation, anciens projets, duplication, compatibilité (28/11)

| Changement | Impact sur les projets | Compatibilité |
|---|---|---|
| Origine et confirmation séparées : une confirmation garde l'origine (`origin`), l'auteur (`by` = installateur) et la date ; une correction à la main rend l'origine « manuelle ». Nouvelles origines : `default`, `imported`, `measured`, `calculated`, `historicUnknown` | Aucun changement visible pour les valeurs de l'assistant. Correction : une valeur de l'assistant modifiée dans les propriétés restait « non confirmée » (la fonction existait mais n'était pas branchée) ; elle devient « manuelle » | `basis` garde l'état en vigueur : les versions précédentes lisent la confirmation comme avant |
| Anciens projets (sans `meta.provenanceSince`) : à l'ouverture, les valeurs utiles au contrôle des parties existantes sont inscrites « historiques » (`evidence.historic`), égales ou non au défaut ; avertissement ; rien n'est modifié ni confirmé | Un constat « à confirmer » (R-HISTORIC, non bloquant) : le projet passe en « vérifications à faire » au lieu d'un silence. Mesure sur les 438 cas du moteur ouverts comme anciens fichiers : 162 reçoivent « à confirmer », **aucun autre constat ne change** (test `historicMigration`). Les non-conformités ne sont pas reclassées | Liste à part, ignorée des versions précédentes : elles présentent ces valeurs comme avant (vérifié par l'essai) |
| Confirmation élément par élément : « Vérifié sur place » dans les propriétés (une étape d'annulation) ; jamais en bloc | — | — |
| Duplication : provenance et valeurs historiques copiées avec les nouveaux identifiants | Une copie d'une valeur non confirmée reste non confirmée | — |
| Import Eendraadschema : réseau vide s'il n'est pas dans le fichier (oubli de l'étape 3) | — | — |
| Essai de compatibilité réel : `npm run test:compat [-- <ref>]` (version précédente exécutée dans un arbre de travail git temporaire) | — | Technique : vérifiée contre `main` 002b23a. Sémantique : une prise de relevé sans terre renseignée est silencieuse dans la version précédente ; `minReaderVersion` non relevé (décision du 28/11, à revoir avant une version de bureau) |

Incident pendant l'écriture de l'outil : la première version retirait l'arbre temporaire sans retirer d'abord la
jonction vers `node_modules`, ce qui a vidé en partie le `node_modules` de la copie de travail (dossier temporaire,
réinstallé depuis le fichier de verrouillage). Corrigé : la jonction est retirée d'abord, et rien n'est supprimé si
elle subsiste.

Limites : un élément ajouté plus tard par une version précédente n'est pas reconnu (elle n'écrit pas de
provenance) ; les données du projet (réseau, schéma de liaison à la terre d'un ancien fichier) ne sont pas
marquées ; les valeurs importées ne reçoivent pas encore d'entrée `imported`.

Retour arrière : `git revert` des commits ; les fichiers enregistrés gardent `meta.provenanceSince` et
`evidence.historic`, ignorés par les versions qui ne les connaissent pas.

### Étape 5 — relevé et travaux séparés (28/11)

| Changement | Impact sur les projets | Compatibilité |
|---|---|---|
| Corrections en un clic décrites par des modifications (`changes`) appliquées par une seule fonction (`applyChanges`) | Conception : inchangée (correction directe, annulable) | — |
| Partie relevée : le bouton devient « Proposer : … » ; la correction est enregistrée (`evidence.corrections`, valeur relevée gardée) ; **l'arbre n'est pas modifié** ; le constat reste | Un relevé n'efface plus une non-conformité sans travaux (anomalie de criticité 3, décision 8) | Liste à part : la version précédente l'ignore, la garde au réenregistrement et ne modifie pas le relevé (vérifié par l'essai) |
| « Travaux réalisés » : modifications appliquées, valeurs confirmées (origine `proposed`, auteur, date), retirées des valeurs historiques, historique avant / après ; « Retirer la proposition » | Le constat disparaît seulement à la confirmation des travaux | — |
| Liste « Corrections proposées (n) » en fin de contrôle ; état projeté calculé (`projectedProject`) | Prépare le rapport avant / après | — |

Vérifications : 9 tests de modèle (proposition, travaux, valeur historique, retrait, remplacement, élément supprimé,
30 mA ajouté avant la terre, conception, aller-retour `.voltaplan`), 3 tests d'interface du panneau Contrôle ;
8 mutants (8 / 8 tués) ; essai de compatibilité contre `main` 002b23a.

Limites : une version précédente n'affiche pas la proposition et son bouton modifie encore le relevé ; la correction
« nouveau 30 mA » crée un différentiel 40 A type A (valeurs de conception, confirmées par les travaux : à revoir
dans les propriétés si l'appareil posé diffère) ; pas encore de liste de travaux ni de rapport avant / après
imprimés ; pas de vérification à la main dans l'application.

Retour arrière : `git revert` des commits ; les fichiers enregistrés gardent `evidence.corrections`, ignoré par les
versions qui ne le connaissent pas.

### Étape 6 — interface et dossier imprimé (28/11)

| Changement | Impact sur les projets | Compatibilité |
|---|---|---|
| Marque « ? » sur chaque valeur non confirmée (assistant, import, valeur historique d'une partie existante) : unifilaire à l'écran et imprimé, liste des circuits, export CSV ; repère marqué pour une prise ou un autre point | Un ancien relevé ouvert montre ses valeurs « ? » jusqu'à la confirmation sur place ; une conception sans assistant ne change pas | aucun changement de format |
| Légende de la marque (4 langues) : sous l'unifilaire, dans le cartouche, page des symboles, liste des circuits, synthèse | — | — |
| Synthèse du contrôle imprimée même sans constat ; corrections proposées listées (date, règle) ; « aucun constat » ≠ attestation de conformité (écran et dossier) | Le dossier d'un projet sans constat porte désormais une page de synthèse | — |

Vérifications : 8 tests (marques, libellés, unifilaire, liste des circuits, synthèse sans constat, corrections
dans la synthèse) ; 6 mutants (6 / 6 tués) ; vérification visuelle dans l'application (unifilaire, contrôle en
thème sombre, aperçu d'impression : cartouche sans débordement).

Correction (29/11) : une première mesure avait laissé croire que la page des constats « Contrôle RGIE » dépassait la
hauteur de la page ; c'était un artefact de mesure (`scrollHeight`), le contenu s'arrête bien avant le bas de la page.

Limites : la liste de matériel n'est pas marquée ; les propriétés d'un élément ne montrent pas de « ? » champ par
champ (l'encart « à confirmer » de l'étape 4 les nomme) ; le dessin du tableau (étiquettes) n'est pas marqué.

Retour arrière : `git revert` des commits ; aucun fichier n'est modifié.

### Étape 7 — terre commune, isolement par circuit, liaison supplémentaire (28-29/11)

Textes relus dans le PDF officiel (Livre 1, 2026) : 5.4.2.1 c (p. 176-177), 6.4.5.1 et tableau 6.1 (p. 201),
6.5.8.1, 3 et 3.4 (p. 208-209), 8.2.1, 15 (p. 276).

| Changement | Impact sur les projets | Compatibilité |
|---|---|---|
| `meta.commonEarth` (case dans l'onglet Projet, mention dans le cartouche avec le sectionneur commun, 7°) : seuil de 30 Ω, constat R-EARTH-COMMON ; R-EARTH-VALUE (100 Ω) et R-EARTH-30 ne s'appliquent pas ; la prise de terre n'a pas à être dessinée | Appartements : seuil juste (30 Ω au lieu de 100 Ω) ; plus de « terre manquante » sur l'unité | Version précédente : ignore le champ, applique 100 Ω et demande la terre (plus sévère, pas plus laxiste) |
| `measurements.insulationGeneral` (valeur générale, circuits ensemble) et `insulationByCircuit` (tableau par circuit) : un circuit < 0,5 MΩ → non conforme sur ce circuit ; valeur générale < 0,5 MΩ → mesure par circuit (vérification), sauf si chaque circuit a sa valeur. Import Draadwijs : « isolatie algemeen » marqué valeur générale | Anciens projets : inchangés (une valeur sans indication garde son sens) | Version précédente : traite la valeur générale comme une non-conformité (plus sévère) et ignore les valeurs par circuit |
| `measurements.supplementaryBonding` (complète / incomplète / absente) : constat R-BONDING-SUPP ; dérogations 6.5.8.1, 3.4 et 8.2.1, 15.2 en vérification, jamais acquises | Rien tant que non renseigné | Version précédente : ignore le champ (silence ; `bondingOk` reste lu) |

Cas fonctionnels : 5 cas « non modélisés » deviennent exécutés (terre commune ×3, valeur générale, liaison
supplémentaire) et 16 cas ajoutés ; le cas « terre commune à 31 Ω » de R-EARTH-30 attend désormais le silence (le
constat est porté par R-EARTH-COMMON : pas de double constat). Restent non modélisés : obligation de la terre commune
pour les immeubles depuis le 1/6/2020 (type de bâtiment), seuil TBTS de 0,25 MΩ (tension du circuit).
Vérifications : 3 tests d'interface de l'onglet Projet ; 8 mutants (8 / 8 tués) ; un mutant existant
(`terre-30-vers-35`) rendu non ambigu.

Limites : la localisation du sectionneur commun n'est pas exigée par une règle (7°) ; la présence d'une salle de bain
n'est pas déduite pour demander l'état de la liaison supplémentaire ; une valeur par circuit d'un circuit supprimé
reste dans les mesures (ignorée).

Retour arrière : `git revert` des commits ; les champs ajoutés sont facultatifs et ignorés des versions précédentes.

### Étape 8 — tests par chemin, non-régression (29/11)

Inventaire préalable des tests existants par chemin (création, série, sauvegarde et relecture, import PDF et
Eendraadschema déjà couverts), puis ajout de ce qui manquait :

| Chemin | Test ajouté | Constat |
|---|---|---|
| Imports Condui, Draadwijs, PlanElec, Volter | fichier sans caractéristiques → installation existante, aucune valeur réglementaire sur les protections et câbles (prises aussi pour Draadwijs et PlanElec) ; aide commune `test/importSurvey.ts` | conformes |
| Duplication (magasin) | la copie d'un relevé incomplet n'a pas plus de valeurs que l'original | conforme |
| Travaux réalisés | seule la propriété corrigée est écrite | conforme |
| Migration d'un ancien relevé incomplet | rien n'est ajouté | conforme |
| Lecture de photo acceptée | seules les valeurs lues sont écrites | conforme |
| Liste des circuits et CSV | protection et câble inconnus restent vides | conforme |
| Export Eendraadschema | pôles et sensibilité inconnus vides ; prise de relevé jamais « avec terre » supposée | **corrigé** : l'export écrivait 2 pôles, 300 mA et « avec terre / obturateurs » pour une donnée inconnue (décision 7). Le format n'a pas d'« inconnu » : la case reste décochée pour un relevé ; en conception, inchangé |

Mutation : 6 mutants (un défaut inventé par importeur, deux dans l'export), 6 / 6 tués ; les tests d'import, de
chemins et de l'onglet Projet sont ajoutés à la suite de mutation. Essai de compatibilité étendu aux champs de
l'étape 7 (gardés par la version précédente au réenregistrement).

Limites : l'export Trikker omet une donnée inconnue (le comportement de Trikker devant un attribut absent n'est pas
vérifié) ; l'effet d'un champ vide dans Eendraadschema même n'est pas vérifié (seul l'import de VoltaPlan l'a été) ;
les fichiers Trikker réels restent hors du dépôt (tests sautés sans eux).

Retour arrière : `git revert` des commits.

### Relecture indépendante de la branche (29/11)

Relecture par un agent IA distinct (lecture seule du contenu commité, sans exécution) : ce n'est **pas** une
validation humaine. Défauts relevés et corrigés, chacun avec un test et un mutant :

| Défaut | Correction |
|---|---|
| Une correction en un clic était proposée pour une prise de relevé dont la terre ou les obturateurs étaient seulement **inconnus** ; « Travaux réalisés » aurait confirmé une valeur que personne n'a vérifiée | aucune correction pour une donnée inconnue, contradictoire ou une mesure à faire : elle se renseigne |
| Deux circuits proposés sous le même 30 mA à 7 circuits : 9 circuits après les travaux | les places promises par des corrections proposées comptent ; à l'exécution, un 30 mA plein (ou qui n'en est plus un) est remplacé par un nouveau |
| Travaux confirmés sur une proposition périmée (circuit déplacé à la main entre-temps) : retour à l'ancienne place | la proposition est remplacée (`superseded`), rien n'est appliqué |
| Même défaut d'isolement saisi par circuit et en valeur saisie : deux constats | un seul constat |
| Valeurs d'isolement de circuits supprimés gardées et non signalées | retirées avec les autres références, signalées par la vérification d'intégrité |
| Historique des travaux : valeur « avant » prise à la proposition | valeur de l'arbre au moment de la confirmation |
| Mesure d'isolement générale demandée alors que chaque circuit a la sienne | plus demandée |

Vérification dans l'application (navigateur intégré, serveur de développement) : les six vues, l'onglet Projet
(isolement par circuit saisi au clavier → constat sur le circuit), le contrôle, l'aperçu d'impression et la création
d'un relevé par l'assistant, sans erreur dans la console. Elle a révélé un défaut, corrigé : un relevé créé par
« Créer maintenant » recevait le réseau « 2 x 230V » et 40 A sans que l'utilisateur les ait choisis (décision 8) ;
désormais inconnus, avec une option « Inconnu (à relever sur place) ». Test et mutant ajoutés.

Point non retenu : la synthèse imprimée affiche « aucun constat » quand il n'y en a pas ; le texte dit justement que
ce n'est pas une attestation de conformité. Points ouverts : une copie d'un élément confirmé reste confirmée
(décision de l'ADR, à réexaminer) ; un tableau de corrections proposées très long n'est pas découpé en pages.

### Revue du 29/11 (ChatGPT), points 4, 1 et 2 — branche `regulatory-reliability`

Détail, preuves et points restants : `docs/audit/VERIFICATION-FINALE-2026.md`. En résumé :
- point 4 : les propriétés réglementaires sont déduites des dépendances déclarées de chaque règle
  (`src/regulations/be/dependencies.ts`), contrôlées en CI par lecture du code et par un essai sur les 461 cas
  fonctionnels ;
- point 1 : un constat n'est reclassé « anomalie potentielle » que si la valeur incertaine porte sur sa conclusion
  (élément, amont, aval, même circuit, tout l'arbre pour un constat du projet) ;
- point 2 : une correction proposée n'est appliquée que si la situation est celle de la proposition ; sinon elle est
  « à revoir » avec la raison. Cela remplace la ligne « Historique des travaux » du tableau ci-dessus : une valeur
  modifiée à la main depuis la proposition n'est plus écrasée à la confirmation.

### Revue du 29/11, points 3, 5, 6, 7, 9 et 10 — choix de l'utilisateur du 29/11

Modifications du modèle validées par l'utilisateur avant d'être faites :
- point 6 : `meta.earthing` et `meta.installationKind` deviennent facultatifs ; absents = inconnus (plus de « TT » ni
  de « neuve » par défaut à la lecture ni à l'import). Constats R-EARTHING-UNKNOWN et R-KIND-UNKNOWN ; nature inconnue
  contrôlée comme une installation neuve. `minReaderVersion` n'est pas relevé (point 8, décision gardée) : une version
  précédente lit encore un régime absent comme « TT ».
- point 3 : après « Travaux réalisés », le matériel ajouté n'a de confirmé que son existence et les valeurs exigées par
  la correction ; les autres valeurs ont l'origine `proposed`, non confirmée.
- point 7 : copie d'un élément relevé : valeurs « déduites (copie) » (ADR-0010 révisé).
- point 5 : nature du courant non saisie sous un onduleur, un panneau ou une batterie : constat
  R-CABLE-CURRENT-UNKNOWN au lieu d'une déduction silencieuse.
- point 9 : nouvelle propriété `rcdSelective` (caractéristique « S » du différentiel), séparée de `rcdType`.
