# Vérification finale 2026 — fiabilité réglementaire

Branche `regulatory-reliability`, partie de `main` 9da158c, **non fusionnée**. Elle répond à une revue de code
indépendante du 29/11/2026, faite par une IA (ChatGPT) sur 9da158c, en 12 points. Cette revue n'est pas une
validation humaine. Ce rapport-ci non plus : VoltaPlan n'est pas certifié conforme au RGIE.

Méthode, pour chaque anomalie : vérifier dans le code ; écrire d'abord un test qui reproduit le problème ; vérifier
qu'il échoue pour la bonne raison ; corriger ; ajouter les cas limites et des mutants ciblés.

État : points 1 à 7, 9 et 10 traités. Les points 3, 5, 6, 7 et 9 changent le modèle de données : ils ont été faits
après l'accord de l'utilisateur du 29/11, qui a choisi chaque comportement. Point 8 : décision gardée. Point 11 :
relecture faite, rapport d'écarts sans correction (choix de l'utilisateur).

## Synthèse par point

| # | Constat de la revue | Vérification | Statut |
|---|---|---|---|
| 1 | Reclassement des constats par élément, sans regarder les données dont dépend le constat | Reproduit par 6 tests en échec | **Confirmé, corrigé** (e837d20) |
| 2 | Proposition de travaux appliquée dès que l'élément existe | Reproduit (script et 10 tests en échec) | **Confirmé, corrigé** (c4089df) |
| 3 | « Travaux réalisés » confirme toutes les valeurs du matériel ajouté | Reproduit (2 tests en échec) | **Confirmé, corrigé** (35c8586) |
| 4 | `REGULATORY_PROPS` incomplète | Reproduit par 8 tests en échec | **Confirmé, corrigé** (4b5b6fb) |
| 5 | Nature AC/DC devinée d'après les ancêtres | Reproduit (test en échec) : câble de nature inconnue sous un onduleur → contrôles de section coupés sans constat | **Confirmé, corrigé** (d4fb31e) |
| 6 | TT et « installation neuve » par défaut | Reproduit (6 tests en échec) : ancien fichier, imports Draadwijs, PlanElec, Trikker | **Confirmé, corrigé** (9860edf) |
| 7 | Copie d'un élément confirmé encore confirmée | Reproduit (test en échec) | **Confirmé, corrigé** (35c8586), ADR-0010 révisé |
| 8 | `minReaderVersion` non relevé | Écart mesuré par `npm run test:compat` | **Décision gardée** (29/11) : à revoir avant une version de bureau |
| 9 | Caractéristique S et transformateurs | S cherché dans `rcdType`, qui ne peut pas le contenir : reproduit (2 cas en échec). Transformateur pris pour une preuve de TBTS : **réfuté** (`R-CABLE-NO-OVERCURRENT` « à vérifier » en aval) | **S corrigé** (9165985) ; transformateur : rien à corriger |
| 10 | Marques « ? » ailleurs, pagination des travaux, rapport relevé / projeté | Reproduit (4 tests en échec) | **Marques et pagination corrigées** (5590239) ; rapport côte à côte non demandé |
| 11 | Relecture complète du RGIE | Relecture par IA des 52 règles contre le PDF officiel | **Rapport d'écarts** (`RELECTURE-RGIE-2026.md`) : 15 écarts, 10 sûrs, 5 à confirmer, **non corrigés** |
| 12 | Méthode d'assurance qualité | Appliquée à chaque point corrigé : test d'abord, échec vérifié, correction, mutants | Fait |

## Point 4 — propriétés réglementaires

Problème reproduit : une valeur déduite (photo, document) de `current`, `inBoard`, `socketKind`, `count`,
`inverterType`, `installedOn`, `oldPart` ou `rgie2023` n'était ni signalée (R-UNCONFIRMED) ni marquée. Le moteur lit
pourtant ces huit propriétés.

Correction :
- `src/regulations/be/dependencies.ts` : pour chaque règle, la version lisible par le programme de `dataNeeded`. Les
  données y sont rangées selon leur place par rapport à l'élément du constat : l'élément lui-même, l'amont, l'aval,
  le même circuit, tout l'arbre, les métadonnées, les mesures et les indices textuels. Le contexte de la partie
  (édition, neuf ou existant) est commun à toutes les règles.
