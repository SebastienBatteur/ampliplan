# Audit réglementaire des fiches d’alerte — 9 décembre 2026

Cet audit vérifie les 60 fiches publiques des alertes (`learn/fr/alertes/*.json`, publiées sous
`https://ampliplan.org/apprendre/alerte-<slug>.html`). Elles ont été comparées à deux références :

- le texte officiel du RGIE, Livre 1, version 07 du 15/09/2026, en vigueur le 1/11/2026 ;
- le moteur de contrôle (`src/rules/be/rgie.ts`, `src/regulations/be/`).

Chaque fiche a été relue sur sept points :
- les seuils et les unités ;
- les obligations et les bonnes pratiques ;
- les exceptions et les dérogations (6.5.8.1, 8.2.1, 8.2.2) ;
- les dates d’application ;
- les conditions de déclenchement de l’alerte ;
- les formulations trop strictes ou trop vagues ;
- les écarts entre le moteur et le RGIE.

Chaque constat retenu a été vérifié dans le texte officiel avant toute correction. Les pages citées sont les pages imprimées
du Livre 1. Cet audit reste une relecture : il ne remplace pas la validation par un spécialiste du RGIE.

## 1. Résultat par fiche

Les statuts sont ceux **avant** correction ; la colonne « Corrigé » dit si le texte a été repris.

- CONFORME : la fiche est confirmée par le RGIE.
- PARTIEL : la fiche est correcte, mais incomplète.
- INCORRECT : la fiche contredit le texte.
- NON NORMATIF : la fiche donne une exigence de l’outil, ou une bonne pratique présentée comme telle.
- NON VÉRIFIABLE : le texte de 2026 ne permet pas de vérifier la fiche.

