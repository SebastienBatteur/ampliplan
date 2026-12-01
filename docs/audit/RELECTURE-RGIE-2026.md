# Relecture critique des règles RGIE du moteur Voltaplan

## 1. En-tête

- **Nature** : relecture par IA, faite le 29/11/2026. **Ce n'est pas une validation.** Aucun spécialiste n'a relu ce
  document. Chaque écart doit être confirmé par une personne compétente avant toute correction.
- **Texte de référence** : RGIE Livre 1, version 07 (15/09/2026, d'application au 01/11/2026), texte extrait du PDF
  officiel (extraction locale, non versionnée). Les pages sont données en **page PDF** ; la page imprimée vaut page PDF − 12 sur
  toutes les pages consultées (ex. 4.2.3.2 : PDF 96 = p. 84 imprimée). Le code et le registre citent les pages imprimées.
- **Code relu** : branche `regulatory-reliability`, état du commit 9860edf (point 6 : règles R-EARTHING-UNKNOWN et
  R-KIND-UNKNOWN). Les numéros de ligne sont ceux de cet état ; les commits suivants (points 3, 5, 7, 9 et 10) les
  décalent un peu. **Aucun écart de ce rapport n'est corrigé** : décision de l'utilisateur, rapport d'abord.
- **Méthode** : pour chaque règle du catalogue (`src/rules/be/catalog.ts`), lecture du code (`src/rules/be/rgie.ts`), de
  la fiche du registre (`src/regulations/be/requirements.ts`), des valeurs (`values.ts`), des dérogations
  (`derogations.ts`), du contrôle d'applicabilité (`applicability.ts`, qui décide si une exigence est « satisfaite »
  quand aucun constat n'existe, voir `src/regulations/evaluate.ts`) et des textes affichés (`src/i18n/fr.ts`) ; comparaison
  avec le passage cité et ses alentours. Les audits antérieurs (`docs/audit/registre/audit-g*.md`, `points-sensibles.md`)
  ont été consultés pour ne pas répéter ce qui est déjà connu.
- **Périmètre** : 52 règles du catalogue (dont les 2 règles d'outil ajoutées dans les modifications en cours). Aucun
  fichier du dépôt n'a été modifié.

## 2. Tableau de synthèse

| # | Règle(s) | Écart | Gravité estimée | Certitude |
|---|---|---|---|---|
| E1 | R-CABLE-NO-OVERCURRENT, R-RCD-MAIN | Charge alimentée sans aucune protection (origine ou compteur → câble → prise) : aucun constat, et les exigences BE-OVERCURRENT-PRESENT et BE-RCD-ORIGIN sont données « satisfaites » (ou « non applicable ») | danger masqué | sûr (code) |
| E2 | R-SOCKET-IPXXD | Date inconnue + prise sans obturateurs : le constat part sous R-SOCKET-CHILD, et l'exigence BE-SOCKET-SHUTTERS est donnée « satisfaite » | danger masqué | sûr |
| E3 | R-BONDING-SUPP | Liaison supplémentaire de salle de bain non renseignée : aucun constat, BE-BONDING « satisfaite » si la liaison principale est notée bonne | danger masqué | sûr |
| E4 | R-RCD30-MAX | Plus de 8 circuits sous un 30 mA, date inconnue : la question de date est rattachée à une autre exigence ; BE-RCD-HIGH-SENS-MAX-CIRCUITS est « satisfaite ». Sensibilité inconnue : « non applicable » | danger masqué | sûr |
| E5 | R-INSULATION | Isolement mesuré sur une partie des circuits seulement : BE-INSULATION « satisfaite » alors que 6.4.5.1 vise chaque circuit | danger masqué | sûr |
| E6 | R-CABLE-MIN | Circuit intégré au tableau alimentant un socle simple en 0,75 mm² (admis par le tableau 5.1) : R-CABLE-MIN reste non conforme (correction appliquée à R-SOCKET-SECTION seulement) | fausse alerte (bloquante en neuf) | sûr |
| E7 | R-DOC-INSTALLER, R-DOC-QUALITY | Dispense du nom et de la qualité pour les parties d'avant 1981 : 8.2.1 point 7 ne déroge qu'à 3.1.2.2 a et 3.1.2.3 a, pas à 3.1.2.1 a (l'audit g1 lit l'inverse) | documentaire | à confirmer |
| E8 | R-BONDING-SUPP | Référence de dérogation « 6.5.8.1, 3.4 ; 8.2.1, 15.1 » aussi affichée pour une partie « ancien RGIE », qui relève de 8.2.2, point 11 | documentaire | sûr |
| E9 | R-PV-MANUAL | Seuil de 10 kVA comparé à la plus grande puissance d'onduleur, pas au total de l'installation ; au-delà de 10 kVA, BE-PV est « satisfaite » au lieu de « non applicable » | documentaire / fausse alerte légère | à confirmer |
| E10 | R-EV-MANUAL | Borne d'avant le 1/11/2022 : pas de constat, et BE-EV-CHARGER est « satisfaite » au lieu de « non applicable » (7.22 ne s'applique pas) | documentaire | sûr |
| E11 | R-RCD30, R-RCD30-MAX, R-RCD-HEAD-RATING | Dérogations « par date » appliquées en silence, sans la condition d'examen (8.2.2) ou de contrôle de conformité (6.5.8.1) que `derogationExtra` traite ailleurs comme « à vérifier » | danger masqué (faible) | à confirmer |
| E12 | R-INSULATION | Seuil de 0,5 MΩ appliqué à tout circuit, y compris TBTS sur transformateur de sécurité (250 kΩ suffisent, mesure facultative en TBT) | fausse alerte | à confirmer |
| E13 | R-CABLE-MIN | Message « inférieure au minimum de 1,5 mm² » affiché aussi pour un circuit de commande (0,5 mm² admis) ou un socle de tableau (0,75 mm² admis) | documentaire | sûr |
| E14 | R-DOC-SUPPLY, R-DOC-ADDRESS | Registre : la tension est fondée sur 3.1.2.2 b (non domestique) et l'adresse sur 8.2.1 point 7 (dérogation) ; la base domestique est 3.1.2.1 a | documentaire | sûr |
| E15 | R-RCD-MAIN (registre) | Numérotation des alinéas de 4.2.4.3 b dans le registre (« 2e alinéa » classe II, « 3e alinéa » modification importante) incohérente avec la numérotation du texte lui-même (30 mA = 5e alinéa) | documentaire | à confirmer |

Total : **15 écarts** — **10 sûrs**, **5 à confirmer**. Plus 7 points **déjà relevés par les audits et toujours présents**
(section 3.16).

## Suivi (30/11/2026, branche `rgie-ecarts`)

Choix de l'utilisateur : corriger les 10 écarts sûrs, chacun reproduit d'abord par un test
(`test/rgieEcarts.test.ts`) ; porter les 5 écarts « à confirmer » au dossier de validation externe.

| # | Suite | Commit |
|---|---|---|
| E1 | Corrigé : différentiel d'origine absent en conception (bloquant), inconnu dans un relevé ; surintensité « à vérifier » | fdb4e45 |
| E2 | Corrigé : BE-SOCKET-SHUTTERS en données insuffisantes tant que la date ne tranche pas | fdb4e45 |
| E3 | Corrigé : salle de bain, liaison supplémentaire non renseignée → R-BONDING-SUPP « à vérifier sur place » | fdb4e45 |
| E4 | Corrigé : date ou sensibilité inconnue → données insuffisantes | fdb4e45 |
| E5 | Corrigé : une valeur générale ou une valeur pour chaque circuit | fdb4e45 |
| E6 | Corrigé : 0,75 mm² admis pour un socle simple intégré au tableau | 11ef0ec |
| E7 | Question 16 du dossier de validation externe ; comportement inchangé | — |
| E8 | Corrigé : référence selon l'époque (8.2.2, point 11 vérifié dans le texte) | 6485f03 |
| E9 | Question 17 ; comportement inchangé | — |
| E10 | Corrigé : bornes d'avant le 1/11/2022 → non applicable | 6485f03 |
| E11 | Question 18 ; comportement inchangé | — |
| E12 | Question 19 ; comportement inchangé | — |
| E13 | Corrigé : texte propre au circuit de commande (0,5 mm², à confirmer), 4 langues | 11ef0ec |
| E14 | Corrigé : citations de 3.1.2.1 a ajoutées au registre | 6485f03 |
| E15 | Question 20 ; registre inchangé | — |

Les 7 points de la section 3.16 sont traités à part : voir « Suivi de la section 3.16 » ci-dessous.

## Suivi de la section 3.16 (01/12/2026, branche `rgie-316`)

Chaque point est reproduit d'abord par un test (`test/rgie316.test.ts`). Textes relus contre le Livre 1, dans les
4 langues ; les citations entre guillemets ne sont reprises qu'en français.

| Point | Suite |
|---|---|
| R-SOCKET-SECTION (conseil) | Corrigé : disjoncteur de 20 A ou fusible de 16 A au plus (tableau 4.11, p. 129 PDF) |
| R-RCD-SENS-MISSING (conseil) | Corrigé : 300 mA au plus à l'origine ; 30 mA au plus pour prises, éclairage, salles de bain et douches, lave-linge, sèche-linge, lave-vaisselle (4.2.4.3 b, 5e alinéa) |
| R-RCD-TRIP (texte) | Corrigé : « valeur de référence » des normes de produit, à confirmer, sans ordre de remplacer ; le constat restait déjà un avertissement non bloquant (question 13) |
| R-EV-MANUAL (conseil) | Corrigé : différentiel individuel de 30 mA au plus par circuit dédié, et protection contre la composante continue selon les deux voies de 7.22.4.1 |
| R-PV-MANUAL (texte et conseil) | Corrigé : mesures de 7.112.2 (documents de 9.1.2, repérage, panneaux d'avertissement, mise à la terre des cadres) ; déclaration au gestionnaire retirée (hors RGIE) |
| Affichette de 8.2.1 point 3 | Corrigé (comportement) : partie d'avant 1981 de moins de 1,5 mm² admise par 8.2.1 point 5 → dérogation « à vérifier », affichette rappelée ; à 1,5 mm² et plus, inchangé |
| R-RCD-TYPE-A, R-POLES-NO-NEUTRAL | Rien à changer : traitements liés aux questions 2 et 1 du dossier de validation externe |

## Essai dans l'application (01/12/2026, branche `essai-app`)

Essai réel dans le navigateur (serveur de développement, commit 17431cb), projets de test chargés dans l'application,
textes relus dans le panneau Contrôle (français et néerlandais) et dans l'aperçu du dossier imprimé.

Conformes à l'attendu : E1 (conception bloquante, relevé « informations insuffisantes », « Confirmer absent » →
bloquant), E2, E4, E5 (exigence « à compléter »), E6, E8, E10, E13, et les textes 3.16 (prises, sensibilité, temps de
déclenchement, borne, photovoltaïque).

Défauts trouvés et corrigés (chacun reproduit d'abord par un test) :

| Défaut | Correction |
|---|---|
| E3 : le constat affichait « {state} » non remplacé (liaison supplémentaire non renseignée) | Texte et conseil propres au cas, 4 langues ; test de garde sur tous les cas de règles et les 4 langues (`test/findingTexts.test.ts`) |
| Affichette avant 1981 : rappel invisible (conseil masqué sous une dérogation, dossier imprimé sans conseil) | Texte du constat qui la mentionne (panneau et dossier) et conseil propre au cas affiché sous la dérogation (`test/affichetteDisplay.test.tsx`) |

Remarques antérieures à ces branches, corrigées ensuite à la demande de l'utilisateur (branche `langues`,
`test/langues.test.tsx`, vérifié dans l'application et le dossier imprimé) :

- Nombres des constats : virgule décimale en français, néerlandais et allemand, point en anglais.
- Ligne « Dérogation » traduite : « AREI » en néerlandais, « punt » / « Punkt » / « point », ponctuation de la langue
  (pas d'espace avant « : » ni « ; » hors du français) ; même chose pour « Conseil » et le type d'installation.
- E1 : le texte « à vérifier » de R-CABLE-NO-OVERCURRENT dit quand la protection du gestionnaire de réseau suffit
  (première canalisation après le coffret, jusqu'au premier point de connexion, nature, composition et section
  inchangées : 5.3.5.5 j, p. 185 PDF).

## 3. Détail des écarts

### E1 — Charge alimentée sans aucune protection : rien n'est signalé, l'exigence est « satisfaite »

- **RGIE** : 4.4.2.2 a, PDF 129 : « Un dispositif de protection contre les courts-circuits est placé à l'origine de tout
  circuit ». 4.2.4.3 b, 1er alinéa, PDF 112 : « dont le courant différentiel de fonctionnement est au maximum 300 mA, est
  placé à l'origine de l'installation électrique ».
- **Code** :
  - `src/model/schema.ts:269-270` : l'éditeur admet `origin → cable` et `meter → cable`, et `cable → socket`.
  - `src/rules/be/rgie.ts:491` : R-CABLE-NO-OVERCURRENT exige `anyProtection` (une protection quelque part en amont).
    Sans aucune protection, rien n'est émis (commentaire l. 489 : « protégés par le gestionnaire de réseau »).
  - `src/model/tree.ts:117-121` : un « circuit » est une protection. Les charges hors de toute protection ne sont dans
    aucun circuit, donc R-RCD-MAIN, R-RCD30, R-SOCKET-MAX… (`rgie.ts:546` et suivantes) ne les voient pas.
  - `src/regulations/be/applicability.ts:53` : BE-OVERCURRENT-PRESENT `hasData` = toutes les protections ont un
    `device` ; sans aucune protection, `every` sur une liste vide vaut vrai → **« satisfaite »**.
  - `applicability.ts:46` : BE-RCD-ORIGIN s'applique seulement s'il existe un circuit → « non applicable » si la seule
    charge est hors protection, « satisfaite » si les autres circuits sont en ordre.
- **Lien avec l'audit** : l'audit g4 (R-CABLE-NO-OVERCURRENT, point 8) a relevé ce faux négatif mais propose de traiter
  un câble « directement sous un `board` ». Or `ALLOWED_CHILDREN.board` (`schema.ts:272`) n'admet pas de câble : le cas
  atteignable dans l'éditeur est `origin`/`meter` → câble → charge (le cas `board` n'arrive que par un import, signalé
  `invalidChild`). La correction proposée par l'audit manquerait donc le cas réel. Le volet « exigence satisfaite » est
  nouveau.
- **Nuance** : 4.4.2.2 a, 2e alinéa, admet l'absence de protection à l'origine d'un circuit si le dispositif amont « puisse
  encore assurer sa fonction » ; pour la surintensité, le fusible du gestionnaire peut être discuté. Pour le différentiel
  d'origine (4.2.4.3 b), il n'y a pas de telle exception.
- **Correction suggérée** : signaler toute charge (`LOAD_KINDS`) qui n'est dans aucun circuit, quel que soit le parent
  (R-CABLE-NO-OVERCURRENT « à vérifier » pour la surintensité, R-RCD-MAIN pour le différentiel) ; dans
  `applicability.ts`, faire dépendre BE-OVERCURRENT-PRESENT et BE-RCD-ORIGIN de l'absence de charges hors circuit.

### E2 — Prise sans obturateurs, date inconnue : BE-SOCKET-SHUTTERS « satisfaite »

- **RGIE** : 5.3.5.2 a, PDF 179 : « dont le courant assigné ne dépasse 16A et la tension assignée ne dépasse pas 250V ont
  un degré de protection d'au moins IPXX-D ».
- **Code** : `rgie.ts:530-532` : si la date n'est pas « après le 1/3/2025 » (donc aussi si elle est **inconnue**), le
  constat part sous R-SOCKET-CHILD. Or `requirements.ts:601` rattache BE-SOCKET-SHUTTERS à R-SOCKET-IPXXD seul, et
  `applicability.ts:60` dit `hasData: () => true`. Résultat (`evaluate.ts`) : BE-SOCKET-SHUTTERS **« satisfaite »** pour
  une prise sans obturateurs dont la date n'est pas connue.
- **Correction suggérée** : `hasData` faux (ou `applies` « unknown ») tant qu'une prise sans obturateurs n'a pas de date
  tranchée ; ou rattacher le constat à date inconnue aux deux exigences.

### E3 — Liaison équipotentielle supplémentaire non renseignée : BE-BONDING « satisfaite »

- **RGIE** : 7.1.4.4, PDF 244 : « relie localement toutes les masses du matériel électrique et tous les éléments
  conducteurs étrangers simultanément accessibles ». 6.5.7.2 b.4 f, PDF 218 : contrôle de « la continuité des liaisons
  équipotentielles (principale et supplémentaire) ».
- **Code** : `rgie.ts:361-362` : R-BONDING-SUPP ne réagit qu'à `partial` ou `absent` ; `undefined` → rien.
  `applicability.ts:40` : BE-BONDING `hasData` ne regarde que `bondingOk`. Une installation avec salle de bain, liaison
  principale notée bonne et liaison supplémentaire non renseignée donne BE-BONDING **« satisfaite »**.
- **Correction suggérée** : quand un circuit est marqué `wetRoom: 'yes'` (ou indice par le nom), exiger
  `supplementaryBonding` dans `hasData`, ou émettre R-BONDING-SUPP avec `knowledge: 'measureNeeded'`.

### E4 — 8 circuits par 30 mA : exigence « satisfaite » avec une date inconnue

- **RGIE** : 4.2.4.3 b, 6e alinéa, PDF 113 : « Il est autorisé de placer au maximum 8 circuits terminaux par dispositif de
  protection à courant différentiel-résiduel mentionné ci-avant. » Dérogation 6.5.8.1, 1, PDF 219, pour une exécution
  « entamée avant le 01/06/2023 ».
- **Code** : `rgie.ts:653-656` : date inconnue → pas de R-RCD30-MAX, seulement une question R-RCD30-DATE. Mais
  R-RCD30-DATE est rattachée à BE-RCD-HIGH-SENSITIVITY (`requirements.ts:401`), pas à BE-RCD-HIGH-SENS-MAX-CIRCUITS
  (`requirements.ts:422`). `applicability.ts:48` : `hasData: () => true` → **« satisfaite »**. De plus, `applies` ne
  regarde que les sensibilités connues : un différentiel de sensibilité inconnue (peut-être un 30 mA) donne
  « non applicable » au lieu de « inconnu ».
- **Correction suggérée** : ajouter R-RCD30-DATE aux règles de BE-RCD-HIGH-SENS-MAX-CIRCUITS (ou `hasData` faux si un
  30 mA de plus de 8 circuits n'a pas de date) ; `applies` = « unknown » si un différentiel a une sensibilité inconnue.

### E5 — Isolement mesuré sur une partie des circuits : BE-INSULATION « satisfaite »

- **RGIE** : 6.4.5.1, PDF 213 : la résistance est « pour chaque circuit, les appareils d'utilisation étant déconnectés »
  au moins égale à 1000 fois la tension d'essai.
- **Code** : `applicability.ts:39` : `hasData` vrai dès qu'**une** valeur par circuit existe. Si quelques circuits sont
  mesurés (tous ≥ 0,5 MΩ) et pas les autres, sans valeur générale, BE-INSULATION est **« satisfaite »**. Le constat
  R-MEAS-MISSING (`rgie.ts`, mesures) part bien, mais il appartient à BE-MEASUREMENTS.
- **Correction suggérée** : `hasData` = valeur générale saisie, ou valeur pour **chaque** circuit.

### E6 — Socle simple intégré au tableau en 0,75 mm² : R-CABLE-MIN reste non conforme

- **RGIE** : tableau 5.1, PDF 141 : 0,75 mm² pour les « Canalisations électriques appartenant à des circuits intégrés dans
  des tableaux de répartition et de manoeuvre et alimentant un socle de prise de courant simple ».
- **Code** : `rgie.ts:570` exempte ce cas pour R-SOCKET-SECTION (`boardSocket`). Mais `rgie.ts:455-470` (R-CABLE-MIN)
  traite tout câble < 1,5 mm² portant une charge de puissance ; le socle en est une, donc non-conformité (bloquante en
  neuf). `points-sensibles.md` (l. 493) attendait « tableau-socle 0,75 / 6 A → rien » : la correction n'a été faite qu'à
  moitié.
- **Correction suggérée** : appliquer la même exception `boardSocket` (socle unique `inBoard`, section ≥ 0,75 mm²) dans
  R-CABLE-MIN.

### E7 — Parties d'avant 1981 : dispense du nom et de la qualité du responsable sans base claire

- **RGIE** : 8.2.1 point 7, PDF 287 : « Il est autorisé, en dérogation au point a. des sous-sections 3.1.2.2. et 3.1.2.3.
  de disposer de schémas unifilaires et de plans de position simplifiés ». Le nom et la qualité viennent de 3.1.2.1 a,
  PDF 73 : « Les nom, qualité, numéro de T.V.A. (si d'application) du responsable de l'exécution des travaux sont
  mentionnés ». À comparer avec 8.2.2 point 7, PDF 290, qui déroge expressément « au point a. des sous-sections 3.1.2.1.
  et 3.1.2.2. ».
- **Code** : `rgie.ts:276-277` et `rgie.ts:286` : `pre1981Docs` supprime R-DOC-INSTALLER et R-DOC-QUALITY. Registre :
  `requirements.ts:80` ; audit g1 (R-DOC-INSTALLER, point 5) fonde la dispense sur le « contenu minimal » du point 7.
- **Pourquoi « à confirmer »** : la liste « au minimum » du point 7 peut se lire comme exhaustive. Mais le texte ne vise
  pas 3.1.2.1, alors que 8.2.2 le vise expressément : la dispense n'a pas de base littérale.
- **Correction suggérée** : poser la question à l'organisme agréé ; d'ici là, signaler le nom et la qualité manquants en
  « à vérifier » plutôt que les taire.

### E8 — Référence de dérogation erronée pour une partie « ancien RGIE »

- **RGIE** : 8.2.2 point 11, PDF 291 : « Les dérogations visées à la sous-section 6.5.8.1., 3. sont d'application. »
- **Code** : `rgie.ts:368` : la référence « 6.5.8.1, 3.4 ; 8.2.1, 15.1 » est la même pour les régimes `current`, `old`
  et `pre1981`. Pour `old` (1981-2020), 8.2.1 (parties d'avant 1981) ne s'applique pas ; la bonne référence est 8.2.2,
  point 11.
- **Correction suggérée** : référence selon le régime : `current` → 6.5.8.1, 3.4 ; `old` → 8.2.2, 11 (6.5.8.1, 3.4) ;
  `pre1981` → 8.2.1, 15.1.

### E9 — Photovoltaïque : seuil de 10 kVA sur le plus grand onduleur

- **RGIE** : 7.112.1, PDF 282 : les prescriptions « s'appliquent aux installations photovoltaïques domestiques à basse
  tension (≤ 10 kVA) ».
- **Code** : `rgie.ts:660-661` : `pvPower = Math.max(...)` des onduleurs, en W. Deux onduleurs de 6 kVA (12 kVA au total)
  donnent 6 000 → rappel 7.112 émis à tort. Au-delà de 10 kVA, aucun constat, et `applicability.ts:45` (`applies` vrai,
  `hasData` vrai) rend BE-PV **« satisfaite »** au lieu de « non applicable ».
- **Pourquoi « à confirmer »** : le texte ne dit pas si les 10 kVA s'entendent par installation (somme) ou par onduleur ;
  la lecture « installation » paraît la plus naturelle. La puissance saisie est en W, le seuil en VA (écart faible).
- **Correction suggérée** : somme des puissances AC ; `applies` = « no » au-delà de 10 kVA, « unknown » si une puissance
  manque.

### E10 — Borne d'avant le 1/11/2022 : BE-EV-CHARGER « satisfaite »

- **RGIE** : 7.22.1, PDF 260 : bornes « dont leur réalisation ou leur remplacement est entamé(e) à partir du 1/11/2022 ».
- **Code** : `rgie.ts:500-501` : pas de constat si la date est antérieure (correct). Mais `applicability.ts:44` rend
  l'exigence « satisfaite » au lieu de « non applicable ».
- **Correction suggérée** : `applies` = « no » quand toutes les bornes sont datées d'avant le 1/11/2022.

### E11 — Dérogations par date appliquées en silence, sans leur condition

- **RGIE** : 8.2.2, introduction, PDF 288 : parties « qui ont fait l'objet d'un examen de conformité conformément à
  l'ancien RGIE ». 6.5.8.1, introduction, PDF 219 : parties « qui ont fait l'objet d'un contrôle de conformité avant la
  mise en usage conformément au chapitre 6.4 ».
- **Code** : `rgie.ts:234-242` (`derogationExtra`) traite le régime `old` comme « à vérifier » parce que l'examen n'est
  pas connu. Mais `sinceDate` (`rgie.ts:126-144`) et `executedSince` (`rgie.ts:206-216`) renvoient « no » sur la seule
  date, et R-RCD30 (prises, éclairage), R-RCD30-MAX et R-RCD-HEAD-RATING (`rgie.ts:423-429`) se taisent alors
  complètement. Même logique, deux traitements.
- **Pourquoi « à confirmer »** : l'examen ou le contrôle de conformité est le cas normal des installations existantes ;
  l'écart est surtout une incohérence de prudence.
- **Correction suggérée** : pour une partie `old` ou `current` sans contrôle connu, émettre un constat « dérogation à
  vérifier » (comme `derogationExtra`) plutôt que rien.

### E12 — Isolement : seuil unique de 0,5 MΩ, même en TBTS

- **RGIE** : 6.4.5.1, tableau 6.1, PDF 213 : TBTS sur transformateur de sécurité → 250 V d'essai, 250 kΩ ; et « Il est
  permis de ne pas effectuer les mesures […] sur les installations à très basse tension ».
- **Code** : `rgie.ts:339-343` compare toute valeur par circuit à `INSULATION_MIN` (0,5 MΩ). Une valeur de 0,3 MΩ saisie
  pour un circuit TBTS serait non conforme.
- **Pourquoi « à confirmer »** : le modèle ne sait pas toujours qu'un circuit est TBTS ; le cas est rare.
- **Correction suggérée** : seuil de 0,25 MΩ pour un circuit en aval d'un transformateur de sécurité, ou constat
  « à vérifier » dans ce cas.

### E13 — Message de R-CABLE-MIN trompeur pour les cas admis

- **RGIE** : tableau 5.1, PDF 141 : « 0,5 Canalisations électriques appartenant à des circuits de commande, contrôle,
  signalisation et mesure ».
- **Code** : `rgie.ts:460` émet R-CABLE-MIN « à vérifier » pour un circuit sans charge de puissance ≥ 0,5 mm², mais le
  texte affiché (`fr.ts:1307`) dit « Section de {section} mm² inférieure au minimum de 1,5 mm² ».
- **Correction suggérée** : variante de message pour ce cas (« 0,5 mm² admis pour un circuit de commande, contrôle,
  signalisation ou mesure : à confirmer »).

### E14 — Registre : références de la tension et de l'adresse

- **RGIE** : 3.1.2.1 a, PDF 73 : « La tension et la nature du courant sont mentionnées sur le schéma unifilaire. » et
  « L'adresse du lieu où est placée cette installation électrique est mentionnée sur les schémas unifilaires ».
- **Registre** : `requirements.ts:77` cite pour la tension 3.1.2.2 b (PDF 76, installations **non domestiques**) et pour
  l'adresse 8.2.1 point 7 (une dérogation). La base domestique, 3.1.2.1 a, n'est citée que pour le nom et la qualité.
- **Correction suggérée** : ajouter les deux citations de 3.1.2.1 a (p. 61 imprimée).

### E15 — Registre : numéro des alinéas de 4.2.4.3 b

- **RGIE** : le texte lui-même appelle « 5ème alinéa » le paragraphe du 30 mA, « 6ème » celui des 8 circuits et « 10ème »
  celui des 30 Ω (6.5.8.1, 1, PDF 219 ; 8.2.1, 16, PDF 288). Dans cette numérotation, la phrase sur le sectionnement
  (PDF 112) compte comme 2e alinéa ; la dérogation « classe II » serait le 3e et la « modification importante » le 4e.
- **Registre** : `requirements.ts:373` les cite comme « 2e alinéa » et « 3e alinéa ».
- **Pourquoi « à confirmer »** : l'extraction de texte ne montre pas les retours à la ligne du PDF.
- **Correction suggérée** : vérifier la mise en page du PDF et aligner sur la numérotation du texte.

### 3.16 Points déjà relevés par les audits et toujours présents (non comptés)

Ces points ne sont pas nouveaux, mais le code ou le texte affiché ne les a pas encore corrigés :

- `fr.ts:1325` (advice.R-SOCKET-SECTION) : « protégés par 20 A maximum » ; tableau 4.11 (PDF 129) : 16 A pour un fusible
  en 2,5 mm² (audit g4).
- `fr.ts:1300` (advice.R-RCD-SENS-MISSING) : « 30 mA pour les locaux humides », incomplet face à 4.2.4.3 b, 5e alinéa
  (audit g3).
- `fr.ts:597-598` (R-RCD-TRIP) : 300 ms présentés comme une exigence, « remplacez-le » ; aucune valeur de ce type trouvée
  dans le texte extrait (audit g2).
- `fr.ts:903-904` (R-EV-MANUAL) : le différentiel individuel de 30 mA au plus (7.22.4.1, PDF 263) n'est pas mentionné ;
  formulation « type A avec détection des courants continus, ou type B » différente du texte (audit g2).
- `fr.ts:905-906` (R-PV-MANUAL) : n'évoque ni la mise à la terre des cadres ni les panneaux d'avertissement de 7.112.2
  (PDF 282) ; cite une déclaration au gestionnaire hors RGIE (audit g2).
- R-CABLE-MIN / R-SOCKET-SECTION, parties d'avant 1981 : la dérogation 8.2.1 point 5 est accordée sans rappeler
  l'affichette de 8.2.1 point 3 (PDF 286) (`points-sensibles.md`).
- R-RCD-TYPE-A (`rgie.ts:416-417`) et R-POLES-NO-NEUTRAL : traitements « à vérifier » liés aux questions 2 et 1 du
  dossier de validation ; rien de neuf.

## 4. Règles relues sans écart nouveau

Valeurs vérifiées conformes au texte : tableau 4.11 (PDF 129) ; 2,5 / 1,5 / 0,75 / 0,5 mm² (tableau 5.1, PDF 141) ;
2 600 W « supérieure ou égale » (PDF 141) ; < 100 Ω (PDF 96) ; ≤ 30 Ω terre commune (PDF 188) ; > 30 Ω, au moins deux
30 mA, 16 socles, 100 mA (PDF 113) ; 300 mA, 8 circuits (PDF 112-113) ; haute sensibilité ≤ 30 mA (PDF 46) ; type A et
40 A en tête (PDF 180) ; 8 socles (PDF 179) ; 0,5 MΩ « au moins égale » (PDF 213) ; 10 kVA (PDF 282) ; dates 1/10/1981,
16/9/1991, 17/5/1986, 1/11/2022, 1/6/2023, 1/3/2025 (PDF 219, 260, 285-290). Les références de page de `values.ts` et
`derogations.ts` sont justes (pages imprimées).

Règles sans écart nouveau trouvé :

R-RULESET-UNKNOWN, R-OLD-RGIE, R-INSTALL-DATE, R-EARTHING-UNKNOWN, R-KIND-UNKNOWN (règles d'outil, sans base RGIE
prétendue), R-DOC-NUMBER, R-DOC-NOT-DRAWN, R-EARTH-MISSING, R-EARTH-VALUE, R-EARTH-30, R-EARTH-COMMON, R-BONDING,
R-RCD-TEST, R-RCD-TRIP (texte : voir 3.16), R-MEAS-MISSING, R-PROT-RATING-MISSING, R-POLES-NO-NEUTRAL (question 1 connue),
R-PROT-KA-MISSING, R-RCD-SENS-MISSING (texte : voir 3.16), R-RCD-SELECTIVITY, R-RCD30-DATE, R-RCD-TYPE-A (question 2
connue), R-CABLE-IZ, R-CABLE-SECTION-MISSING, R-CABLE-DATA-MISSING, R-CABLE-PROT, R-SOCKET-EARTH, R-SOCKET-CHILD,
R-SOCKET-MAX, R-SOCKET-SECTION (texte : voir 3.16), R-DEDICATED-CIRCUIT, R-CIRCUIT-NAME, R-WETROOM-NAME, R-VDROP,
R-VDROP-RATING, R-ICC-LMAX, R-COUNTRY-OPTION.

Remarque : R-RCD-HEAD-RATING se tait si le calibre du différentiel de tête manque, mais l'exigence BE-RCD-HEAD-RATING
passe alors en « données insuffisantes » (`applicability.ts`) : pas d'écart au niveau de l'exigence.

## 5. Limites

- Relecture par IA, sans validation humaine. Les écarts « sûrs » le sont pour la lecture du code et du texte ; leur
  traitement réglementaire reste à confirmer par un spécialiste ou l'organisme agréé.
- Texte extrait du PDF : les tableaux et la mise en page (retours à la ligne, alinéas) sont parfois mal rendus ; le PDF
  n'a pas été rouvert. Les figures (3.1, 3.2, 4.10, 4.11) n'ont pas été lues.
- Le comportement a été déduit de la lecture du code, sans exécuter de test. Les scénarios des écarts E1 à E5 sont à
  reproduire par un test avant correction.
- Le code est en cours de modification : numéros de ligne valables pour l'état lu le 29/11/2026.
- Hors périmètre (aucune règle du catalogue ne les couvre) : chauffage noyé dans les parois sous 100 mA séparé (4.2.4.3 b,
  9e alinéa, PDF 113) ; au moins deux circuits d'éclairage (5.3.5.2 b, PDF 179) ; interrupteur-sectionneur général
  ≥ 40 A en domestique (5.3.5.1 b, PDF 178) ; pouvoir de coupure de 3 kA (5.3.5.5 e, connu du registre). Ces absences ne
  sont pas comptées comme écarts.
- Les fichiers `nl.ts`, `en.ts`, `de.ts` n'ont pas été relus.
