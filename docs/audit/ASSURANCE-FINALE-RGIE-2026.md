# Audit de clôture RGIE : faux résultats de conformité, cas limites, couverture

- Date : 02/12/2026. Branche `rgie-final-assurance`, créée depuis `main` (8e8c835).
- Référence : RGIE, Livre 1 (installations à basse et très basse tension), texte officiel en français, extrait du
  PDF de 2026. Les pages citées sont des **pages PDF** (page imprimée + 12).
- **Avertissement.** Cet audit, les corrections et les analyses ont été faits par une IA (Claude), avec deux
  sous-agents en lecture seule pour la couverture réglementaire et les articles. Ce n'est ni une certification ni
  une validation humaine du RGIE. Voltaplan reste une aide à la vérification ; seul un organisme agréé conclut.

## 1. Synthèse

| Catégorie | Nombre |
|---|---|
| Observations reproduites (anomalies) | 8 : A, B, D, E, F (4 des 6 cas), G (2 cas), H (trouvée par les scénarios) |
| Observations réfutées (comportement déjà correct) | C (isolement), F (2 cas), et plusieurs sous-cas de A, B, G |
| Anomalies de **sécurité** corrigées : faux « satisfait » ou constat bloquant manquant | A, B, D, E, G (différentiel inconnu), H |
| Anomalies de **sûreté des corrections proposées** corrigées | F |
| Textes et articles corrigés | 16 écarts dans 10 articles ; 5 textes de l'application ; 329 textes néerlandais et allemands alignés sur la terminologie officielle |
| Mutants ajoutés | 22 (tous tués) ; 6 anciens mutants recalés sur le code modifié |

## 2. Anomalies reproduites et corrigées

Chaque anomalie est d'abord reproduite par un test qui échouait (`test/assuranceFinale.test.ts`,
`test/projectFieldProvenance.test.ts`), puis corrigée.

### A — Photovoltaïque : seuil de 10 kVA (7.112.1, PDF 282)

Texte : « s'appliquent aux installations photovoltaïques domestiques à basse tension (≤ 10 kVA) ». Le texte ne dit pas
si le seuil vaut pour la somme ou pour chaque onduleur (question 17 du dossier de validation externe). Le rapport du
contrôle demande « la puissance a.c. maximale du (des) onduleur(s) » (7.112.4) : c'est la puissance **AC des
convertisseurs** qui compte, pas la puissance crête DC des panneaux.