| Règle | Fiche | Statut | Corrigé |
|---|---|---|---|
| R-EARTH-MISSING | prise-de-terre-absente | CONFORME | — |
| R-EARTH-VALUE | resistance-de-terre-trop-elevee | CONFORME | — |
| R-EARTH-30 | terre-au-dela-de-30-ohms | PARTIEL | oui |
| R-EARTH-COMMON | prise-de-terre-commune | CONFORME | — |
| R-INSULATION | isolement-insuffisant | PARTIEL | oui |
| R-BONDING | liaisons-equipotentielles-non-conformes | PARTIEL | oui |
| R-BONDING-SUPP | liaison-equipotentielle-salle-de-bain | PARTIEL | oui |
| R-RCD-TEST | essai-du-differentiel-non-conforme | PARTIEL | oui |
| R-RCD-TRIP | differentiel-trop-lent | NON VÉRIFIABLE (300/500 ms hors RGIE, dit dans la fiche) | oui (calibre de tête) |
| R-MEAS-MISSING | mesures-non-encodees | CONFORME | — |
| R-BATH-SOCKET | prise-dans-une-salle-de-bain | PARTIEL | oui |
| R-BATH-IP | materiel-non-etanche-salle-de-bain | PARTIEL (écart important) | oui |
| R-WETROOM-NAME | salle-de-bain-sans-30-ma | CONFORME | — |
| R-RCD-MAIN | differentiel-300-ma-absent | PARTIEL | oui |
| R-RCD30 | differentiel-30-ma-exige | PARTIEL | oui |
| R-RCD30-MAX | plus-de-8-circuits-sous-un-30-ma | PARTIEL | oui |
| R-RCD30-DATE | date-du-tableau-inconnue | INCORRECT | oui |
| R-RCD-TYPE-A | differentiel-de-type-ac | PARTIEL | oui |
| R-RCD-HEAD-RATING | differentiel-de-tete-sous-40-a | CONFORME | — |
| R-RCD-SELECTIVITY | differentiels-non-selectifs | PARTIEL | oui |
| R-RCD-SENS-MISSING | sensibilite-du-differentiel-non-renseignee | PARTIEL | oui |
| R-PROT-RATING-MISSING | calibre-non-renseigne | CONFORME | — |
| R-PROT-KA-MISSING | pouvoir-de-coupure-non-renseigne | CONFORME | — |
| R-POLES-NO-NEUTRAL | disjoncteur-sur-reseau-sans-neutre | PARTIEL | oui |
| R-CABLE-NO-OVERCURRENT | circuit-sans-disjoncteur | PARTIEL | oui |
| R-ICC-LMAX | circuit-trop-long-pour-le-court-circuit | PARTIEL | oui |
| R-CABLE-MIN | section-de-cable-trop-faible | PARTIEL | oui |
| R-CABLE-PROT | protection-trop-forte-pour-le-cable | CONFORME | — |
| R-CABLE-IZ | courant-admissible-a-verifier | PARTIEL | oui |
| R-CABLE-SECTION-MISSING | section-non-renseignee | CONFORME | — |
| R-CABLE-DATA-MISSING | cable-sans-caracteristiques | PARTIEL | oui |
| R-CABLE-CURRENT-UNKNOWN | courant-alternatif-ou-continu-inconnu | NON NORMATIF (présenté comme tel) | — |
| R-SOCKET-EARTH | prise-sans-terre | PARTIEL | oui |
| R-SOCKET-CHILD | prise-sans-securite-enfant | NON VÉRIFIABLE (dit dans la fiche) | — |
| R-SOCKET-IPXXD | prise-sans-obturateurs-ipxx-d | PARTIEL | oui |
| R-SOCKET-MAX | plus-de-8-points-sur-un-circuit | PARTIEL | oui |
| R-SOCKET-SECTION | circuit-de-prises-sous-2-5-mm2 | PARTIEL | oui |
| R-DEDICATED-CIRCUIT | appareil-sans-circuit-dedie | PARTIEL (écarts importants) | oui |
| R-SOCKET-APPLIANCES | plus-d-appareils-que-de-socles | INCORRECT (une phrase) | oui |
| R-VDROP | chute-de-tension-trop-forte | PARTIEL | oui |
| R-VDROP-RATING | chute-de-tension-au-calibre | NON NORMATIF (présenté comme tel) | — |
| R-CIRCUIT-NAME | circuit-sans-nom | CONFORME | — |
| R-RULESET-UNKNOWN | referentiel-inconnu | NON NORMATIF (étape fausse) | oui |
| R-OLD-RGIE | projet-ancien-rgie | PARTIEL | oui |
| R-INSTALL-DATE | installation-neuve-avant-2020 | PARTIEL | oui |
| R-EARTHING-UNKNOWN | schema-de-liaison-a-la-terre-inconnu | CONFORME | — |
| R-KIND-UNKNOWN | installation-neuve-ou-existante | NON NORMATIF (une inexactitude) | oui |
| R-DOC-INSTALLER | nom-du-responsable-manquant | PARTIEL | oui |
| R-DOC-ADDRESS | adresse-manquante | PARTIEL | oui |
| R-DOC-SUPPLY | tension-d-alimentation-manquante | PARTIEL | oui |
| R-DOC-NUMBER | numero-du-dossier-manquant | PARTIEL | oui |
| R-DOC-QUALITY | qualite-du-responsable-manquante | PARTIEL | oui |
| R-DOC-LOOSE | element-non-raccorde | CONFORME | — |
| R-DOC-NOT-DRAWN | element-present-non-dessine | PARTIEL | oui |
| R-EV-MANUAL | borne-de-recharge-a-verifier | PARTIEL | oui |
| R-PV-MANUAL | photovoltaique-a-verifier | PARTIEL | oui |
| R-COUNTRY-OPTION | valeur-d-un-autre-pays | NON NORMATIF (étape impossible) | oui |
| R-UNCONFIRMED | valeurs-non-confirmees | NON NORMATIF (incomplet) | oui |
| R-HISTORIC | valeurs-anciennes-a-confirmer | CONFORME | — |
| R-CONTRADICTION | informations-contradictoires | NON NORMATIF (une inexactitude) | oui |

Bilan : 14 fiches conformes et 43 corrigées. Les 3 autres sont laissées telles quelles, car elles disent déjà leur réserve
(R-SOCKET-CHILD) ou qu’elles ne sont pas une règle du RGIE (R-CABLE-CURRENT-UNKNOWN, R-VDROP-RATING).

## 2. Points de la relecture externe