- `REGULATORY_PROPS` est déduit de ces dépendances : il n'y a plus de liste tenue à part.
- Contrôle en CI (`test/ruleDependencies.test.ts`) :
  - chaque règle du catalogue a ses dépendances ;
  - toute propriété lue par le code du moteur (règles, calcul électrique, aides de l'arbre) est déclarée, ou figure
    sur une courte liste « sans effet » qui donne la raison ;
  - sur les 461 cas fonctionnels, retirer une propriété ne change un constat que si elle est déclarée pour sa règle,
    à la bonne place. Ce contrôle a trouvé une dépendance oubliée (dates des circuits en aval pour R-RCD30-MAX). Il
    échoue bien quand on retire `earth` des dépendances de R-SOCKET-EARTH (mutant `dependance-oubliee-terre-socle`).

Limite : le contrôle retire des valeurs, il n'essaie pas toutes les valeurs possibles. Une règle qui donnerait le
même résultat sans la propriété, mais un autre avec une valeur différente, lui échapperait. La lecture du code
couvre en partie ce cas.

## Point 1 — dépendances des constats

Problèmes reproduits :
- Une prise sans terre (non-conformité bloquante) devenait « anomalie potentielle » non bloquante à cause d'une
  valeur `wetRoom` déduite sans rapport. C'est le sens dangereux, car il masque un défaut.
- Un calibre déduit sur la protection laissait R-CABLE-PROT du câble non conforme et bloquant, comme si la valeur
  était certaine (incertitude en amont ignorée).
- Une section déduite d'un câble ne touchait pas R-SOCKET-SECTION du circuit (incertitude en aval ignorée).
- R-EARTH-30, constat du projet sans élément, n'était jamais reclassé.
- Une contradiction sans rapport rendait le constat « contradictoire ».

Correction (`src/assist/unconfirmed.ts`) : un constat n'est reclassé que si une valeur incertaine fait partie de
ses dépendances, à la bonne place. La position dans l'arbre (`@parent`) et le contexte de la partie comptent pour
toutes les règles. Pour un constat du projet, tout l'arbre compte. Un référentiel sans dépendances déclarées garde
le comportement prudent d'origine.

Une règle ne se déclare pas satisfaite sur une donnée inconnue : c'est le principe « inconnu ≠ absent » de
l'ADR-0007, déjà en place. Une valeur déduite qui rend une règle muette reste signalée par R-UNCONFIRMED.

Limites restantes :
- La provenance des métadonnées et des mesures n'est pas encore suivie (point 6). Leurs dépendances sont déclarées,
  mais ne servent pas encore au reclassement.
- L'existence même d'un élément déduite d'une photo (`@node`) n'est pas comptée comme valeur non confirmée
  (`unconfirmed()` l'exclut, choix antérieur). Un différentiel ajouté d'après une photo peut donc faire taire
  R-RCD30 sans reclassement. À traiter avec le point 3.

## Point 2 — préconditions des propositions de travaux

Problèmes reproduits, avant correction :
- Un calibre de 16 A proposé pour un câble de 1,5 mm² était appliqué alors que la section était passée entre-temps
  à 1 mm² (il fallait 10 A) ou à 2,5 mm² (correction devenue inutile).
- Un calibre changé à la main en 25 A était écrasé par les 16 A proposés.
- L'état projeté appliquait une proposition devenue inutile.

Correction (`src/assist/corrections.ts`, `correctionState`). Une proposition ne s'applique que si :
- les éléments visés existent encore ;
- les valeurs visées n'ont pas changé depuis la proposition ;
- le constat est toujours là ;
- l'appliquer ne crée aucun nouveau constat bloquant sur les éléments touchés et leur aval ;
- le moteur proposerait aujourd'hui la même correction.

Sinon, la proposition est « à revoir » avec sa raison (`missing`, `edited`, `resolved`, `unsafe`, `changed`). La
liste des travaux et le dossier imprimé l'affichent ainsi, sans bouton « Travaux réalisés ». La confirmation la
remplace sans rien appliquer et note la raison dans l'historique. `projection` applique les propositions valables
dans l'ordre et liste les autres.

Cas testés : section modifiée, réseau modifié (3 × 230 V → 3N × 400 V), protection amont modifiée (fusible),
propositions contradictoires, valeur modifiée à la main, proposition dangereuse, élément disparu.

Défaut trouvé en passant et corrigé : la correction en un clic « 1,5 mm² » (R-CABLE-MIN) était proposée sous un
disjoncteur de 20 A, et l'appliquer créait R-CABLE-PROT.

Changement de comportement voulu : le relevé du 29/11 notait la valeur « avant » au moment de la confirmation. Une
valeur modifiée depuis la proposition n'est désormais plus écrasée : la proposition passe « à revoir ».

## Point 6 — régime de terre et nature des travaux inconnus

Problème reproduit : un fichier sans régime ni nature recevait « TT » et « neuve » (`migrate.ts`) ; les imports
Draadwijs et PlanElec mettaient « TT » pour tout régime non reconnu, les autres gardaient le « TT » du modèle vide.

Correction : les deux champs sont facultatifs, absent = inconnu. Constats R-EARTHING-UNKNOWN et R-KIND-UNKNOWN
(exigence de l'outil, fiche BE-TOOL-CONTEXT, pas une exigence du RGIE : 3.1.2.1 ne demande pas le régime sur le
schéma). Nature inconnue : contrôle le plus strict (neuve), donc les données manquantes sont bloquantes. Onglet
Projet : choix « à préciser » ; dossier imprimé : « à préciser ». Le régime n'est utilisé par aucune règle à ce jour ;
il était imprimé dans le cartouche, c'est là que la valeur supposée faisait du tort.

## Point 3 — matériel posé par les travaux

Correction : pour le nouveau différentiel ajouté par une correction, seules son existence et les valeurs exigées
(différentiel de 30 mA) sont confirmées. Calibre, type et pôles, choisis par l'outil, gardent l'origine « proposée »
(non confirmée) : R-UNCONFIRMED et les marques les signalent jusqu'à vérification sur le matériel posé.

## Point 7 — copies

Correction : dans une partie relevée, une valeur confirmée, saisie ou mesurée sur l'original devient « déduite » sur
la copie (observation `copy:<id>`) ; l'existence de la copie est une saisie de l'utilisateur. Projet de conception :
inchangé.

## Point 5 — nature du courant

Correction : nature non saisie en aval d'un onduleur, d'un panneau ou d'une batterie → constat
R-CABLE-CURRENT-UNKNOWN (informations insuffisantes, bloquant en conception), rattaché à BE-SECTION-RATING, qui ne
peut donc plus être « satisfaite » en silence. Saisie « AC » : la section et la protection sont contrôlées.

## Point 9 — différentiel sélectif

Correction : propriété `rcdSelective` (« Sélectif (S) »). Les imports Draadwijs, Volter, PlanElec et Condui séparent
« A S », « A-S », « AS ». Une valeur ancienne qui portait S dans le type reste reconnue. Les seuils de 300 et 500 ms
restent ceux des normes de produit (non consultées), en avertissement non bloquant, comme avant.

## Point 10 — marques et pagination

Correction : marque « ? » dans le panneau de propriétés (champ et légende au survol), sur le dessin du tableau (calibre,
sensibilité) et dans la liste du matériel et son CSV (ligne à part, légende). Le dossier imprimé coupe la liste des
corrections proposées : 8 lignes sous la synthèse en A4 (14 en A3), puis des pages de 22 (34).

## Point 11 — relecture des règles contre le RGIE

`docs/audit/RELECTURE-RGIE-2026.md` : relecture par IA, pas une validation. 52 règles relues, 15 écarts (10 sûrs, 5 à
confirmer), plus 7 points déjà relevés par les audits et toujours présents. Les plus graves masquent un danger, avec
une exigence donnée « satisfaite » à tort : charge sans aucune protection (E1), prise sans obturateurs de date
inconnue (E2), liaison supplémentaire non renseignée (E3), plus de 8 circuits sous un 30 mA de date inconnue (E4),
isolement mesuré sur une partie des circuits (E5). Chaque écart cite le passage du RGIE et le code. Aucun n'est
corrigé : chacun doit d'abord être reproduit par un test, et l'utilisateur décide de l'ordre.

## Résultats des vérifications

Résultats observés après les points 4, 1 et 2 (commit 6598800) ; CI et CI multi-OS réussies sur c4895f8 :

- typage et lint : sans erreur ;
- tests : 119 fichiers, 1 853 réussis et 19 sautés (fichiers réels absents du dépôt, cas non modélisés) ;
- build de production : réussi ;
- `npm audit --omit=dev` (niveau élevé) : 0 vulnérabilité ;
- mutation : 101 mutants sur 101 tués, dont 9 nouveaux ;
- compatibilité réelle avec `main` 9da158c, exécutée dans un arbre temporaire : 11 vérifications réussies, sans
  écart sémantique ;

Pas d'essai manuel dans l'application à cette étape. L'affichage « À revoir » est vérifié par un test de
composant (`test/checkCorrections.test.tsx`).

Résultats observés après les points 6, 3, 7, 5, 9 et 10 (commit 5590239 et suivants) :

- typage et lint : sans erreur ;
- tests : 123 fichiers, 1 883 réussis et 19 sautés ;
- build de production : réussi ;
- `npm audit --omit=dev` (niveau élevé) : 0 vulnérabilité ;
- mutation : 114 mutants sur 114 tués, dont 13 nouveaux pour ces points ;
- compatibilité réelle avec `main` 9da158c : 11 vérifications réussies ; les compteurs sémantiques sont identiques
  pour le projet d'essai. Limite connue (point 8) : une version précédente lit un régime de terre absent comme « TT » ;
- CI et CI multi-OS : lancées sur le commit de ce rapport (résultat dans GitHub Actions).

Essai dans l'application (serveur de développement, navigateur intégré, projet d'essai chargé par script : ancien
fichier sans régime ni nature, calibre lu sur une photo) : régime « à préciser » dans l'onglet Projet, aucune nature
cochée ; contrôle « à préciser (contrôlée comme une nouvelle installation) » avec R-EARTHING-UNKNOWN et R-KIND-UNKNOWN
bloquants ; « C16 A ? » dans l'unifilaire, « C16A ? » sur le tableau, champ « Calibre (A) ? » dans les propriétés,
ligne marquée et légende dans la liste du matériel. Le dossier imprimé n'a pas été ouvert dans l'application (vérifié
par les tests de rendu).

## Ce qui n'est pas une validation

- La revue de départ et ce travail ont été faits par des IA. Aucun électricien et aucun organisme agréé n'a validé
  les règles ni leurs dépendances.
- Les dépendances déclarées décrivent ce que lit le moteur. Elles ne disent pas que l'interprétation du RGIE est
  juste.
- Aucun fichier client n'a été utilisé : les essais portent sur des projets de test.
