# Vérification finale 2026 — fiabilité réglementaire (en cours)

Branche `regulatory-reliability`, partie de `main` 9da158c, **non fusionnée**. Elle répond à une revue de code
indépendante du 29/11/2026, faite par une IA (ChatGPT) sur 9da158c, en 12 points. Cette revue n'est pas une
validation humaine. Ce rapport-ci non plus : VoltaPlan n'est pas certifié conforme au RGIE.

Méthode, pour chaque anomalie : vérifier dans le code ; écrire d'abord un test qui reproduit le problème ; vérifier
qu'il échoue pour la bonne raison ; corriger ; ajouter les cas limites et des mutants ciblés.

État : points 4, 1 et 2 traités. Les autres sont vérifiés dans le code, mais pas encore corrigés. Plusieurs touchent
au modèle de données et attendent un accord avant d'être modifiés.

## Synthèse par point

| # | Constat de la revue | Vérification | Statut |
|---|---|---|---|
| 1 | Reclassement des constats par élément, sans regarder les données dont dépend le constat | Reproduit par 6 tests en échec | **Confirmé, corrigé** (e837d20) |
| 2 | Proposition de travaux appliquée dès que l'élément existe | Reproduit (script et 10 tests en échec) | **Confirmé, corrigé** (c4089df) |
| 3 | « Travaux réalisés » confirme toutes les valeurs du matériel ajouté | Lu dans `completeCorrection` (valeurs du nouveau 30 mA confirmées) | Confirmé, **non corrigé** (modèle de données) |
| 4 | `REGULATORY_PROPS` incomplète | Reproduit par 8 tests en échec | **Confirmé, corrigé** (4b5b6fb) |
| 5 | Nature AC/DC devinée d'après les ancêtres | Lu dans `rgie.ts` : câble de nature inconnue sous un onduleur, un panneau ou une batterie → contrôles de section désactivés | Confirmé, **non corrigé** (modèle de données) |
| 6 | TT et « installation neuve » par défaut | Lu dans `migrate.ts` (fichier sans régime ni nature) et l'import Draadwijs (régime non reconnu → TT) | Confirmé, **non corrigé** (modèle de données) |
| 7 | Copie d'un élément confirmé encore confirmée | Choix de l'ADR-0010, déjà noté comme ouvert | Décision à prendre |
| 8 | `minReaderVersion` non relevé | Décision du 28/11, à revoir avant une version de bureau | Analyse et décision à proposer |
| 9 | Caractéristique S et transformateurs | S lu dans `rcdType` : confirmé. Transformateur pris pour une preuve de TBTS : **réfuté**, en aval d'un transformateur la protection est déjà « à vérifier » (`R-CABLE-NO-OVERCURRENT`) | Partiellement confirmé, non corrigé |
| 10 | Marques « ? » ailleurs (matériel, tableau, propriétés), pagination des travaux, rapport relevé / projeté | Absents | Confirmé, non corrigé |
| 11 | Relecture complète du RGIE | — | Non commencé |
| 12 | Méthode d'assurance qualité | Appliquée aux points 1, 2 et 4 | En cours |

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

## Résultats des vérifications

Résultats observés après les points 4, 1 et 2 (commit 6598800) :

- typage et lint : sans erreur ;
- tests : 119 fichiers, 1 853 réussis et 19 sautés (fichiers réels absents du dépôt, cas non modélisés) ;
- build de production : réussi ;
- `npm audit --omit=dev` (niveau élevé) : 0 vulnérabilité ;
- mutation : 101 mutants sur 101 tués, dont 9 nouveaux ;
- compatibilité réelle avec `main` 9da158c, exécutée dans un arbre temporaire : 11 vérifications réussies, sans
  écart sémantique ;
- CI et CI multi-OS : voir le commit de ce rapport sur la branche.

Pas d'essai manuel dans l'application à cette étape. L'affichage « À revoir » est vérifié par un test de
composant (`test/checkCorrections.test.tsx`).

## Ce qui n'est pas une validation

- La revue de départ et ce travail ont été faits par des IA. Aucun électricien et aucun organisme agréé n'a validé
  les règles ni leurs dépendances.
- Les dépendances déclarées décrivent ce que lit le moteur. Elles ne disent pas que l'interprétation du RGIE est
  juste.
- Aucun fichier client n'a été utilisé : les essais portent sur des projets de test.