| Point | Verdict | Texte |
|---|---|---|
| A01 Date du tableau et règles 30 mA | **Confirmé** | La date qui compte est celle du début de l’exécution sur place (6.5.8.1 point 1, p. 207). La dérogation suit les modifications **non importantes** seulement. Ajouter un circuit ou remplacer le tableau par un modèle différent sont des exemples officiels de modification importante (définitions, p. 47). Le transitoire (projet entamé avant le 1/6/2023, contrôle après, organisme informé) est au dernier alinéa de 4.2.4.3 b. |
| A02 Appareil sans circuit dédié | **Confirmé** | Les dérogations 8.2.1 point 5 et 8.2.2 point 5 n’étaient pas expliquées. Le chauffage fixe peut avoir « un ou plusieurs circuits dédiés » (5.2.1.2). La borne relève de 7.22.3, à partir du 1/11/2022. « Ils surchargent » était trop absolu. |
| A03 Terre au-delà de 30 Ω | **Confirmé** | « Supérieure à 30 ohms » (4.2.4.3 b) : 30 Ω pile ne déclenche rien. « Un appareil fixe ou un ensemble d’appareils fixes commandé par un appareil de manœuvre commun est assimilable à un socle. » |
| A04 Isolement 0,5 MΩ | **Confirmé en partie** | Le tableau 6.1 donne 250 kΩ sous 250 V pour la TBTS alimentée par un transformateur de sécurité, et la mesure y est facultative. Le RGIE ne dit **rien** des équipements électroniques sensibles. Il exige seulement les appareils d’utilisation déconnectés. |

## 3. Corrections apportées, par thème

**Dates et installations existantes** (la cause la plus fréquente des écarts) :
- R-RCD30-DATE, R-RCD30, R-RCD30-MAX, R-RCD-SENS-MISSING : le critère est le début des travaux, et non la date du tableau. Un circuit ajouté depuis le 1/6/2023 suit les nouvelles règles.
- R-EARTH-30 : la variante d’avant le 1/6/2023 est ajoutée (6.5.8.1 point 1, 3e alinéa ; 8.2.1 point 16 ; 8.2.2 point 10).
- R-BONDING : la liaison principale peut manquer dans une partie d’avant 1981 (8.2.1 point 13).
- R-BONDING-SUPP : liaison incomplète admise si les travaux ont commencé avant le 1/3/2025 (6.5.8.1). Elle peut manquer avant 1981 si le volume 2 est porté à 1 m (8.2.1 point 15).
- R-BATH-SOCKET : les anciens volumes sont admis pour les travaux commencés avant le 1/3/2025 (7.1.1.2, 6.5.8.1 point 3.2).
- R-SOCKET-EARTH : prise sans contact de terre admise avant 1981, sans conducteur de protection et sous 30 mA (8.2.1 point 6 b).
- R-SOCKET-MAX : plus de 8 prises admises dans l’ancien RGIE, sous condition de puissance (8.2.1 point 6 b, 8.2.2 point 6).
- R-CABLE-MIN : dérogation de 1981 à 1986 pour l’EMCB et l’EMCVB de 1 mm², le CTLB et le VTLB de 0,75 mm² (8.2.2 point 5).
- R-DEDICATED-CIRCUIT : circuits non dédiés existants (8.2.1 point 5, 8.2.2 point 5).
- R-SOCKET-IPXXD : les prises posées avant le 1/3/2025 peuvent rester (6.5.8.1 point 2).

**Valeurs et conditions** :
- R-INSULATION : cas de la TBTS ; « appareils déconnectés » sans « si possible ».
- R-BONDING : 6 mm² minimum, la moitié du plus gros conducteur de protection, 25 mm² suffisent (5.4.4.1 a).
- R-BONDING-SUPP : 2,5 mm² si protégé mécaniquement, 4 mm² sinon. Exceptions : TBTS, classe II, tuyaux non conducteurs (7.1.4.4).
- R-CABLE-IZ : In **inférieur** à Iz (et non « inférieur ou égal »), et If ≤ 1,45 Iz (4.4.3.2).
- R-SOCKET-SECTION : les calibres viennent du tableau 4.11 et non de 5.2.1.2. Le socle simple intégré au tableau demande une protection adaptée.
- R-CABLE-MIN : liste complète des exceptions du tableau 5.1.
- R-PV-MANUAL : section au moins égale à celle du conducteur de protection de l’alimentation AC, avec les minima de 2,5 et 4 mm². Domaine limité à 10 kVA. Panneaux « ou équivalents, aux endroits judicieux ». Documents de 9.1.2.
- R-EV-MANUAL :
  - date tirée de 7.22.1 ;
  - séparation de sécurité admise ;
  - TN-C interdit ;
  - « type B » présenté comme un exemple ;
  - protection individuelle contre les surintensités (7.22.4.2).