| Cas | Avant | Après |
|---|---|---|
| Un onduleur de 12 kVA | BE-PV **« satisfaite »** (aucun constat, exigence présumée applicable) | « non applicable » (hors du chapitre 7.112 dans les deux lectures) |
| Chargeur AC → DC d'une batterie de 12 kVA + onduleur PV de 5 kVA | rappel R-PV-MANUAL **supprimé** (Math.max sur tous les onduleurs) | rappel gardé : seuls les onduleurs DC → AC comptent |
| 12 kVA connu + un onduleur de puissance inconnue | rappel supprimé | rappel gardé (l'inconnu peut être ≤ 10 kVA) |
| Deux onduleurs de 6 kVA (12 kVA au total) | rappel | rappel (inchangé : lecture prudente, question 17) |
| Puissance inconnue ; 10 000 W ; 10 001 W | rappel ; rappel ; aucun | inchangé |
| Panneaux seuls (15 kWc) | rappel | inchangé : la puissance DC n'est jamais comparée au seuil |

Limite documentée : le modèle saisit la puissance des onduleurs en W ; elle est comparée aux 10 kVA comme si W = VA
(cos φ = 1). Un onduleur de 10 000 W capable de fournir du réactif peut dépasser 10 kVA apparents. L'onduleur
hybride est modélisé comme un onduleur DC → AC avec batterie en aval : il compte.

### B — Socle simple intégré au tableau (tableau 5.1, PDF 141)

Texte : « circuits intégrés dans des tableaux de répartition et de manoeuvre et alimentant un socle de prise de
courant simple ». L'ancienne condition `count !== 2` accordait l'exception à 3 ou 4 socles, à un nombre absent ou
invalide, et à une canalisation qui alimente aussi d'autres charges.

| Nombre de socles | Avant | Après |
|---|---|---|
| 1 | exception | exception |
| 2 | pas d'exception | pas d'exception |
| 3, 4 | **exception** | pas d'exception (non conforme) |
| absent, invalide (« x », 0) | **exception** | exception non établie → « à vérifier » (texte propre, 4 langues) |
| 1 socle + une autre charge (luminaire) | **exception** | pas d'exception |

Même logique pour R-CABLE-MIN (câble) et R-SOCKET-SECTION (circuit), désormais une seule fonction
(`boardSocketException`).

### D — Provenance des mesures et de la date

Le mécanisme de provenance existant (ADR-0010) ne suivait que les propriétés des éléments. Une terre ou un isolement
lus dans le **texte d'un dossier PDF**, ou l'année Condui convertie en date d'installation, devenaient des valeurs
ordinaires : BE-EARTH-RESISTANCE était « satisfaite » sur une valeur jamais confirmée.

Extension minimale, sans changement de format : les entrées de provenance existantes (`evidence.provenance`) portent
aussi sur l'élément réservé `@project`, propriété « measurements.<champ> » ou « meta.<champ> », origine `imported`.
- Écrites par l'import PDF (terre, isolement, date) et l'import Condui (année convertie en date).
- Effacées dès que l'utilisateur saisit le champ (panneau Projet : `setMeasurements`, `setMeta`).
- Effets : signalement global R-UNCONFIRMED listant les valeurs à confirmer ; non-conformité fondée sur ces valeurs →
  « anomalie potentielle » ; exigence qui en dépend (dépendances déclarées dans `dependencies.ts`) → « à vérifier ».
- Volontairement non marquées : valeurs reprises d'un **champ structuré** d'un autre logiciel (Draadwijs « aanvang »,
  mesures PlanElec). Elles ont été saisies par une personne dans cet outil, comme toutes les autres propriétés
  importées, qui ne sont pas non plus marquées. À revoir si l'on décide de marquer toutes les importations.

### E — Existence et raccordement déduits d'une photo

`withUnconfirmed` reclassait les **constats** fondés sur une valeur non confirmée, mais une exigence **sans constat**
restait « satisfaite ». Un différentiel 30 mA dont l'existence (`@node`), le raccordement (`@parent`) ou la
sensibilité venaient d'une photo rendait BE-RCD-HIGH-SENSITIVITY « satisfaite » ; une prise de terre vue sur une photo
rendait BE-EARTH-ELECTRODE « satisfaite ».

Correction (`src/regulations/uncertain.ts`, appliquée par `evaluateProject`) : une exigence « satisfaite » devient
« à vérifier » (raison `unconfirmed`) si une donnée dont dépendent ses règles est non confirmée ou contradictoire :
- propriété d'un élément encore présent, parmi les dépendances déclarées ;
- existence ou raccordement d'un élément, pour toute exigence qui lit l'arbre (règles à dépendances d'éléments, et
  R-EARTH-MISSING qui lit la présence d'une prise de terre) ;
- champ du projet (D).
Une valeur confirmée rend le résultat normal. Le comportement des constats eux-mêmes ne change pas.

### F — Corrections proposées (`src/assist/corrections.ts`)

| Cas | Avant | Après |
|---|---|---|
| Nouveau constat bloquant **global** (sans élément) | non détecté (seuls les constats avec `nodeId`) | « à revoir : dangereux » |
| Nouveau constat bloquant sur **un autre circuit** | non détecté (seuls les éléments touchés et leur aval) | détecté |
| **Aggravation** : constat existant devenu bloquant | non détecté | détecté |
| **Applicabilité** : exigence qui devient « non satisfaite » | non détecté | détecté (comparaison des résultats par exigence) |
| Correction fondée sur une **valeur non confirmée** (constat « potentiel » ou contradictoire) | applicable | « à revoir : confirmez la valeur d'abord » (nouvelle raison `unconfirmed`, 4 langues) |
| Plusieurs corrections valables seules mais **incompatibles** | — | **réfuté** : l'état projeté les applique une à une et vérifie chacune sur le résultat des précédentes ; la confirmation des travaux revérifie sur l'arbre courant |

Limite : l'aggravation d'un constat qui reste au même statut (chute de tension plus forte, par exemple) n'est pas
comparée.

### G — Applicabilité avec données mixtes

- **Différentiels de sensibilités mixtes** : un 30 mA connu (≤ 8 circuits) et un différentiel de sensibilité
  inconnue protégeant 10 circuits → BE-RCD-HIGH-SENS-MAX-CIRCUITS était **« satisfaite »** (le différentiel inconnu
  n'entrait pas dans le comptage). Désormais « données insuffisantes ». Une sensibilité illisible (« abc ») est
  traitée comme inconnue.
- **Moteur de puissance inconnue** sur un circuit partagé : ignoré (`power ?? 0`). Désormais R-DEDICATED-CIRCUIT « à
  vérifier », comme un appareil de puissance inconnue.

### H — Partie neuve dans une installation ancienne (trouvée par les scénarios)

Une extension marquée « neuve » (`installationKind: 'new'`), sans date propre, dans une maison de 1995 prenait
l'édition déduite de la date du projet (ancien RGIE) : elle était traitée comme existante, et une prise sans 30 mA
y passait **sans constat**. Désormais une partie déclarée neuve sans date propre suit l'édition en vigueur et les
dates du Livre 1 (`context.ts`, `sinceDate`). Une partie datée (`installedOn`) garde sa date.

## 3. Observations réfutées

| Observation | Constat |
|---|---|
| C — une valeur générale d'isolement masque l'absence de mesures individuelles | Réfuté. Mesurés en parallèle, si l'ensemble dépasse 0,5 MΩ, chaque circuit le dépasse aussi (la résistance d'un circuit est au moins celle de l'ensemble). Valeur générale contradictoire avec un circuit à 0,2 MΩ → non satisfaite. Mesure d'un circuit supprimé : ignorée. Mesures partielles : données insuffisantes (corrigé le 30/11, E5). |
| C — TBTS | Inchangé, déjà posé : question 19 (seuil de 0,25 MΩ ou aucun). Les circuits TBTS sont aujourd'hui exigés et comparés à 0,5 MΩ : excès de prudence, pas un faux « satisfait ». |
| A — deux onduleurs de 6 kVA | Le rappel est gardé : prudent dans les deux lectures du seuil. |
| B — socle double | Déjà refusé. |
| F — corrections incompatibles | Voir F. |
| G — prise de terre inconnue dans un relevé | Déjà « inconnu » (ADR-0010). |
| G — usages de `every`, `some`, `Math.max`, `Math.min`, `??` | Audités (§ 4). |

## 4. Audit des agrégations du moteur (`every`, `some`, `Math.max/min`, valeurs de remplacement)

| Endroit | Risque | Résultat |
|---|---|---|
| `pvPower = Math.max(0, …?? 0)` | puissance inconnue = 0 ; batterie comptée | corrigé (A) |
| `n(count) !== 2` | exception sur donnée absente | corrigé (B) |
| `(power ?? 0) >= 2600` pour les moteurs | inconnu = petit moteur | corrigé (G) |
| comptage 30 mA `(residualCurrent ?? Infinity) <= 30` | inconnu = pas un 30 mA | corrigé côté applicabilité (G) |
| `Math.min(...sections ?? Infinity)` (R-SOCKET-SECTION) | section inconnue ignorée | sans effet : BE-SECTION-MIN exige toutes les sections (données insuffisantes) |
| `Math.min(...residualCurrent ?? Infinity)` (R-RCD-MAIN, R-RCD30) | sensibilité inconnue | traitée à part (`unknownSens`, constat « inconnu ») |
| `rcds.every(filled …)` sur liste vide | « vrai » sans différentiel | sans effet : sans différentiel, R-RCD-MAIN donne un constat, qui prime |
| `circuits.every(…)` (isolement) | « vrai » sans circuit | gardé par `circuits.length > 0` |
| `BE-DOC-BREAKING-CAPACITY : hasData: () => true` | « satisfaite » même à 1,5 kA | limitation : la fiche vérifie la **mention** ; le minimum de 3 kA n'est pas une règle (candidat C2, § 6) |

## 5. Scénarios d'installations belges (`test/scenariosBelges.test.ts`)

13 scénarios ; pour chacun, constats et synthèse réglementaire, plus des invariants communs : une exigence
« satisfaite » n'a aucun constat de ses règles et ne dépend d'aucune donnée non confirmée ; la synthèse compte
toutes les exigences ; aucun texte (4 langues) ne garde un paramètre non remplacé.

| Scénario | Vérifié |
|---|---|
| Maison récente | aucun bloquant ; différentiel d'origine, 30 mA, calibres, terre satisfaits |
| Maison antérieure à 1981 | 1 mm² sous 10 A : dérogation à vérifier (affichette) ; prise sans terre sous 30 mA : non bloquante |
| Installation de 1990 | recommandation de mise à niveau ; différentiel AC à vérifier |
| Rénovée en plusieurs étapes | partie neuve sans 30 mA : non conforme, bloquante ; partie relevée de 2024 : « inconnu » ; partie de 1995 : non bloquante (a révélé H) |
| Appartement avec terre commune | 45 Ω : non conforme |
| 3 × 230 V sans neutre | disjoncteur 1P+N signalé |
| 3N × 400 V | aucun signalement de pôles |
| Photovoltaïque 5 kVA | rappel 7.112.2, exigence à vérifier |
| Onduleur hybride et batterie | rappel, jamais « satisfait » |
| Borne de recharge neuve | rappel 7.22, à vérifier |
| Tableau secondaire | aucun bloquant, 30 mA satisfait |
| Relevé partiellement par IA | valeurs signalées, exigence concernée à vérifier |
| Plusieurs caractéristiques inconnues | contexte, sections, 30 mA, terre, prises : jamais « satisfaits » |

## 6. Matrice de couverture réglementaire

Établie par un sous-agent (lecture seule) sur le texte officiel ; les références citées ont été relues. Classement :
**A** automatisable, **P** partiellement, **C** contrôle physique.

| Exigence | Référence | Couverture | Classe |
|---|---|---|---|
| Deux circuits d'éclairage (habitation de plus de deux locaux) | 5.3.5.2 b, PDF 179 ; dérogation 8.2.1, 14 | aucune | P (nombre de locaux hors modèle) |
| Nombre minimal de socles ou de circuits de prises | — | le Livre 1 ne fixe qu'un maximum (8 socles), couvert | — |
| Chauffage noyé dans une paroi : différentiel ≤ 100 mA « séparément » | 4.2.4.3 b, PDF 113 ; 5.2.9.13, PDF 161-164 | aucune ; pas de type « chauffage noyé » | P (extension du modèle) |
| Interrupteur-sectionneur général ≥ 40 A (≥ 25 A en partie ancienne) | 5.3.5.1 b, PDF 178 ; 8.2.1, 4 ; 8.2.2, 4 | aucune ; exception : protection du gestionnaire si conçue pour sectionner | P |
| Pouvoir de coupure ≥ 3 kA (premiers dispositifs après les différentiels généraux) | 5.3.5.5 e, PDF 182-183 | présence seulement (R-PROT-KA-MISSING) | A (champ à confirmer) |
| Icc présumé ≤ 3 kA ; marquage classe 3 ; 22,5 kA²s | 5.3.5.5 e | aucune | C |
| Calibre maximal selon la section | 4.4.1.4, tableau 4.11, PDF 129 | couvert (R-CABLE-PROT) | A |
| Courant admissible selon le mode de pose | 4.4.1.4 ; 4.4.3.2 ; « règles de l'art » | au-delà de 35 mm² seulement ; `cable.method` non lu | P (valeurs hors RGIE) |
| In ≥ IB | 4.4.3.2, PDF 130 | aucune | P |
| TBTS : tension, source, socles sans terre, séparation | 4.2.2.2 ; 4.2.5.3 ; 4.2.5.5 | aucune règle ; R-SOCKET-EARTH ignore la TBTS | P / A (socles) |
| Séparation de sécurité : un appareil par circuit | 4.2.4.3 b | aucune | P |
| Conducteurs de protection en cuivre ; sections ; conducteur de terre | 5.4.3.1 ; 5.4.3.2 ; 5.4.2.2 | aucune | P / C |
| Tableaux classe I ou II, accessibles ; différentiels à sécurité positive ; classe 0 et 0I interdites | 5.3.5.1 ; 5.3.5.3 h ; 4.2.4.3 a | aucune | C |
| Dérogations historiques | 6.5.8.1 ; 8.2.1 ; 8.2.2 | 6 entrées de `derogations.ts` conformes au texte ; autres traitées par date | voir RELECTURE § 3.16 et question 18 |

Candidats à une règle, avec référence, champ d'application et exceptions établis (aucun créé dans cet audit ; aucune
règle bloquante sans validation) : **C1** deux circuits d'éclairage ; **C2** pouvoir de coupure ≥ 3 kA ; **C3**
sectionneur général ≥ 40 A ; **C4** socles TBTS ; **C5** chauffage noyé ≤ 100 mA (après extension du modèle). Ce
sont des **fonctionnalités futures**.

## 7. Exigences non automatisables (contrôle physique)

Écran métallique et dispositions des câbles chauffants ; dispositif de déconnexion par local de plus de 4 m² ;
Icc présumé ≤ 3 kA (dépend du réseau) ; marquages (classe 3, 22,5 kA²s) ; liaisons rigides différentiel → disjoncteurs ;
sections des conducteurs de protection et de terre ; boucle à fond de fouille ; classe des tableaux, accessibilité ;
différentiels à sécurité positive ; matériel de classe 0 / 0I ; séparation des circuits TBTS ; écartement des
panneaux de tarifs différents.

## 8. Questions nécessitant un organisme agréé

Les 20 questions de `VALIDATION-EXTERNE-RGIE.md` restent ouvertes (en lien ici : 13, 15, 17, 18, 19). Nouvelles :
1. Le différentiel de tête de 40 A peut-il tenir lieu d'interrupteur-sectionneur général (5.3.5.1 b) ? Comment
   établir que la protection du gestionnaire « est conçue pour assurer le sectionnement » ?
2. La dérogation de 25 A (8.2.1, 4 ; 8.2.2, 4) vaut-elle encore après remplacement du sectionneur ?
3. Les 3000 A de 5.3.5.5 e : premiers dispositifs après les différentiels généraux seulement, ou tous les
   disjoncteurs d'une habitation (sous-tableaux compris) ?
4. Chauffage noyé « protégé séparément » : différentiel ≤ 100 mA réservé, ou 30 mA partagé admis ? Les câbles
   chauffants sont-ils visés ?
5. Circuits d'éclairage : quels lieux sont des « locaux et/ou emplacements » ? Un circuit mixte compte-t-il ? Une
   partie de 1981-2020 à un seul circuit d'éclairage est-elle non conforme (pas de dérogation en 8.2.2) ?
6. Le tableau 4.11 suffit-il en domestique, ou IZ selon le mode de pose est-il vérifié ? Vaut-il pour l'aluminium ?
7. Un socle TBTS muni d'un contact de terre est-il relevé comme infraction (4.2.5.3 d) ?
8. Séparation de sécurité : une prise rasoir double est-elle en infraction (« plus d'un appareil ») ?
9. Un câble de sous-tableau en aluminium avec conducteur de protection en aluminium est-il refusé (5.4.3.1) ?
10. Le marquage de classe 3 doit-il figurer sur l'unifilaire ?
11. (A) Le seuil de 10 kVA de 7.112.1 s'entend-il en puissance apparente AC des onduleurs ? Les onduleurs hybrides
    comptent-ils leur puissance de décharge de batterie ?

## 9. Articles pédagogiques et langues

Audit par un sous-agent (lecture seule) des 57 fichiers de `learn/fr` (54 articles, lexique, plan, rubriques) et des
10 exercices, contre le texte officiel et le registre. 46 fichiers sur 57 et les 10 exercices sans écart. Les valeurs
réglementaires récentes (tableau 4.11, liste du 30 mA, 8 circuits, dates, 300 ms hors RGIE, 7.22.4.1, 7.112.2,
affichette, 0,75 mm², 5.3.5.5 j) sont exactes partout.

Corrigés (aucun article correct n'a été aligné sur une règle erronée : les écarts décrivaient un **ancien**
comportement de l'application) :
- calibres « plus prudents » pour les grosses sections (32/50/63 A) : section-des-cables (2), disjoncteur-qui-saute
  (colonne supprimée), courant ;
- resistance-de-terre et mise-a-la-terre : « exigence ≤ 30 Ω », « avertissement » au-delà de 30 Ω, 100 Ω pile ;
- differentiel : tout différentiel AC est signalé ; 300 ms = avertissement ; 30 mA individuel des bornes (7.22.4.1) ;
- test-differentiel : message réel de l'application ; organiser-tableau : 7.22.4.1 ;
- section-des-cables : exception 0,75 mm², borne de recharge sous 7.22.3 ;
- liaisons-equipotentielles : dérogation 6.5.8.1, 3.4 ; resistance-isolement : valeur par circuit ou générale.
Non modifié, à trancher : lexique « barrette de terre » (sectionneur de terre dans le lexique, borne principale dans
certains articles ; le RGIE n'emploie pas le mot).

Textes de l'application corrigés :
- `advice.R-RCD-SELECTIVITY` disait « sensibilité plus faible » pour un 30 mA (fr, de) : corrigé dans les 4 langues ;
- `reason.wetRoom` « local humide » → « local avec baignoire ou douche » (4 langues) ;
- `rule.R-DEDICATED-CIRCUIT` « appareil fixe » → « à poste fixe » (4 langues) ;
- registre BE-RCD-TRIP-TIME : l'exception « sélectif non représentable » était périmée ;
- dossier imprimé : « ≥ 0,5 MΩ » suit le séparateur décimal de la langue.

Vérification des 4 langues : même nombre de clés dans chaque langue (le français a en plus `yes` / `no`, déjà
présentes avant l'audit), mêmes paramètres, mêmes valeurs et références. Le test `test/findingTexts.test.ts` vérifie
qu'aucun texte de constat ne garde un paramètre non remplacé.

**Relecture contre les versions officielles néerlandaise et allemande** (fournies par l'utilisateur le 02/12/2026 ;
AREI Boek 1, version 07 du 15/09/2026 ; Allgemeine Ordnung für elektrische Anlagen, Buch 1, version 06 du
23/04/2026, plus ancienne) : un sous-agent a dressé un glossaire FR → NL → DE avec sections et pages, puis proposé
des remplacements ; les termes clés ont été recomptés dans les textes officiels avant application.
- Erreurs corrigées : NL « kortsluitvermogen » (puissance de court-circuit) employé pour le pouvoir de coupure →
  « onderbrekingsvermogen » ; DE « Fehlerstrom » (courant de défaut) pour la sensibilité → « Ansprech-Differenzstrom » ;
  libellés officiels des panneaux photovoltaïques de 7.112.2 cités en NL et en DE ; NL `advice.R-OLD-RGIE`.
- Terminologie (choix de l'utilisateur) : NL « stroombaan » (et non « kring »), « vermogensschakelaar »,
  « smeltzekering », « kinderbescherming », « eendraadsschema » ; DE « Differenzstrom-Schutzeinrichtung » (et non
  « FI »), « Einstrich-Schema », « zugelassene Stelle », nom du règlement « A.O.E.A. » partout ; « Spannungsfall »
  gardé (terme technique usuel). 250 textes réglementaires, puis 79 autres (assistant, imports, nomenclature).
- Version allemande : toutes les sections citées par l'application y existent avec les mêmes valeurs ; elle contient
  en 4.2.4.3 b un alinéa (plombage des bornes d'entrée du différentiel de tête) absent du français et du néerlandais,
  sans effet sur l'application.
- Conseil de la liaison supplémentaire corrigé dans les 4 langues : 7.1.4.4 vise tout le lieu contenant une
  baignoire ou une douche ; les volumes 0 à 3 ne délimitent que la dérogation de 6.5.8.1, 3.4.
- Texte officiel en ligne : le panneau Contrôle renvoie au PDF du SPF Économie de la langue choisie (RGIE, AREI,
  A.O.E.A. ; anglais → français), la traduction allemande étant signalée plus ancienne. Adresses vérifiées.

## 10. Compatibilité des fichiers et impact sur les anciens projets

- **Format** : aucun champ nouveau dans le modèle. Les entrées de provenance `@project` utilisent la structure
  existante (`nodeId`, `prop`, `basis`), déjà acceptée par le schéma (`loose`). Version et `minReaderVersion`
  inchangées. Une version plus ancienne de Voltaplan qui ouvre un tel fichier ignore ces entrées (aucun élément
  `@project` dans l'arbre) : elle affiche les mesures comme saisies.
- **Anciens projets** : rien n'est réécrit à l'ouverture. Les résultats peuvent changer :
  - plus de « satisfait » sur une donnée non confirmée (relevés par l'assistant : exigences « à vérifier ») ;
  - socle intégré au tableau : 3 socles ou plus, autre charge → non conforme ; nombre absent → à vérifier ;
  - photovoltaïque > 10 kVA : « non applicable » au lieu de « satisfaite » ;
  - partie neuve non datée dans une maison ancienne : règles de conception (constats bloquants possibles) ;
  - correction proposée sur une valeur non confirmée : « à revoir ».
  Les mesures déjà enregistrées ne sont pas marquées « importées » (aucune provenance rétroactive).
- Test de compatibilité avec la version précédente (`npm run test:compat`) : voir § 11.

## 11. Résultats réels des vérifications

Exécutées sur le dernier commit de la branche (worktree, Windows) :

| Vérification | Résultat |
|---|---|
| Typage (`npm run typecheck`) | réussi |
| Lint (`npm run lint`) | réussi |
| Tests (`vitest`) | 1 980 réussis, 19 ignorés, 132 fichiers |
| Build (`npm run build`) | réussi |
| Compatibilité avec la version précédente (`npm run test:compat`) | réussie |
| Audit des dépendances (`npm audit --omit=dev`) | 0 vulnérabilité |
| Mutation complète (après les corrections du moteur) | 149 / 149 mutants tués |
| Mutation ciblée (textes officiels, liaison supplémentaire) | 3 / 3 tués ; total 152 mutants |
| CI et CI multi-OS (GitHub) | voir le message de clôture (lancées après le dernier commit) |

Incident d'environnement : une exécution a perdu deux fichiers de test sur une erreur Windows d'ouverture d'un
fichier temporaire de Vitest (« UNKNOWN: unknown error, open … ») ; relancée, elle passe entièrement.

Tests ignorés (19), tous conditionnels et justifiés : 5 tests d'import sur des **fichiers réels** (Condui, Draadwijs,
dossiers PDF, PlanElec, Volter), lancés seulement si des exemples locaux sont fournis (jamais versionnés : données de
clients) ; 14 cas de règles marqués « non modélisé » (`notModelled` : limite documentée du modèle, listée dans le
rapport des cas).

## 12. Risques résiduels

**Sécurité (à traiter en priorité, fonctionnalités futures)** :
- exigences sans règle (§ 6) : un rapport où toutes les fiches sont satisfaites ne couvre pas le sectionneur général,
  les deux circuits d'éclairage, le minimum de 3 kA, la TBTS ni le chauffage noyé ;
- socle TBTS avec contact de terre : aucun constat (C4) ; `transformer.safety` vaut « vrai » par défaut en conception ;
- `breakingCapacity` vaut 3 kA par défaut en conception : valeur jamais vue par l'utilisateur.

**Limitations acceptables (documentées)** :
- puissance des onduleurs en W comparée à des VA ;
- importations structurées (Draadwijs, PlanElec) non marquées « importées » ;
- aggravation d'un constat au même statut non comparée dans les corrections ;
- question 17 (somme ou par onduleur) et question 19 (isolement TBTS) en attente.

**Non vérifié** : seul le lien vers le texte officiel a été essayé dans l'application (allemand) ; les autres
corrections sont vérifiées par les tests, dont des rendus du panneau Contrôle. Aucun avis humain ni d'organisme agréé.