- R-RCD-TEST, R-RCD-TRIP : un remplacement « au même calibre » peut être non conforme pour un différentiel de tête de moins de 40 A (5.3.5.3 a). L’essai au contrôle est décrit (6.5.7.2).

**Formulations** :
- R-BATH-IP : en volume 1, l’étanchéité ne suffit pas. Un interrupteur doit y être en TBTS (7.1.5.2 c). Hors volumes, IPX1 (tableau 7.3).
- R-BATH-SOCKET : TBTS admise en volume 2 ; « transformateur de séparation **individuel** ».
- R-RCD-MAIN : à l’origine de l’installation, ou en tête du tableau principal si son câble d’alimentation est de classe II.
- R-RCD-TYPE-A : le type A ne suffit pas pour une borne de recharge.
- R-RCD-SELECTIVITY : la sélectivité est aussi exigée pour les circuits critiques.
- R-POLES-NO-NEUTRAL : exception du disjoncteur différentiel (4.4.4.2). L’alerte vise aussi 1P et les pôles non indiqués.
- R-CABLE-NO-OVERCURRENT : références corrigées. Les calibres sont des maxima. Condition du premier câble après le coffret (5.3.5.5 j).
- R-ICC-LMAX : le RGIE ne demande pas une coupure instantanée. Le seuil magnétique est un choix prudent d’Ampliplan.
- R-SOCKET-APPLIANCES : une prise multiple compte pour un seul point dans la limite de 8.
- R-VDROP : 3 % pour un circuit d’éclairage seul seulement. Cas de la longueur inconnue. Référence 5.2.5.
- R-DOC-* :
  - tension sur l’unifilaire seulement ;
  - numéro, version et date tirés de 3.1.2 ;
  - « le dossier peut être refusé » retiré (non trouvé), remplacé par « peut être relevée comme infraction ».
- R-DOC-NOT-DRAWN : la prise de terre n’est pas dans la liste de 3.1.2.2 a. La fiche ne cite plus que ce que le texte exige.
- R-OLD-RGIE, R-INSTALL-DATE, R-KIND-UNKNOWN : le contrôle à la vente ne vise que les installations d’avant 1981. Une installation commencée avant 2020 et jamais contrôlée n’est pas « existante » (8.1.1).
- R-RULESET-UNKNOWN, R-COUNTRY-OPTION, R-UNCONFIRMED, R-CONTRADICTION : libellés et comportement alignés sur l’application.

## 4. Écarts du moteur

Ces écarts touchent le code. Ils sont classés par ordre d’importance, avec leur suite.

1. **Circuit ajouté après le 1/6/2023 sous un tableau « avant »** (`sinceDate`) : la réponse du tableau dispensait tous
   ses circuits sans date propre, alors qu’un circuit ajouté est une extension importante (p. 47). **Corrigé** (PR #111) :
   R-RCD30 et R-RCD30-MAX « à vérifier » (variante `board2023`).
2. **R-BATH-IP** : un matériel coché « étanche » en volume 0 ou 1 ne donnait plus d’alerte, alors qu’un interrupteur en
   basse tension est interdit en volume 1, et une boîte de dérivation en volume 0 (7.1.5.2 a et c). **Corrigé** (PR #111) :
   « à vérifier » (variante `sp01`). Hors volumes, l’exigence IPX1 n’est toujours pas contrôlée.
3. **Installation « nouvelle » datée d’avant le 1/6/2020** (`partContext`) : elle était contrôlée comme existante.
   **Corrigé** (PR #111) : elle suit les règles actuelles.
4. **R-RCD30-MAX** : les 30 mA « supplémentaires placés à l’origine » étaient comptés, alors que le 8e alinéa de
   4.2.4.3 b les exclut. **Corrigé** : un 30 mA qui n’alimente aucun circuit visé au 5e alinéa (prises non réservées,
   éclairage, salle de bain, lave-linge, sèche-linge, lave-vaisselle) n’est pas limité à 8 circuits (`alinea5Circuit`).
5. **R-BATH-SOCKET / R-BATH-IP, salle de bain d’avant le 1/3/2025** : seuls les volumes de 2025 sont calculés.
   **Corrigé** : sur une partie existante commencée avant le 1/3/2025 (ou de date inconnue), le constat « à vérifier »
   mentionne que les anciens volumes peuvent s’appliquer (7.1.1.2 ; 6.5.8.1, 3.2). Les anciens volumes ne sont pas
   calculés.
6. **R-ICC-LMAX** : la résistance était comptée à 1,25 × R20, alors que 5.3.5.5 h (p. 173) dit 1,5 × R20.
   **Corrigé** : facteur `SHORT_CIRCUIT_RESISTANCE_FACTOR` (1,5 / 1,25). Les longueurs maximales baissent d’environ
   17 % (2,5 mm², C20 : 42,6 m au lieu de 51,1 m). Reste : le seuil magnétique est plus strict que le Ia en 5 s du RGIE
   (choix prudent, inchangé).
7. **R-BONDING-SUPP** : la vérification ne partait que si `wetRoom === 'yes'`. **Corrigé** : aussi pour une baignoire
   ou une douche dessinée sur le plan, ou une pièce indiquée « salle de bain ».
8. **R-DEDICATED-CIRCUIT, borne** : le circuit dédié était exigé quelle que soit la date, et la dérogation 8.2.x point 5
   pouvait s’appliquer à une borne soumise à 7.22. **Corrigé** : à partir du 1/11/2022 (7.22.1), circuit dédié exigé
   sans dérogation ; avant, règle générale de 5.2.1.2 (2 600 W) ; date inconnue, « à vérifier ».
9. **R-SOCKET-IPXXD** : tout appareil dessiné sous une prise la rend « réservée ». Lecture large ; **question ouverte au
   registre, laissée au spécialiste**.
10. **R-EARTH-30** : **corrigé en partie** : un 30 mA réservé à des appareils fixes ne compte plus parmi les deux exigés.
    Restent à soumettre à un spécialiste :
    - les 30 mA sont comptés n’importe où, pas seulement « immédiatement en aval » ;
    - le différentiel d’origine de 100 mA au plus est accepté comme complément.
11. **R-PV-MANUAL** : le domaine des 10 kVA est testé par onduleur, pas par installation. **Gardé** : c’est un choix
    prudent déjà tranché (question 17, `test/assuranceFinale.test.ts`). Le constat n’est qu’un rappel ; le garder pour
    deux onduleurs de 6 kVA ne cache aucun problème.
12. **Interface** :
    - le champ « Pays et réglementation » affiche maintenant un référentiel inconnu (R-RULESET-UNKNOWN), qu’un choix
      dans la liste corrige ;
    - R-COUNTRY-OPTION ne peut se déclencher que si un référentiel restreint ses listes : sans objet tant qu’il n’y a
      que la Belgique, **gardé** ;
    - le libellé « Tableau fait ou refait » devient « Travaux de ce tableau commencés », et les deux fiches qui le citent
      sont mises à jour ;
    - le message `rule.R-EV-MANUAL` ne parle plus de « sectionnement » (la coupure d’urgence ne vise pas les logements,
      7.22.5.2), mais du circuit dédié par point de connexion.
13. **Pages du registre** : relues dans le texte (le numéro termine chaque page). `CIRCUITS_PER_RCD30_MAX` est bien en
    p. 101, la citation de 5.3.5.5 e en p. 171 (son titre est en p. 170), celles de 5.2.1.2 en p. 129. **Corrigé** :
    8.2.1 point 5 (p. 274) ajouté aux références de `BE-DEDICATED-CIRCUITS`.

## 5. Non trouvé dans le texte

- Une précaution propre au matériel électronique pour la mesure d’isolement.
- Des temps de déclenchement de 300 ms ou 500 ms pour les différentiels domestiques.
- Le nom d’un type de différentiel (« type B ») pour les bornes.
- Les pompiers, en 7.112.2.
- Une sanction « dossier refusé » pour une mention manquante sur les schémas.
- L’ancienne exigence « sécurité enfant » des prises d’avant le 1/3/2025.
- Si le remplacement d’un tableau fait perdre la dérogation 30 mA aux circuits existants qui y sont rebranchés.
- Si les circuits d’un 30 mA en aval comptent pour le 30 mA en amont.
