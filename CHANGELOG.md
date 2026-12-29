# Journal des modifications

## 0.1.0 (2026-12-29)

Première version publiée. Résumé : [docs/versions/0.1.0.md](docs/versions/0.1.0.md).

### Téléphone (2026-12-29)

- Projets récents : un projet enregistré sur « Cet appareil » se rouvre en un toucher, depuis la copie gardée dans
  Ampliplan ; un avis donne la date de cette copie. Il fallait rechercher le fichier à chaque fois (essais réels sur
  iPhone et Android). Sur ordinateur, le fichier est toujours demandé.
- Enregistrer et ouvrir : « Navigateur » est proposé tout de suite sur téléphone, et le texte ne parle plus
  d'ordinateur ni de clé USB.
- Unifilaire, plan et tableau : sur téléphone, les boutons posés sur le dessin ont une icône ou un mot court et tiennent
  sur une ligne ; « Ajuster » était coupé dans l'unifilaire (essai Android).
- Calage de la photo du tableau : « Ajuster » recadre la photo au lieu de montrer tout le tableau.
- Calage de la photo du tableau : sur téléphone, la colonne se masque pendant le calage ; la photo est plus grande.
- Barre du haut : « ⋯ » reste sur la première ligne quand « Enregistré » ou « Hors ligne » s'affiche. Sur téléphone, la
  coche « Enregistré » disparaît dès qu'une modification n'est pas enregistrée.
- Avis d'ouverture d'une copie et « Ampliplan est à jour » : plus courts, et fermés seuls après 10 secondes.
- Android, application installée : la page ne dépasse plus sous la barre de navigation après une mise à jour (vu une
  fois sur un vrai téléphone ; bas de l'écran entier après la correction).
- Chrome ne propose plus de traduire la page : cette traduction modifie l'affichage de l'application, qui a ses propres
  langues (menu « ⋯ » sur téléphone).

### Mise à jour (2026-12-27)

- Après « Recharger » pour une nouvelle version, le projet ouvert se rouvre tout seul, avec ses modifications non
  enregistrées et la même vue. Il fallait le récupérer ou rouvrir le fichier (essai réel sur iPhone).

### Dossier de réception (2026-12-20)

- Les mesures et essais non notés (terre, isolement, liaisons équipotentielles, différentiels) ne mettent plus le
  dossier en « PROJET — VÉRIFICATIONS À FAIRE » : l'organisme agréé les fait lors du contrôle. La page « Mesures »
  indique « À mesurer lors du contrôle ». Une mesure notée non conforme est toujours signalée.

### Téléphone et tablette (2026-12-09)

- Colonne de gauche sur téléphone : une seule partie dépliée à la fois (Installation, Propriétés ou Éléments), qui
  prend toute la hauteur de la colonne ; toucher un élément du dessin affiche ses propriétés. À trois, chacune n'avait que
  quelques lignes et on ne pouvait ni lire les propriétés ni ajouter un élément (essai sur iPhone).
- Annuler (l'équivalent de Ctrl+Z) reste dans la barre au doigt, sur téléphone et tablette ; Rétablir aussi, sauf sur
  un téléphone étroit où il est dans le menu ⋯.
- Avis de fin d'ouverture ou d'import : les remarques sont dépliées quand il y en a 3 ou moins, et toucher leur titre
  ne ferme plus l'avis. L'annonce de la conversion d'un ancien fichier (format 1) passait inaperçue.
- Anciens projets : un tableau rangé avant le 4 décembre avec des disjoncteurs 1P+N d'un module (sans réglage de
  gamme) s'ouvre avec « Gamme compacte » cochée quand elle seule garde la disposition sans chevauchement ; une remarque
  l'annonce. Les appareils s'affichaient les uns sur les autres.
- Application de bureau : les fichiers `.ampliplan` et `.voltaplan` sont associés à Ampliplan à l'installation ;
  un double-clic ouvre le projet (Windows, macOS, Linux en .deb et .rpm).
- Application de bureau : une fenêtre par projet ; un double-clic sur un projet déjà ouvert ramène sa fenêtre au
  premier plan au lieu de le rouvrir, un autre projet s'ouvre dans une nouvelle fenêtre. Icône d'Ampliplan sur les fichiers `.ampliplan` et `.voltaplan` sous Windows.
- Photo du tableau sur téléphone et tablette : bouton « Prendre une photo… », qui ouvre directement l'appareil
  photo. Sur Android, « Photo du tableau… » ne proposait que la galerie (essai réel du 10 décembre).
- Nouvelle version : l'application la cherche aussi à chaque retour dans l'application (au plus une fois par
  minute), plus seulement toutes les heures. Sur iPhone, l'application installée restait ouverte sans annoncer la
  nouvelle version (essai réel du 10 décembre).
- iPhone : « Ouvrir un fichier » et les projets récents ne faisaient plus rien après un menu d'ouverture refermé
  sans choix (essai réel du 10 décembre). La file d'attente des ouvertures ne sert plus qu'à l'application de bureau.

### Nom et logo (2026-12-08)

- Le nom « Ampliplan » et le logo ne sont plus sous AGPL : on peut les utiliser tels quels pour parler du projet ou
  redistribuer une version officielle, mais une version modifiée doit changer de nom et de logo (AGPL § 7 e). Voir
  `TRADEMARK.md` ; licence des fichiers dans `LICENSES/LicenseRef-Ampliplan-Brand.txt`, déclarée dans `REUSE.toml`.
  Le code, la charte et les jetons restent sous AGPL.
- `reuse lint` passe : les chaînes du bandeau légal ne sont plus prises pour des déclarations de licence.

### Charte graphique Ampliplan, deuxième partie (2026-12-08)

- Polices de la charte servies par Ampliplan lui-même, sans service externe : Inter pour l'interface, IBM Plex Mono
  pour les références et les valeurs ; chiffres alignés dans les tableaux. Gardées pour le hors-ligne.
- Icônes Lucide à la place des caractères Unicode de l'interface (accueil, barre, menus, fermetures, rotations).
  Les symboles électriques du dessin ne changent pas.
- Contrôle RGIE : pastilles de résultat avec une forme par résultat, lisibles sans la couleur (croix dans un
  octogone pour une non-conformité, point d'interrogation pour une information manquante, tiret pour une règle non
  évaluée, coche quand aucun constat n'est relevé parmi les règles vérifiées).
- Thème clair, sombre ou comme le système, au choix (barre d'outils, ou menu ⋯ sur téléphone).
- Contour des champs plus visible, focus clavier marqué ; couleur « information » bleue distincte du neutre.
- Site : mêmes polices, image de partage pour les réseaux sociaux. Charte, logos (dont le logo vertical) et jetons
  dans `docs/brand/`.

### Charte graphique Ampliplan, première partie (2026-12-07)

- Nouveau logo (pièce vue en plan avec une prise) : favicon, icônes de la PWA et de l'application de bureau, en-tête.
- Palette émeraude et citron dans l'application et sur le site, en thème clair et sombre ; contrastes WCAG AA
  recalculés. Les couleurs des conducteurs et du dessin ne changent pas.
- Polices, icônes, pastilles : voir la deuxième partie.

### Voltaplan devient Ampliplan (2026-12-07)

- Nouveau nom partout : application, site (`ampliplan.org`), guides, documentation, application de bureau.
- Les projets sont enregistrés en `.ampliplan` (format `ampliplan`, type `application/vnd.ampliplan+zip`). Les
  fichiers `.voltaplan` (et `.openrgie`) s'ouvrent toujours, sur le web et sur le bureau.
- Noms internes invisibles gardés pour ne rien migrer : base du navigateur, réglages, marqueur Google Drive.

### Site derrière Cloudflare : statistiques de visite annoncées (2026-12-07)

- `voltaplan.org` passe désormais par Cloudflare, qui compte les visites côté serveur (sans cookie ni script ajouté).
  Confidentialité (PRIVACY.md et pages du site FR/NL/EN/DE), FAQ, carte d'accueil « Sans pistage » et phrase de
  l'écran d'accueil de l'application mises à jour : « aucune mesure d'audience » n'était plus exact.

### Plan : pages, barre d'outils, panneau des symboles (2026-12-06)

- Clic droit ou double-clic sur l'onglet d'une page : « Renommer la page », « Supprimer la page » (confirmation ; les
  éléments posés dessus redeviennent « pas encore placés » et restent dans l'unifilaire ; Ctrl+Z annule ; la dernière
  page ne se supprime pas).
- La barre d'outils du plan s'arrête avant les onglets de pages et les boutons de droite (largeur mesurée) : plus de
  boutons cachés quand il y a plusieurs pages.
- Un symbole de l'installation sélectionné sur le plan ouvre le même panneau qu'un meuble : ⟲ 90°, ⟳ 90°, « Orienter
  vers le mur », « Retirer du plan » (au lieu de boutons ajoutés à la barre d'outils).

### Valeurs « ? » : bouton « Vérifié sur place » (2026-12-06)

- Un élément dont des valeurs viennent d'une photo, d'un document ou d'un import (marque « ? ») montre dans ses
  propriétés la liste de ces valeurs et un bouton « Vérifié sur place » : un clic les confirme toutes (origine gardée,
  date et installateur dans l'historique), en une étape d'annulation. Une valeur juste n'avait jusqu'ici aucun moyen
  d'être confirmée.

### Transformateur : sortie en courant continu (2026-12-06)

- Nouvelle case « Sortie en courant continu (alimentation AC → DC) » sur le transformateur, pour une alimentation à
  découpage sur rail (ex. 230 V → 24 V continu) : signe du courant continu « ═ » au-dessus du secondaire sur
  l'unifilaire, « sortie continue » dans la liste du matériel (sans la norme EN 61558-2-6, propre au transformateur
  de sécurité).

### Tableau : lettre d'un départ, unités domotiques sur le rail (2026-12-06)

- Une lettre imposée sur la protection d'un départ vers un sous-tableau devient son repère : elle apparaît sur
  l'appareil dans la vue du tableau et sur l'unifilaire. Sans lettre imposée, rien ne change (pas de lettre
  automatique pour un départ).
- Un interrupteur ou une prise cochés « Dans le tableau » (unité de commande domotique sur rail, prise modulaire)
  deviennent un module du tableau où arrive leur circuit (1 module par défaut).

### Interrupteur dans le tableau, unité de commande domotique (2026-12-06)

- La case « Dans le tableau » d'un interrupteur ou d'une prise montre enfin la valeur choisie (elle restait
  décochée alors que le double trait était dessiné, et ne pouvait plus être décochée).
- Unité de commande domotique (RGIE tableau 2.23 J) : le repère est dessiné au-dessus du cadre au lieu de
  recouvrir les types de commande.

### Unifilaire : glisser-déposer, couper, copier, coller (2026-12-06)

- Glisser un élément (souris ou stylet) le déplace avec tout ce qu'il alimente : au milieu d'un élément, dessous ;
  sur son bord, juste avant ou juste après lui. Un cadre ou un trait vert montre où il ira ; rouge, avec la raison,
  si les règles d'ajout le refusent (pas de prise sous un tableau, rien sous ce qu'il alimente). La sélection
  multiple suit d'un bloc. Échap abandonne. Glisser le fond, le clic milieu ou l'appui long déplacent la vue ; au
  doigt, glisser déplace toujours la vue.
- Couper, copier, coller : Ctrl+X, Ctrl+C, Ctrl+V et clic droit (appui long au doigt). Collé sous l'élément
  sélectionné, sinon juste après lui. Une copie prend de nouveaux identifiants ; des éléments coupés sont déplacés au
  collage et gardent leur symbole sur le plan, leurs mesures et leurs dérogations. Échap oublie une coupe.
- Chaque déplacement ou collage est une seule étape d'annulation ; numéros, plan et contrôle RGIE suivent. Un
  appareil qui change de tableau y apparaît parmi les non placés.

### Avant publication : corrections de la revue de release (2026-12-06)

- Erreur d'affichage : un écran de secours remplace la page blanche ; les modifications non enregistrées sont gardées
  comme brouillon et le projet peut être téléchargé avant de recharger.
- Brouillon automatique impossible à enregistrer (stockage plein, navigation privée) : signalé une fois.
- Langue de la page juste dès le premier affichage (lecteurs d'écran) ; boutons ✕ nommés.
- Messages traduits : phrase secrète trop courte ou fausse, base bloquée par un autre onglet, enregistrement
  interrompu.
- Règle R-RCD-TRIP cataloguée en avertissement, comme son exigence (valeur non retrouvée dans le RGIE) ; source des
  règles citée en version 07 du Livre 1.
- Confidentialité : domaines OneDrive listés ; lien de simulation photovoltaïque présenté comme celui de l'entreprise
  de l'auteur.

### Chute de tension : conseil selon la méthode de calcul (2026-12-06)

- Calcul au calibre de la protection : le conseil invite d'abord à indiquer la puissance de toutes les charges du
  circuit, pour obtenir la chute au courant réel. Calcul avec les puissances saisies : le conseil ne parle plus du
  calibre.

### Longueurs de câble estimées : trajet le plus éloigné, hauteur de la pièce (2026-12-06)

- La chute de tension et la longueur protégée contre les courts-circuits utilisent la longueur estimée du tableau au
  point le plus éloigné, plus la longueur totale du câble (gardée pour la liste du matériel). Une longueur saisie à
  la main prime toujours.
- Les points d'un même câble sont reliés du plus proche au suivant le plus proche, plus dans l'ordre du schéma ; la
  descente vers un interrupteur n'allonge plus le trajet vers les points suivants.
- Montées et descentes selon la hauteur sous plafond de la pièce (2,40 m supposés si elle n'est pas indiquée) au lieu
  de 2,60 m fixes.
- Rappel : le RGIE (5.2.5) demande de limiter les chutes de tension « aux valeurs décrites dans les règles de l'art »
  sans chiffre ; les 3 % / 5 % viennent de la CEI 60364-5-52 (annexe G) et restent un avertissement.

### Salle de bain : volumes sur le plan (2026-12-06)

- Une baignoire ou une douche dessinée (mobilier) montre ses volumes sur le plan (RGIE 7.1.3.2, vue de dessus) :
  baignoire, volumes 0 et 1 dans son contour et volume 2 jusqu'à 0,60 m ; douche, volumes 0 et 1 jusqu'à 1,20 m de
  l'arrivée d'eau fixe (point à glisser sur la robinetterie ; supposé au milieu du dos tant qu'il n'est pas placé),
  pas de volume 2. Les volumes s'arrêtent aux murs de la pièce et contournent les parois fixes dessinées avec l'outil
  Mur (paroi de cabine, porte de douche jointive au sol) : le passage laissé libre les laisse passer (7.1.3.1, 2 a).
- Le contrôle dit dans quel volume l'élément est posé et ce que le RGIE y exige ; hors des volumes, plus de constat
  (sauf arrivée d'eau supposée : « à confirmer »). La hauteur n'est pas dessinée : toujours à vérifier sur place.
- Pièce : « Hauteur sous plafond » ; 2,40 m supposés (à confirmer) si elle n'est pas indiquée. Un point lumineux au
  plafond au-dessus d'un volume rappelle la règle des 2,25 m avec cette hauteur.

### Salle de bain : la pièce du plan prime sur le nom (2026-12-06)

- Un élément posé sur le plan dans une pièce tracée est jugé selon cette pièce : un interrupteur nommé « S.D bain »
  mais posé dans le hall n'est plus signalé, une lampe posée dans la salle de bain l'est même sans nom. Le nom ou
  l'emplacement ne sert que pour un élément posé hors de toute pièce tracée ; « Local avec baignoire ou douche »
  (oui / non) reste prioritaire.

### Contrôle : travaux, vérifications sur place et dossier séparés (2026-12-05)

- Les constats de l'onglet Contrôle et de la page « Contrôles » du dossier sont rangés en quatre groupes :
  « Travaux sur l'installation » (le schéma et le plan changent avec), « Vérifications et mesures sur place » (à
  noter dans les mesures, rien ne change dans le schéma), « Informations à compléter ou à confirmer » (longueurs,
  valeurs manquantes : sans travaux) et « Exigences documentaires ».

### Contrôle : quatre erreurs qui n'étaient pas signalées (2026-12-05)

- Éléments pas encore raccordés à un circuit : signalés (« Données à compléter », bloquant en neuf), une fois par
  groupe avec le nombre d'éléments. Absents de l'unifilaire, ils n'étaient ni numérotés ni contrôlés (RGIE 3.1.2.1 a).
- Salle de bain : les noms abrégés (« S.D BAINS », « S.D.B », « S. de bain ») sont reconnus.
- Salle de bain : chaque prise, et tout autre matériel non indiqué étanche (IP44+), demande une vérification sur place
  du volume. Une prise est interdite dans le volume 0. Dans le volume 1, elle n'est admise qu'en TBTS. Dans le
  volume 2, elle doit être derrière un différentiel à très haute sensibilité ou un transformateur de séparation
  ≤ 100 W. Le matériel des volumes 1 et 2 doit être au moins IPX4 (7.1.5, tableaux 7.3 et 5.4). Les volumes ne sont pas
  dessinés : ce n'est jamais une non-conformité établie.
- Plus d'appareils que de socles sous une prise (lave-linge et sèche-linge sur une prise simple) : signalé, jamais
  bloquant. C'est une exigence de cohérence de l'outil, pas du RGIE.

### Numérotation : appareil branché sur une prise (2026-12-05)

- Un appareil branché sur une prise prend le numéro de sa prise suivi d'un suffixe (prise A1, appareil A1-1, un
  2e appareil A1-2) au lieu d'un numéro de point à lui ; les points suivants ne sont plus décalés. Le RGIE (3.1.2.1)
  ne numérote que les points lumineux, socles de prise et unités de commande ; ce suffixe est un choix de Voltaplan.

### Appareil : champ « Nom » (2026-12-05)

- Un appareil (notamment « Autre ») se nomme dans les propriétés (ex. « Hotte ») : le nom devient son titre sur le
  plan, dans les listes et (abrégé) sur l'unifilaire. Le nom existait déjà (imports) mais ne se saisissait pas.

### Plan : pas de traits entre le tableau et les éléments (2026-12-05)

- Les traits vers les éléments reliés à la sélection ne partent plus du tableau (ni du compteur) : tous les
  circuits en partent, ils couvraient le plan. Les traits entre éléments (va-et-vient…) restent.

### Choix du circuit : nom des pièces, plus proches en tête, monophasé / triphasé (2026-12-05)

- Chaque disjoncteur proposé porte le nom des pièces qu'il alimente (« [C] Disjoncteur 16A — Garage - Chambre 2 »),
  ou son nom de circuit s'il en a un.
- Rangement : ceux qui alimentent déjà la même pièce en tête (mis en évidence au clic droit), puis du plus proche au
  plus loin sur le plan (« à 2,5 m »). Un emplacement qui nomme plusieurs pièces (« Garage - Chambre 2 ») compte pour
  chacune.
- Un disjoncteur triphasé pour un élément monophasé (ou l'inverse) passe en dernier, marqué « triphasé » ou
  « monophasé » ; nombre de pôles inconnu : rien n'est supposé. Rien n'est raccordé d'office.

### Prise, interrupteur, lampe : le circuit se choisit, la même pièce en tête (2026-12-05)

- Pour un élément de ligne (prise, interrupteur, point lumineux…), seul le circuit (disjoncteur) se choisit : le
  différentiel est montré, sans choix (il se change sur le disjoncteur ou le différentiel).
- Les circuits qui alimentent déjà un élément de la même pièce (emplacement, ou pièce du plan) sont proposés en
  tête, dans les propriétés (« Même pièce (Garage) ») et au clic droit (« — même pièce ») ; rien n'est raccordé
  d'office.

### Circuit d'un élément : choisi dans les propriétés et au clic droit (2026-12-05)

- Les propriétés d'une prise, d'un interrupteur, d'un point lumineux… montrent son circuit (« Circuit ») et
  permettent d'en choisir un autre dans la liste des disjoncteurs, aussi pour un élément pas encore raccordé : le
  disjoncteur n'est pas sur le plan, « Raccorder sous… » ne permettait pas de le choisir depuis le plan.
- Clic droit : « Raccorder au circuit… », pour un élément ou une sélection de plusieurs (une seule étape
  d'annulation). Un va-et-vient change de circuit en entier (interrupteurs et lampe).

### Différentiel d'un élément : vu et changé dans les propriétés et au clic droit (2026-12-05)

- Les propriétés d'un élément sous un tableau montrent le différentiel qui le protège, et « Sur le différentiel »
  permet d'en choisir un autre du même tableau (ou directement le tableau). Un circuit ne se partage pas entre deux
  différentiels : tout le circuit de l'élément change de différentiel, ce que le panneau indique.
- Clic droit (plan, unifilaire, arborescence) : « Mettre sur le différentiel… », pour un élément ou une sélection
  de plusieurs (leurs circuits passent ensemble sur le différentiel choisi, dans son groupe).

### Assistant de relevé : amont des différentiels acceptés, visible et corrigeable (2026-12-05)

- Chaque appareil accepté montre son amont, différentiels compris : un autre différentiel, ou la « ligne d'entrée
  du tableau ». « Corriger » permet de le changer sur place (ex. le 30 mA sous le 300 mA) ; l'appareil garde tout
  ce qu'il alimente, et le raccordement devient confirmé.

### Plan : rangement du va-et-vient aussi quand il n'est pas encore raccordé (2026-12-05)

- « Ranger automatiquement » et le rangement à la pose valent aussi pour un va-et-vient qui n'est pas encore
  raccordé à un circuit (éléments « non raccordés ») : il n'était pas proposé.
### Assistant de relevé : appareils acceptés corrigeables sur place, pôles à confirmer (2026-12-05)

- Les appareils acceptés restent listés, ouverts, avec leurs valeurs retenues (la liste repliée paraissait vide) ;
  « Corriger » les modifie sur place, sans quitter l'assistant.
- « Corriger » (avant ou après acceptation) propose aussi le nombre de pôles et le type de différentiel. La valeur
  d'après la référence est signalée dans la liste (« 2P (d'après la référence, à vérifier) ») mais jamais choisie
  d'office ; une fois choisie, la question correspondante n'est plus posée.
- « Qu'alimente le circuit ? » : les usages fréquents pour le calibre du circuit viennent en tête (ex. 32 A :
  cuisinière, taque…), d'après la pratique courante et non une règle du RGIE ; rien n'est choisi d'office.

### Palette : un pictogramme par type d'élément (2026-12-05)

- Les types d'appareil (chauffage électrique, chauffage à accumulation, boiler, chauffe-eau sans accumulation, four,
  pompe à chaleur…), d'éclairage, d'interrupteur, de détecteur, de sonnerie, de relais et d'élément « autre » ont
  chacun leur pictogramme dans la palette, sous l'élément de base (« Appareil : types »). Un clic l'ajoute avec ce
  type déjà choisi, dans l'unifilaire comme sur le plan ; la recherche les trouve par leur nom, dans les 4 langues.
### Plan : ordre du va-et-vient rangé à la pose (2026-12-05)

- Quand un élément d'un va-et-vient est posé sur le plan (ou raccordé avec « Raccorder sous… »), l'ordre du câblage
  est rangé d'après le plan : 1er interrupteur (le plus proche de l'élément posé en amont, sinon le premier
  actuel) → permutateurs de proche en proche → 2e interrupteur → lampe(s). L'unifilaire suit le même ordre. Pas le
  chemin exact des câbles. Rien n'est changé si un interrupteur n'est pas posé ou si le groupe n'est pas un
  va-et-vient (télérupteur, bouton-poussoir…). Un message le signale ; Ctrl+Z annule.
- Clic droit sur un élément d'un va-et-vient : « Ranger automatiquement », proposé seulement quand l'ordre du
  plan diffère de celui de l'arborescence (ex. après avoir déplacé un interrupteur).

### Plan : tout le groupe de commande mis en évidence (2026-12-05)

- Un clic sur n'importe quel élément d'un groupe de commande (ex. va-et-vient : les deux interrupteurs et la lampe)
  montre tout le groupe et ses traits, depuis la première commande, même quand la lampe et le 2e interrupteur sont
  tous deux raccordés sous le 1er. La mise en évidence de l'unifilaire et de l'arborescence suit la même règle.
### Assistant de relevé : amont d'un différentiel, relecture par l'IA à la demande (2026-12-05)

- « Corriger » d'un différentiel propose aussi son amont : un autre différentiel du tableau (ex. 30 mA sous le
  300 mA) ou la ligne d'entrée du tableau. Un différentiel encore à vérifier est grisé (à accepter d'abord). L'amont
  retenu est affiché sous chaque proposition.
- « Lire avec l'IA » sur une photo déjà lue avec le même calage : une fenêtre demande s'il faut relire (nouvel appel
  à l'IA, qui remplace la lecture précédente) ou reprendre la lecture précédente, sans nouvel appel.

### Assistant de relevé : différentiels sur une rangée à part, valeurs gardées visibles (2026-12-05)

- Différentiels sur une rangée à part (ex. rangée 1), disjoncteurs sur les rangées suivantes : une question par
  rangée « quel différentiel la protège ? », au choix parmi les différentiels du tableau (valeurs actuelles) ou
  aucun, au lieu de « aucun différentiel au-dessus du circuit … : est-ce exact ? » pour chaque circuit. Rien n'est
  deviné ; un circuit dont le différentiel a été choisi avec « Corriger » n'est pas déplacé.
- Une valeur donnée avec « Corriger » avant d'accepter (ex. sensibilité d'un différentiel) règle la question qui la
  demandait ; une valeur déjà remplie dans les propriétés n'est plus demandée.
- Les appareils déjà acceptés restent listés avec leurs valeurs retenues et leur différentiel amont (« Déjà
  acceptés »), avec un lien vers leurs propriétés pour les corriger.
- Accepter un appareil accepte aussi sa position sur le rail ; une position seule montre l'appareil et ses valeurs,
  et peut être corrigée (rangée, module).
- Plus de liste vide sous « Accepter ce qui est sûr ».

### Plan : liaisons de l'élément sélectionné (2026-12-05)

- Sur le plan, l'élément sélectionné est relié par un trait pointillé aux éléments posés de son amont et de son
  aval (ex. va-et-vient : 1er interrupteur → 2e interrupteur → lampe) ; les autres symboles sont estompés. La mise en
  évidence vaut aussi pour les éléments pas encore raccordés à un circuit.

### Assistant de relevé : valeurs lues visibles sur chaque proposition (2026-12-05)

- Chaque différentiel ou disjoncteur proposé montre sur sa ligne ce qui a été lu (pôles, calibre, courbe,
  sensibilité, type, référence, étiquette, lettre), sans devoir cliquer sur « Corriger ». Une valeur attendue mais
  illisible est marquée « ? », avec la valeur d'après la référence quand l'IA en donne une.
- Même liste sous « Accepter ce qui est sûr », pour voir ce qui sera accepté d'un coup.

### Assistant de relevé : caractéristiques d'après la marque et la référence (2026-12-05)

- Lecture de la photo du tableau par l'IA : en plus de ce qui est écrit sur l'appareil, l'IA donne à part ce que le
  catalogue du fabricant indique pour la marque et la référence lues (pôles, calibre, courbe, sensibilité, type de
  différentiel), seulement pour ce qui n'est pas lisible et pour une référence qu'elle connaît avec certitude.
- Ces valeurs ne sont jamais proposées ni appliquées d'office : elles apparaissent comme réponse à choisir dans la
  question de l'assistant, marquées « d'après la référence …, à vérifier ». Une valeur lue sur l'appareil l'emporte
  toujours. Pôles et type de différentiel ne sont demandés que si la référence en dit quelque chose.
- Nouvelle version de la consigne : une photo déjà lue par l'IA est relue (nouvel appel) au prochain « Lire ».

### Assistant de relevé : photo du tableau lue mais « 0 appareils lus » (2026-12-05)

- Une photo du tableau aussi gardée comme document (seconde photo, ou même fichier joint deux fois) était lue, mais
  la lecture était rangée sous ce document et le brouillon l'ignorait : « 0 appareils lus ». Elle devient la photo
  lue du tableau. Dans un projet déjà touché, relancer la lecture suffit : la lecture déjà faite est reprise, sans
  nouvel appel à l'IA.
- Un fichier déjà joint au projet (même contenu) n'est plus ajouté une seconde fois ; le message le signale.

### Actions d'un élément au clic droit (2026-12-05)

- Monter, descendre, dupliquer, « Raccorder sous… », supprimer et voir l'élément dans l'autre vue (ou le placer sur
  le plan) passent du panneau des propriétés au menu du clic droit (appui long au doigt) sur le plan, l'unifilaire et
  l'arborescence. Dans l'arborescence, la touche Menu ou Maj+F10 l'ouvre aussi au clavier.
- Le menu ne propose que ce qui est possible : pas de « Monter » pour le premier élément, ni de « Dupliquer » pour un
  élément non raccordé. Le panneau des propriétés garde « Protection en série » et « Placer sur le plan », et
  rappelle où sont passées les autres actions.

### Raccorder un élément existant sous un autre (2026-12-04)

- Nouveau bouton « Raccorder sous… » dans les propriétés d'un élément : cliquer ensuite sur l'élément du dessus, sur
  le plan, dans l'unifilaire ou dans l'arborescence. L'élément passe dessous avec tout ce qui en dépend ; il garde sa
  place sur le plan et ses propriétés. Exemple du va-et-vient : le 2e interrupteur sous le 1er, la lampe sous le 2e,
  puis le 1er sous le circuit (il va sur le câble du circuit, créé au besoin).
- Une cible impossible (lampe sous une prise, élément sous ce qui en dépend) est refusée avec un message, et l'on peut
  cliquer sur un autre élément. Échap, « Annuler » ou un clic dans le vide abandonnent ; Ctrl+Z revient en arrière.

### Tracer les murs : porte au bout d'un mur, fenêtres voisines, cloison gardée où elle est dessinée (2026-12-04)

- Une porte lue au bout d'un mur qui s'arrête juste avant elle : le mur est prolongé jusqu'au mur voisin et la porte
  posée (porte de la chambre 1 qui manquait).
- Deux fenêtres séparées par plus de 40 cm de mur plein restent deux fenêtres, même si l'IA en lit une un peu large.
- Une cloison que les cotes déplaceraient sur du papier blanc, alors que l'image la montre ailleurs, reste à sa place
  vue (cote mal lue ou rattachée au mauvais mur).

### Tracer les murs : fenêtres sur une photo inégalement éclairée, bouts de mur, sens des portes (2026-12-04)

- Les ouvertures des façades sont cherchées en comparant le mur au papier juste à côté, et non plus à un seuil
  commun à toute la façade : sur une photo plus claire d'un côté, du mur hachuré bien éclairé ne passe plus pour une
  fenêtre. Un trait de coupe qui traverse une fenêtre ne la coupe plus en deux morceaux trop courts.
- Un bout de cloison qui dépasse de moins de 70 cm d'un mur sans rien toucher (boisseau, conduit) est coupé au mur.
- Sens des portes : l'IA donne pour chaque porte la charnière et la pièce où s'ouvre le battant ; la porte est posée
  dans ce sens. Une porte de façade dont le sens n'est pas lu s'ouvre vers l'intérieur.
- Lecture par l'IA : une ouverture de façade dessinée avec un battant est une porte, pas une fenêtre ; un mur n'est
  donné que là où il est dessiné (pas en travers d'un passage ouvert).

### Tracer les murs : barre de chargement (2026-12-04)

- Pendant le tracé, une barre en bas du plan montre l'étape en cours (préparation, lecture du plan par l'IA, détection
  des murs sur l'image) et les secondes écoulées : la lecture par l'IA peut prendre une minute.

### Tracer les murs : cloisons fines, meubles écartés, portes et porte de garage (2026-12-04)

- Avec l'IA autorisée pour le plan, la même lecture que les cotes donne aussi les murs intérieurs, les portes
  intérieures et le type des ouvertures des façades. Les cloisons fines (deux traits, hachures légères) sont cherchées
  sur l'image ; ne sont gardés que les traits qui correspondent à un mur lu par l'IA : lit, placard, baignoire, plan de
  travail, chaises et textes sont écartés. Les morceaux d'une même cloison sont réunis ; les portes intérieures viennent
  de l'IA, pas des vides entre deux traits. Un mur que l'image ne montre pas est ajouté à la place lue, à vérifier.
- Façades : une fenêtre coupée par un montant est une seule ouverture ; l'IA donne le type (porte d'entrée,
  porte-fenêtre, baie coulissante, porte de garage), et une ouverture qu'elle voit sans que l'image la montre est
  ajoutée.
- Sans IA : un trait seul, même épais (lit, placard), n'est plus pris pour un mur ; les cloisons en double trait sont
  cherchées aussi.

### Fenêtres de l'appli à la place de celles du navigateur (2026-12-04)

- Les questions, confirmations et messages (dimensions du redressement, échelle, nom d'une pièce ou d'une page,
  remplacement des murs, projet non enregistré, écrasement d'un fichier…) s'ouvrent dans une fenêtre de l'appli et non
  plus dans celle du navigateur, bloquée ou mal affichée dans certains navigateurs intégrés, applications installées,
  iPhone et Android. Entrée valide, Échap annule ; boutons assez grands pour le doigt.

### Tracer les murs : cotes lues par l'IA (2026-12-04)

- Si l'IA est activée et autorisée pour le plan, « Tracer les murs » lui fait lire les cotes du plan. Leur valeur
  (pas leur position sur la photo) place les cloisons depuis la face intérieure des façades, cote après cote.
- Épaisseur des murs tirée des cotes : une chaîne de cotes d'une façade à l'autre donne largeur hors tout = 2 × mur
  extérieur + cotes + cloisons traversées. Si les cotes ne suffisent pas, valeurs habituelles retenues et signalées à
  vérifier : 30 cm à l'extérieur, 10 cm pour les cloisons. L'unité du plan (mm, cm ou m) est déduite des longueurs.
- Un trait relié à une cote est un mur ; un trait sans cote qui ne touche aucun mur (rangée de chaises, table) est
  écarté. Sans IA, le tracé reste celui de l'image seule.

### Tracer les murs : façades d'après le contour cliqué, murs hachurés (2026-12-04)

- Les coins cliqués pour « Redresser (coins du bâtiment) » sont gardés avec le fond du plan (champ facultatif
  `outline` de l'image ; absent dans les anciens fichiers, rien à convertir). Ils suivent « Mettre à l'échelle » et
  « Aligner le fond ».
- « Tracer les murs » pose les façades sur ce contour, garage en L compris, et ne cherche les cloisons qu'à
  l'intérieur : plus de murs devinés dans les cotes, le jardin ou le cartouche.
- Les murs dessinés hachurés (ou en pointillé serré) sont reconnus : la recherche se fait sur la densité de trait, pas
  seulement sur les aplats noirs. Les petits traits isolés (meubles, textes) sont écartés.
- Limites connues : des meubles dessinés en traits épais (rangée de chaises) peuvent encore donner un bout de mur, et
  une cloison fine peut manquer ; les murs tracés restent à vérifier et se corrigent à la main.

### Plan redressé sans rogner, disjoncteur de branchement lu sur la photo (2026-12-04)

- « Redresser » : on clique tous les coins extérieurs du bâtiment dans l'ordre du tour (4 pour un rectangle, 6 pour
  un L…) puis on reclique le premier. Les façades extrêmes sont prolongées jusqu'aux coins hors tout, même ceux qui
  n'existent pas (maison avec garage en L). Toute la photo est gardée : rien n'est rogné. Les dimensions hors tout se
  lisent sur les cotes du plan : « 10 x 14 » (mètres) ou « 1000 x 1400 » (centimètres) ; plus de valeur d'exemple
  acceptée par mégarde. Laissées vides, le plan est redressé à ses proportions, puis « Mettre à l'échelle » est
  proposé.
- Le bouton s'appelle désormais « Redresser (coins du bâtiment) » ; guide et FAQ du site mis à jour (4 langues).
- Photo du compteur : le calibre du disjoncteur de branchement, s'il est sur la photo, est lu (lecture locale ; l'IA
  seulement si elle est configurée) et pré-remplit le courant du branchement, à vérifier. Un seul calibre normalisé lu
  en dehors du courant du compteur, sinon rien n'est proposé.
- Photo du tableau lue sans IA : la lecture n'échoue plus à la fin avec « Erreur de l'IA : Failed to fetch ». La photo
  était relue par une adresse que la politique de sécurité de la page bloque ; même correction pour « Lire les noms de
  pièces ». Une lecture locale qui échoue n'est plus présentée comme une erreur de l'IA, et un cache du navigateur
  plein n'empêche plus de télécharger le moteur de lecture.

### Nouveau projet : documents joints, prise de terre d'un relevé (2026-12-04)

- Nouvelle étape « Documents », juste après le type d'installation, dans « Nouveau projet » et « Nouveau relevé » :
  on y dépose (ou choisit) des photos, des PDF ou un plan DXF, et on dit ce qu'est chaque fichier : plan du bâtiment,
  photo du tableau, photo du compteur, ancien schéma, autre. Le plan devient le fond du plan (nouvelle page s'il y en a plusieurs), la photo du tableau est
  posée sur le tableau principal, prête à caler avant « Lire avec l'IA » ; les autres sont gardés avec le dossier et
  s'ouvrent depuis l'assistant de relevé, qui permet aussi d'en joindre d'autres. Un fichier ne change aucune valeur de
  l'installation.
- La photo du compteur est lue sur place (lecture locale ; l'IA seulement si elle est configurée pour cet usage) : le
  réseau lu pré-remplit l'étape « Alimentation », qui vient après, et reste modifiable. Le courant imprimé sur le
  compteur n'est pas repris : ce n'est pas le calibre du disjoncteur de branchement.
- Nouveau relevé : la prise de terre est demandée (inconnue, présente ou absente). « Présente » ajoute la barrette et la
  prise de terre au tableau principal ; « absente » est retenue comme constat ; sans réponse, elle reste inconnue, comme
  avant (rien n'est supposé dans un relevé).

### Réorganisation : circuits déplacés et nombre de 30 mA montrés (2026-12-04)

- Un circuit gardé tel quel mais passé sous un autre 30 mA ou sur une autre phase est marqué « déplacé » (il était
  dit « inchangé » alors que la note annonçait un 30 mA ajouté) ; le résumé avant / après compte les 30 mA du tableau.

### Sélection multiple : propriétés communes ; ajout sur la ligne d'un disjoncteur (2026-12-04)

- Plusieurs éléments sélectionnés (unifilaire, tableau, plan) : le panneau des propriétés montre leurs propriétés
  communes. Valeur identique partout : elle est affichée ; sinon le champ est vide (« Valeurs différentes ») et
  l'info-bulle donne chaque valeur avec le nombre d'éléments qui l'ont. Une modification s'applique à tous, en une étape
  d'annulation. La lettre imposée et le code EAN restent propres à chaque élément.
- « Ajouter » sur un disjoncteur propose aussi les éléments de ligne (prise, point lumineux, interrupteur, appareil…) :
  ils vont sur le câble du circuit, créé s'il n'y en a pas encore.

### Changement de réseau, phases, réserve sur les 30 mA (2026-12-04)

- Changer le réseau d'alimentation (onglet Projet, ou arrivée de ligne dans l'unifilaire) ouvre une fenêtre qui propose
  ce qui peut suivre, appliqué en une étape d'annulation, ou « Changer seulement le réseau » :
  - interrupteur général en 4P (3N × 400 V), 3P (3 × 230 V) ou 2P (2 × 230 V) ;
  - triphasé : 30 mA et circuits répartis sur les trois phases, avec au besoin un 30 mA de plus pour qu'aucune phase
    ne reste vide ; monophasé : phases retirées, différentiels tétrapolaires repassés en 2P ;
  - 3 × 230 V : disjoncteurs 1P+N ou 1P en 2P (pas de neutre) ;
  - éléments qui ne conviennent plus signalés, jamais modifiés d'office (circuit triphasé en monophasé, 3P+N sans
    neutre…). Les parties relevées d'une installation existante ne sont pas modifiées.
- Réserve d'évolution : 0, 1 ou 2 places libres à garder par 30 mA (sur 8), au changement de réseau et dans
  « Réorganiser les circuits » (1 par défaut ; choix de l'utilisateur, pas une exigence du RGIE). Des 30 mA sont ajoutés
  et des circuits y passent, seulement si le coffret (rangées × modules de l'onglet Tableau) a la place ; sinon c'est
  signalé.
- Éléments créés (équipement d'une pièce, réorganisation, ajout à la main) : un disjoncteur reprend les pôles, la
  courbe et le pouvoir de coupure des autres disjoncteurs du tableau (à défaut : pôles selon le réseau, courbe C,
  3 kA) ; un nouveau 30 mA reprend l'intensité, les pôles et le type des autres (à défaut 40 A, 2P, type A) ; un câble
  est en cuivre, en alternatif (continu en aval d'un panneau, d'un onduleur ou d'une batterie), avec le nombre de
  conducteurs des pôles de sa protection (3, 4 en 3P, 5 en 3P+N ou 4P) et la section de son calibre : la plus petite
  du tableau 4.11 (RGIE 4.4.1.4) qui l'admet, au moins 2,5 mm² (5.2.1.2), 1,5 mm² pour un circuit sans socle de
  prise. Pôles ou calibre changés : le câble qui en part suit, sauf si sa valeur a été changée à la main. Rien n'est
  proposé dans un relevé d'installation existante.
- Propriétés d'une protection : la sensibilité, le type et le « S » d'un différentiel ne s'affichent plus pour un
  disjoncteur ou un fusible, ni la courbe et le pouvoir de coupure pour un différentiel (sauf valeur déjà saisie).
- Tableau : un disjoncteur 1P+N occupe 2 modules en gamme standard (1 en gamme compacte, ou la largeur précisée sur
  l'appareil).
- Répartition des phases : sans puissances connues, un groupe sous un 30 mA pèse son nombre de circuits (un 30 mA de 7
  circuits n'est plus compté comme un de 4), et un groupe garde sa phase à charge égale (L3 ne devient plus L2 sans
  raison).

### Sélection multiple : plan, unifilaire et tableau (2026-12-03)

- Ctrl (Cmd) ou Maj + clic ajoute un élément à la sélection ou l'en retire ; Ctrl ou Maj + glisser depuis une zone vide
  trace un cadre de sélection ; Échap ou un clic simple ailleurs désélectionne.
- Plan : symboles, murs, ouvertures, textes, meubles et images (pas les pièces ni le fond de plan). Glisser un élément
  sélectionné déplace tout le groupe (un mur raccordé garde son raccord, une porte suit son mur) ; pivoter de 90°
  autour du centre du groupe, copier, couper, coller, retirer du plan ou supprimer, chaque fois en une étape
  d'annulation (Suppr, Ctrl+C/X/V, clic droit, panneau « N éléments sélectionnés »).
- Unifilaire et tableau : même sélection dans les deux vues ; le panneau des propriétés liste le groupe, avec
  « Supprimer » (Suppr), « Retirer du tableau » et « Tout désélectionner ». Dans le tableau, glisser un appareil
  sélectionné pose tout le groupe d'un bloc, dans son ordre, à l'emplacement visé (ou le rend à la réserve).

### Unifilaire : nettoyage et réorganisation des circuits, chute de tension (2026-12-03)

- Réorganisation, retour d'usage : sans tableau posé sur le plan, chaque pièce recevait son circuit (10 → 31). Le
  découpage vise maintenant d'abord le moins de circuits possible, parcourt les pièces une par une et ne partage une
  pièce entre deux circuits que si elle ne tient pas dans un seul ; points comptés comme le RGIE (5.3.5.2 b).
- « Réorganiser les circuits… » demande d'abord de poser le tableau sur le plan (bouton « Placer sur le plan ») : sans
  lui, trajets, longueurs et chutes de tension n'ont pas de départ.
- Un tableau rangé par « Mettre à jour » dans la colonne « à placer » (hors des murs) n'est plus pris pour un tableau
  posé : ni par la réorganisation, ni par l'estimation des longueurs (trajets trop longs, chutes de tension signalées à
  tort).
- « Mettre à jour » ne pose plus les groupes « 30 mA » (différentiel et ses circuits dans le tableau) sur le plan : ce ne
  sont pas des éléments du plan ; ceux déjà posés sont retirés, et ils ne sont plus proposés « à placer ».
- Équiper la pièce : la prise d'un appareil est posée contre son meuble, l'appareil sur le meuble (lave-linge et
  sèche-linge chacun sur le sien, réfrigérateur, lave-vaisselle sous le plan de travail) ; sans meuble, l'appareil reste
  à côté de sa prise. Deux lave-linge/sèche-linge dans le mobilier type de la buanderie.
- Tableau : option « Gamme compacte » (selon la marque) : disjoncteur bipolaire sur 1 module, tri- ou tétrapolaire sur
  2 au lieu de 3 ou 4. Par défaut, disjoncteur monophasé 1 module, différentiel monophasé 2 ; une largeur saisie sur
  l'appareil reste prioritaire, différentiels inchangés.

- Supprimer le dernier point d'un circuit retire aussi son disjoncteur et son câble (même étape d'annulation ; relevé
  existant intact). Équiper une pièce réutilise un disjoncteur resté vide du même nom au lieu d'en créer un doublon.
- « Réorganiser les circuits… » : proposition d'après le plan, montrée avant / après puis appliquée en une étape.
  Trajet le plus court depuis le tableau, au plus 8 points par circuit de prises (5.3.5.2 b), chute de tension sous la
  limite du contrôle (IEC 60364-5-52 annexe G ; éclairage seulement sur demande), coupure de préférence entre deux
  pièces, prises d'un local humide à part, appareil à circuit dédié sur le sien (5.2.1.2), nouveaux circuits sous un
  30 mA qui en protège moins de 8 (4.2.4.3 b), disjoncteurs repris ou retirés, circuits renommés d'après leurs pièces.
  Réseau triphasé : phases attribuées sur les puissances connues, les inconnues réparties en nombre. Heuristique de
  Voltaplan, pas une optimisation exacte ; points non posés, circuits complexes et relevés laissés tels quels.
- Équiper la pièce : la chute de tension estimée d'après le plan est montrée pour chaque circuit ; un circuit existant
  qui dépasserait sa limite n'est plus proposé.
- Longueur estimée : le trajet part du tableau posé sur le plan, plus du groupe « 30 mA » (sans place à lui) d'où
  elle était comptée depuis le premier point, donc trop courte.

### Plan et unifilaire : copier/coller, ajout automatique, équipement des pièces (2026-12-03)

- Plan : copier, couper, coller et supprimer au clic droit et avec Ctrl+C, Ctrl+X, Ctrl+V ; coins d'une pièce
  sélectionnée déplaçables ; emplacement « Automatique » à l'ajout (circuit de l'élément de même sorte le plus proche,
  à côté de lui ; circuit de prises déjà à 8 socles écarté, 5.3.5.2 b).
- Unifilaire : « Retirer les circuits vides » (disjoncteurs sans rien d'alimenté ; relevé existant intact).
- Équiper la pièce : hall selon ses portes (va-et-vient seulement entre portes éloignées) et sa longueur ; points hors
  des ouvertures ; interrupteur côté passage d'une baie coulissante ; salle de bain avec lavabo et WC ; liste des
  meubles au choix ; appareils habituellement uniques déjà présents plus cochés d'office. Suggestions de Voltaplan.
- Nouveau projet vierge d'installation neuve : barrette et prise de terre prévues au tableau principal.

### Plan : pièces, retours d'usage (2026-12-03)

- Clic droit sur le plan : « Définir la pièce ici », ouvrir la pièce déjà définie, ou commencer le tracé de son
  contour à partir de ce point. Un second clic dans une pièce existante l'ouvre au lieu de la recréer.
- Espace ouvert : le contour d'une pièce déjà définie sépare aussi (salle à manger trouvée à côté du salon) ; prises,
  interrupteurs et meubles seulement sur les vrais murs, jamais sur une limite tracée.
- Chambre de moins de 9 m² (ou trop étroite pour un lit double) : lit simple. Seuil choisi par Voltaplan.
- La pièce retient ce que « Équiper la pièce » lui a ajouté (champ facultatif `equipment` de la pièce) : le bouton
  devient « Enregistrer », grisé tant que rien n'a changé ; décocher retire l'élément s'il est encore dans la pièce.
  Supprimer la pièce retire aussi ce qu'elle a reçu et qui y est encore (une seule étape d'annulation).

### Plan : pièces, équipement type et raccordement dans l'unifilaire (2026-12-02)

- Outil « Pièce » : clic dans une zone fermée par des murs (contour intérieur trouvé automatiquement), ou contour
  tracé point par point pour un espace ouvert ; nom, type, local avec baignoire ou douche, surface. Nouveau champ
  facultatif `rooms` des pages du plan (anciens fichiers inchangés).
- « Équiper la pièce » suit le vrai contour (pièce en L) ; prises doubles selon le périmètre.
- Raccordement proposé pour chaque élément, à relire avant d'ajouter : circuits dédiés (5.2.1.2), 8 socles au plus par
  circuit (5.3.5.2 b), 30 mA et 8 circuits par 30 mA, 30 mA en amont du tableau compris (4.2.4.3 b). Un choix qui s'en
  écarte donne un avertissement, sans empêcher l'ajout. Un disjoncteur différentiel ne reçoit jamais de nouveau
  circuit ; en local humide, un circuit n'est repris que si ses points sont dans le contour de la pièce.
- Nouveau circuit d'éclairage ou de prises : section minimale (2,5 mm² avec un socle, sinon 1,5 mm²) et calibre du
  tableau 4.11 seulement. Circuit dédié : section et calibre laissés vides (ils dépendent de la puissance de
  l'appareil). Installation existante : rien de raccordé par défaut.

### Moteur réglementaire : corrections issues de l'audit, contre-audit et validation externe (2026-11-27)

- Contre-audit indépendant des articles : 213 affirmations citant le RGIE relues contre la section citée (167
  soutenues, 46 partielles corrigées, aucune contraire) ; 42 corrections P0/P1 du premier audit revues.
- Moteur : calibre maximal selon le tableau 4.11 du RGIE (fusible et disjoncteur) ; type A exigé pour tout différentiel
  domestique ; différentiel de tête d'au moins 40 A (nouvelle règle, dérogations 8.2.1 / 8.2.2) ; circuits mixtes
  (appareils fixes comptés dans les 8 points) ; circuits dédiés selon 5.2.1.2 (seuil de 2 600 W) ; terre « inférieure
  à 100 Ω » ; équivalence VFVB retirée. Interprétations incertaines non bloquantes (temps de déclenchement,
  disjoncteur différentiel 1P+N en 3 × 230 V). Des projets existants peuvent recevoir de nouveaux constats, notamment
  les tableaux à fusibles.
- Contrôle CI de cohérence moteur ↔ articles, règles sans test et références du catalogue.
- Documents : `docs/audit/MOTEUR-CORRECTIONS-2026.md`, `CONTRE-AUDIT-RGIE-2026.md`, `VALIDATION-EXTERNE-RGIE.md`,
  `TRACABILITE-RGIE-2026.md`, `RISQUES-RESIDUELS-2026.md`, ADR-0009 (proposé) et
  `docs/architecture/source-verite-reglementaire.md`.

### Apprendre : audit réglementaire et technique complet (2026-11-27)

- Les 54 articles, 58 schémas, 12 exercices, le simulateur, le lexique et l'encadré commun relus affirmation par
  affirmation contre le RGIE, Livre 1, version 07 : 1 739 affirmations vérifiées, anomalies P0 1, P1 41, P2 136, P3 142
  dans les articles (lexique : P2 11, P3 28), presque toutes corrigées. Rapport : `docs/audit/APPRENDRE-RGIE-AUDIT-2026.md`.
- Corrections majeures : tableau 4.11 du RGIE (section → calibre, fusible et disjoncteur), 2,5 mm² en règle générale,
  circuits dédiés obligatoires, type A obligatoire, le 30 mA n'est pas une garantie, bleu réservé au neutre, séparation
  TBTS, consignation (empêcher la remise sous tension) dans toutes les procédures, symbole du point lumineux.
- Simulateur : bleu hors neutre et contact de télérupteur ou de détecteur sur le neutre refusés.
- 10 anomalies du moteur réglementaire de l'application documentées avec corrections et tests proposés (non modifié).

### Apprendre : précisions réglementaires (2026-11-27)

Vérifiées dans le texte officiel du RGIE, Livre 1, version 07 (15/09/2026), à la suite d'une relecture externe :
- contrôle par un organisme agréé : installation neuve, ou modification / extension **importante** (6.4.7.3 ; ex. ajout
  d'un circuit), et non toute modification ; visites tous les 25 ans (6.5.2) ; vente d'une ancienne installation (8.4.2) ;
- prises sans contact de terre : dérogation pour les installations d'avant le 1/10/1981 sous 30 mA (8.2.1) ; broche
  de terre non raccordée toujours interdite ;
- différentiels : la sélectivité 300 mA / 30 mA n'est pas garantie lors d'une fuite franche ; appareils fixes
  dispensés du 30 mA ; règles au-delà de 30 Ω (deux 30 mA, 16 prises chacun, 100 mA) ; terre < 100 Ω exigée.

### Apprendre l'électricité : cours, exercices de câblage et lexique (2026-11-27)

- Nouvelle section du site `apprendre/` (en français) : 54 articles en 8 rubriques (bases, câbles, protections,
  contrôles et pannes, câblages, volets et ouvrants, domotique, tableau et schémas) et un lexique de 152 mots.
- 12 exercices de câblage interactifs (simple et double allumage, va-et-vient, inverseur, télérupteur, détecteur,
  prises, volet, ouvrant motorisé…) : fils de couleur, commandes manœuvrables, vérification par simulation (court-
  circuit, interrupteur sur le neutre, terre, couleurs, moteur alimenté dans les deux sens) ; toute solution juste est
  acceptée. Sous chaque exercice, le schéma unifilaire dessiné par le moteur de Voltaplan.
- Pages produites par `npm run learn:build` à partir de `learn/` ; `npm run learn:check` refuse toute référence au
  RGIE non vérifiée dans le texte officiel. Tests `test/learn.test.ts` ; documentation `docs/apprendre.md`.
- Lien « Apprendre » dans le menu et le pied des pages françaises, encart sur l'accueil.
- Illustrations : 58 schémas explicatifs dessinés en SVG dans les articles (câblages en couleurs, principes, graphiques,
  arbres de dépannage), adaptés au thème clair et sombre, avec description pour les lecteurs d'écran ; le validateur
  vérifie leur format (couleurs par classes, accessibilité).

### Référencement du site, lot 1 : bases techniques (2026-11-27)

- Plus de redirection automatique de l'accueil selon la langue du navigateur (les moteurs voyaient l'accueil
  français redirigé) : un bandeau propose la version dans la langue du navigateur, refermable, choix mémorisé.
- Titres d'accueil descriptifs dans les 4 langues, descriptions de 160 caractères au plus, un H1 sur chaque page
  (guide compris), titres de section de l'accueil lisibles par les lecteurs d'écran.
- Adresse canonique, Open Graph sur toutes les pages ; données structurées `SoftwareApplication` (gratuite,
  licence, langues) sur les accueils, sans note ni avis.
- `robots.txt` (tout autorisé), `sitemap.xml` produit à la publication avec les versions linguistiques et la date
  de dernière modification de chaque page, page 404 en 4 langues. Application : adresse canonique et `noscript`.
- Test `test/site.test.ts` (titres, descriptions, H1, canonical, hreflang réciproques, plan du site, liens et
  ancres) ; la CI tourne aussi quand seul le site change.
- README : aucun installateur de bureau n'est encore publié (la version web s'installe depuis le navigateur).

### FAQ et guide plus faciles à parcourir (2026-11-27)

- FAQ : questions repliées (un clic ouvre la réponse), tuiles des groupes, « questions les plus utiles », bouton
  « Tout ouvrir », lien vers une question qui l'ouvre et se copie, « Vous n'avez pas trouvé ? » vers le guide.
- Recherche dans le guide et la FAQ (même langue, sans service extérieur) : chaque page cherche aussi dans l'autre,
  accents ignorés, extraits surlignés ; « / » place le curseur dans la recherche ; `?q=` dans l'adresse.
- Barre du site : la langue se choisit dans un menu déroulant (🌐 FR ▾ : Français, Nederlands, English, Deutsch),
  qui fonctionne sans JavaScript ; liens du menu centrés verticalement.
- Champ de recherche plus discret : loupe, bordure accent et halo léger au focus (au lieu d'un double contour) ;
  dans le sommaire du guide, texte court « Chercher… » et halo non coupé.
- Guide sur téléphone : sommaire replié sous « Sommaire » ; un tableau large défile dans son cadre au lieu
  d'élargir toute la page (la page débordait en largeur).

### Traductions complètes, documentation et FAQ (2026-11-27)

- Allemand complet : toutes les clés de l'interface (environ 1 380) traduites ; le test des traductions exige
  désormais les mêmes clés en français, néerlandais, anglais et allemand.
- Messages d'import et d'ouverture (Condui, Draadwijs, PlanElec, Volter, Trikker, dossier PDF, fichier inconnu,
  archive) traduits dans les quatre langues au lieu d'être écrits en français dans le code (clés `imp.*`,
  erreur `I18nError`). Les avertissements composés de plusieurs morceaux sont devenus des avertissements séparés.
- Site : pages en allemand (accueil, guide, confidentialité, conditions ; la version française fait foi pour les
  textes juridiques), nouvelle page « Questions fréquentes » en quatre langues, guides alignés sur l'application
  (un seul Importer, longueur des câbles, IA, statuts du contrôle, mentions du dossier imprimé).
- FAQ : groupe « Utiliser l'application » (15 questions pas à pas, liées au guide).
- Confidentialité (site, quatre langues) : l'IA peut aussi recevoir la photo d'une plaque de compteur ou d'un plan,
  seulement pour les usages cochés ; lecture locale des photos et imports sans envoi.
- Documentation (README, CONTRIBUTING, PRIVACY, docs/) alignée sur le code.
- Pied de page de l'application en allemand : liens vers les pages allemandes.

### Un seul « Importer » (2026-11-26)

- Menu Fichier et accueil : un seul « Importer d'un autre logiciel… » au lieu d'une entrée par logiciel. La source
  est reconnue d'après le contenu, quelle que soit l'extension : signature (PDF, archive, XML Trikker,
  Eendraadschema), manifeste Condui dans l'archive, structure du JSON (PlanElec, Volter, Draadwijs, sinon projet
  Voltaplan) ; l'extension ne sert qu'en repli. Format inconnu : message qui liste les formats reconnus.
- Fichier non reconnu, test léger (sommaire et début du fichier seulement) : une archive .zip quelconque est
  ouverte et le fichier de schéma qu'elle contient est importé (au plus 6 fichiers essayés) ; un JSON ou XML
  inconnu qui contient des mots d'une installation électrique (FR, NL, EN, DE) est signalé « schéma d'un logiciel
  non reconnu », sinon « pas un fichier de schéma électrique ». Un PDF sans texte, ou dont les 3 premières pages ne
  parlent pas d'électricité, est refusé avant la lecture complète (tracés compris).
- Application de bureau : les fichiers Volter, Draadwijs, Condui (.zip) et PDF n'étaient pas autorisés à
  l'ouverture (liste d'extensions côté Rust incomplète) ; corrigé.

### Longueur des câbles estimée d'après le plan (2026-11-26)

- « Mettre à jour » et le bouton « Estimer les longueurs » (onglet Matériel) estiment la longueur de chaque câble
  d'après le plan de position : du tableau aux points dans l'ordre du schéma, à angles droits, avec montées, descentes,
  changement d'étage et 10 % de marge. Utilisée par le calcul de la chute de tension et la liste du matériel (« ≈ »).
- Montée et descente selon la hauteur de pose : interrupteur et bouton-poussoir à hauteur de main (1,10 m) alimentés
  par le plafond, interrupteur à tirette en haut (2,30 m), prise basse (0,25 m) par le bas, applique à 1,90 m.
- Tracés de câbles Condui repris (de point à point par les points de passage) : dessinés en pointillé sur le plan et
  suivis par l'estimation au lieu du trajet à angles droits ; le départ du tableau, que Condui ne trace pas, reste
  estimé. Les exports PlanElec fournis ne contiennent pas de tracés (et leurs points n'ont pas de circuits).
- Import sans tracés (PDF, Trikker, Volter, Draadwijs, PlanElec, Eendraadschema, circuits non tracés de Condui) :
  tracés créés d'après l'unifilaire, du tableau au premier point puis de point en point dans l'ordre du schéma, à
  angles droits ; dessinés plus pâles et signalés « à ajuster ».
- Longueur marquée « estimée » ; une longueur saisie n'est jamais remplacée, et la saisir enlève la marque.
- Le RGIE n'exige la longueur des canalisations que pour une installation non domestique (3.1.2.2 b) ; en domestique
  (3.1.2.2 a), type, section, nombre de conducteurs et mode de pose suffisent.

### Reprendre le dossier PDF d'un autre logiciel (2026-11-26)

- Menu Fichier : un dossier PDF (Volter, Condui, Draadwijs, Amperio…) est lu dans le navigateur, sans envoi ni IA :
  tableau des circuits (repère, nom, protection, câble, différentiel, nombre de points), en français,
  néerlandais, anglais ou allemand ; sous-tableaux ; points comptés par leurs repères (A1, A2…) et typés d'après le
  nom du circuit ; réseau et code EAN.
- Plans : chaque page de plan du PDF (« Plan de position – Rez », « Plan · Toiture », « Plan de situation »…) devient
  une page avec le plan en fond de plan, à l'échelle quand elle est écrite (« 1:75 »), sinon à mettre à l'échelle ;
  chaque point est posé à côté de son repère (A1, A2…), par tableau quand la page en nomme un.
- Murs, portes (sens d'ouverture et charnière) et fenêtres lus dans le DESSIN du PDF, sans IA : traits épais
  (Draadwijs, Amperio), surfaces de murs (Condui), ouvertures « effacées » en blanc ou trous dans le mur, battant
  reconnu à son arc. Échelle estimée d'après les portes (85 cm) quand le plan ne l'indique pas.
- Une lampe et son interrupteur portent souvent le même repère : la lampe prend celui qui est le plus loin des murs,
  une prise ou un interrupteur celui qui est contre un mur.
- Mettre à l'échelle un plan repris d'un PDF agit sur toute la page (fond, murs et points ensemble).
- Noms des pièces lus sur le plan (Séjour, Keuken, Bad…) et posés comme noms de pièces ; chaque point posé prend sa
  pièce. Bâtiment dessiné en image dans le PDF (Volter) : murs relevés sur l'image, comme pour une photo de plan.
- Face avant des tableaux (« Disposition du tableau », « Face avant », page « Tableau ») : chaque disjoncteur est
  placé à sa rangée et à sa colonne ; les différentiels restent à placer.
- Informations du dossier reprises du cartouche, de la page de garde ou de la fiche (FR, NL, EN, DE) : nom du projet,
  adresse de l'installation, client, installateur, organisme agréé, calibre du branchement, date, numéro du dossier,
  installation nouvelle ou existante.
- Contrôle par la liste du matériel du PDF : points lumineux, prises (doubles et triples comprises) et commandes
  comparés au schéma importé ; les écarts sont signalés à l'ouverture.
- Cartouche et légende repérés avant l'analyse du plan (libellés du cartouche, titre « Légende ») : ces zones, où il n'y
  a jamais de mur, sont retirées de la lecture des murs, des pièces et des repères.
- Repris aussi du PDF : différentiel général (calibre, sensibilité, type, pôles), mesures (résistance de terre,
  isolement, date), longueur des câbles par circuit (liste des câbles) et période de réalisation de l'installation
  (date retenue pour les règles applicables).
- Face avant exacte des tableaux depuis les exports Volter (rangée et ordre de chaque appareil) et Condui (rangée et
  colonne en modules, général compris).
- Import Condui : le code postal des adresses est maintenant repris.
- Ce que le texte ne dit pas est signalé à l'ouverture : type exact des points, commandes, différentiel général. Un PDF sans texte (PlanElec : texte dessiné ; document scanné) est refusé avec explication.
- Les noms de circuits en allemand sont reconnus (Steckdosen, Beleuchtung, Waschmaschine, Küche, Bad…).
- Testé sur les dossiers PDF de Volter, Condui, Draadwijs et Amperio, en français, néerlandais, anglais et allemand.

### Import Condui (2026-11-26)

- Ouvre l'export « .zip » de Condui (menu Fichier, ou Ouvrir) : raccordement (calibre du disjoncteur de branchement,
  compteur), général différentiel, tableaux et sous-tableaux, différentiels de groupe avec leurs circuits, repères
  des circuits, câbles (type, section, classe CPR), points avec leurs commandes (va-et-vient, croisement,
  transformateur), prises doubles, appareils (y compris pompe à chaleur et chaudière), panneaux et onduleur, boîtes
  de dérivation et borniers en ligne.
- Plan : un étage par page, murs, portes (sens d'ouverture relevé sur le plan PDF de Condui), fenêtres, porte de
  garage, escaliers, voiture et sanitaires, notes ; symboles à leur place, quantité « 2x » gardée.
- Non repris (avertissement à l'ouverture) : documents joints (fiches techniques).
- Le modèle accepte maintenant un transformateur commandé par un interrupteur (éclairage LED basse tension).

### Équiper une pièce (2026-11-26)

- Sur le plan, le nom d'une pièce sélectionné propose « Équiper la pièce » : l'équipement habituel du type de pièce
  (chambre, salon, salle à manger, cuisine, salle de bain, WC, hall, escalier, buanderie, bureau, garage, cave,
  atelier, véranda, extérieur), à cocher, et le mobilier type. Pièce reconnue en français, néerlandais et anglais.
- Les points sont posés à leur place : luminaire au centre, interrupteur à côté de la porte côté poignée,
  va-et-vient aux deux portes du hall, prises réparties le long des murs (pas devant les portes), prises de chevet
  de part et d'autre du lit, prises au plan de travail, cuisinière et hotte à la taque, applique et prise au lavabo.
- Points ajoutés non raccordés, avec la pièce comme emplacement, à relier ensuite aux circuits. Ce n'est pas une
  liste du RGIE (qui ne fixe pas de nombre de prises par pièce) : un point de départ, annulable par Ctrl+Z.

### Symboles du RGIE complétés (2026-11-26)

- 22 symboles du tableau 2.23 qui manquaient : interrupteur tripolaire, va-et-vient bipolaire, à ouverture retardée,
  bouton-poussoir à accès protégé, interrupteur horaire, thermostat, contrôleur de ronde / verrouillage par serrure,
  prises avec interrupteur bipolaire (de verrouillage) et avec transformateur (rasoir), prise data, projecteurs à
  faisceau peu divergent et divergent, luminaire avec interrupteur, bloc autonome de sécurité, ballast, vibreur,
  trompe, sirène, horloge, horloge mère, gâche, chauffage à accumulation (avec ventilateur), chauffe-eau électrique.
  Les imports Volter et PlanElec les utilisent.
- Fin du tableau 2.23 : interrupteur et prise installés dans un tableau (cadre), unité de commande domotique
  (partie J : bouton-poussoir local, sans fil, programmée, par détection, extension), caractéristiques des sources
  sous leur symbole sur l'unifilaire (Pmax, Uprim/Usec, Pn, nombre et puissance crête des panneaux).
- **Symboles hors tableau 2.23** (permis avec la légende, RGIE 3.1.2.1) : climatisation, hotte, sauna, détecteurs de
  fumée, chaleur, gaz, présence, contact magnétique, vibration, prises TV et téléphone, parlophone, haut-parleur,
  écrans, centrales d'alarme et incendie, transmetteur, caméra, arrêt d'urgence, groupe électrogène, micro-onduleur,
  ASI, EMS, limiteur de pointe, SG-ready, MPPT, parafoudre, compteur divisionnaire. Cadre avec abréviation ; la
  légende du dossier les regroupe à part, avec leur signification ; elle reprend aussi les éléments non raccordés.

### Import PlanElec Sketch (2026-11-26)

- Fichier → « Importer PlanElec Sketch (.planelec.json)… » (un .json de PlanElec est aussi reconnu à l'ouverture) :
  schéma (raccordement, compteur, différentiels, groupes, disjoncteurs, câbles, points, terre), repères comme dans
  PlanElec, plan en mètres (murs, portes et leur sens, fenêtres, baies, porte de garage, pièces, escaliers droits et
  en colimaçon, textes, formes, meubles), symboles posés et symboles hors schéma (détecteurs, sonnerie, prises data…).

### Import Draadwijs (2026-11-26)

- Fichier → « Importer Draadwijs (.draadwijs)… » : schéma (raccordement, différentiels, disjoncteurs et câbles,
  points, sous-tableaux, inverseur de secours, panneaux solaires, batterie, borne), plan (murs, portes, fenêtres,
  porte de garage, textes, symboles, meubles, compteur et terre), mesures, réseau, adresse et date de début des
  travaux. Le devis Draadwijs n'est pas repris.

### Règles du 1/3/2025 et liste des circuits (2026-11-26)

- Contrôle RGIE selon la date de début des travaux, comme pour le 1/6/2023 : depuis le **1/3/2025**, prises de 16 A
  au plus avec protection IPXX-D (obturateurs), sauf prise réservée à un appareil précis (RGIE 5.3.5.2 a). Les
  règles de salle de bain de 2025 (volumes) suivront avec le dessin des volumes sur le plan.
- **Bouton « corriger »** sur les remarques du contrôle quand la correction est évidente : calibre maximal pour la
  section (« Choisir 20 A »), section minimale, prise avec obturateurs ou avec terre, disjoncteur bipolaire sur un
  réseau 3 × 230 V, différentiel type A, circuit rangé sous un 30 mA du tableau qui a de la place (ou nouveau 30 mA).
  Annulable comme toute modification. Les mentions manquantes du dossier mènent à l'onglet Projet.
- Lien « Demander une simulation photovoltaïque » vers le formulaire de SBG Energy (https://sbg-energy.com/sim/new/) ;
  le préremplissage depuis Voltaplan est annoncé « bientôt ».
- Palette « Éléments » : **recherche de pictogrammes** dans toutes les langues de l'application et ses variantes
  (« lave-linge », « stopcontact », « Steckdose », « colimaçon ») ; plus de doublon des outils Mur, Porte, Fenêtre,
  Texte (ils restent dans la barre du plan) ; le mobilier y a le même catalogue que le menu « Mobilier ».
- **Liste des circuits en CSV** (onglet Matériel) : lettre, nom, protection, différentiel, câble, nombre de points
  et pièces, pour un tableur ou un devis ; même liste que dans le dossier PDF.

### Import Volter (2026-11-26)

- Fichier → « Importer Volter (.vschema)… » : tableau (différentiel général, différentiels imbriqués, disjoncteurs
  et câbles), points groupés par liaison de commande, étages, murs, portes, fenêtres, mobilier, escaliers,
  surfaces extérieures, EAN et réseau. Ce que Volter n'enregistre pas (compteur, terre) est signalé.
- Repères des circuits repris de Volter (A, B, C…, « E-A » dans un sous-tableau), sous-tableaux sous leur disjoncteur,
  liaisons entre étages, portes de garage et coulissantes.
- Nouvel élément **Batterie** (stockage) : symbole d'accumulateur, capacité (kWh) et puissance ; mobilier
  **escalier en colimaçon** ; symbole du congélateur carré (trois étoiles).
- Le logo « Voltaplan » ramène à « Mes projets ». Un fichier importé n'apparaît plus dans « Projets récents » avant
  d'avoir été enregistré.

### Lecture locale des photos (OCR, sans IA) (2026-11-26)

- **Moteur OCR local** (Tesseract 5 en WebAssembly, tesseract.js 7.0.0 ; langues française, néerlandaise et anglaise)
  livré avec Voltaplan : aucune image envoyée, aucun service tiers, fonctionne hors ligne après une première lecture
  (≈ 18 Mo, chargés seulement à la première lecture, pas à l'installation).
- **Compteur** (onglet Projet) : la plaque est lue (tension, phases, « 3x10(40) A ») et l'alimentation **proposée**
  (3N x 400V, 3 x 230V ou 2 x 230V) ; triphasé sans tension lue : les deux choix sont proposés.
- **Plan** : « Lire les noms de pièces » pose les pièces lues sur le fond de plan, à leur place (vocabulaire
  FR/NL/EN, mots mal lus corrigés : « baing » → Bains) ; plan photographié de travers : relu tourné.
- **Tableau** : un seul bouton « Lire la photo » — l'IA si elle est configurée et déverrouillée, sinon la lecture
  locale : appareils découpés sans IA, étiquettes (aussi verticales), calibres et sensibilités lisibles, proposés
  avec une confiance faible, par le même chemin que la lecture par l'IA (brouillon ou comparaison).
- **L'IA après l'OCR, jamais à sa place** : compteur — l'IA n'est appelée que si la lecture locale n'a pas trouvé
  l'alimentation (nouvel usage « Compteur » dans les réglages de l'IA) ; plan — l'IA (usage « Plan ») repère les
  pictogrammes électriques, que l'OCR ne lit pas, et les pièces manquées ; ils sont posés sur le plan comme éléments
  non raccordés, à rattacher à leurs circuits.
- **Photo insuffisante** : raison et solution pour la refaire (floue, sombre, reflets, texte trop petit, voilée,
  mal cadrée), mesurées sur la photo et seulement quand la lecture est incomplète (seuils réglés sur les photos réelles).
- Mesuré sur 18 photos réelles : bon pour plaques de compteurs, étiquettes imprimées et noms de pièces ; insuffisant
  pour les calibres des petits modules depuis une photo du tableau entier (docs/strategie/ASSISTANT-COLLECTE.md § 8).
### Import Eendraadschema (2026-11-26)

- **Import des fichiers Eendraadschema (`.eds`)**, compressés ou non, versions 1 à 4 du format : menu Fichier et
  écran « Mes projets ». Raccordement, tableaux, protections, câbles, prises, points lumineux, interrupteurs
  (va-et-vient, permutateurs), appareils et infos du dossier sont repris ; une valeur absente reste absente ;
  l'installation importée est une installation existante. Le plan de situation n'est pas repris (avertissement).
  Fichier endommagé, trop gros ou de version inconnue : message clair (FR, NL, EN).
  Essayé sur de vrais fichiers : les exemples publiés par Eendraadschema (format 1) et un schéma enregistré par
  son application en ligne (format 4, compressé).

### Accueil, couleurs de circuits, matériel par pièce, étiquettes QR, DXF (2026-11-26)

- **Mes projets** : écran d'accueil avec les actions principales et les derniers projets (navigateur, appareil,
  nuage) ; un clic les rouvre. **Assistant de nouveau projet** en 4 étapes, chacune facultative ; l'installateur
  peut être retenu sur l'appareil. **Statut du dossier** : en cours, prêt pour le contrôle, contrôlé.
- **Couleurs des circuits** sur le plan et l'unifilaire, avec légende (affichage seulement ; l'impression reste
  en noir). Palette sans bleu, orange ni rouge, réservés à la sélection et aux constats.
- **Matériel par pièce** (bouton « Par pièce », colonne « Pièce » dans le CSV).
- **Étiquettes QR du coffret** (dossier imprimé) : lien vers le dossier partagé par l'installateur, ou texte
  lisible sans connexion. Aucun hébergement par Voltaplan.
- **Fond de plan DXF** : lecteur DXF texte intégré (lignes, polylignes, arcs, cercles, blocs) ; posé à
  l'échelle réelle quand le fichier indique son unité.
- **Maison type** dans l'assistant (installation neuve) : circuits courants déjà en place, à adapter ;
  vérifié par un test qui exige zéro constat du contrôle RGIE (hors adresse et installateur).
- **Convertisseurs** : type au choix (onduleur DC → AC, redresseur/onduleur AC ↔ DC pour une batterie, hacheur
  DC → DC), avec les symboles du tableau 2.23 du RGIE (H. Sources). Le rappel photovoltaïque ne vise plus un
  convertisseur de batterie.
- **Borne de recharge** : symbole redessiné d'après le tableau 2.23 du RGIE (colonne avec écran, « VE | EV »,
  socle, câble et fiche), au lieu d'un carré « VE ».
- Analyse des outils concurrents et des améliorations possibles : `docs/strategie/CONCURRENCE-2026-11.md`.
- Guides FR, NL et EN mis à jour ; site : démarrage guidé, sans compte, hors connexion, sans mesure d'audience.

### IA : configuration transférable entre appareils ; iPhone (2026-11-25)

- Réglages de l'IA → « Autres appareils » : un **QR code** (ou un lien à copier) transfère la configuration vers
  le téléphone, un autre ordinateur ou l'application de bureau (coller le lien). La clé reste chiffrée par la
  phrase secrète, que l'appareil qui reçoit demande ; aucun serveur (partie « # » du lien, jamais envoyée).
  Bibliothèque ajoutée : `qrcode-generator` 2.0.4 (MIT).
- iPhone : plus de zoom de la page au double-tap ; bas de l'écran dégagé sous la barre de Safari ; aide « Pour
  ajouter » sous le dessin ; colonne repliée sans grand vide.

### Lisibilité, avis et barre (2026-11-25)

- Texte courant en 14 px, aucun texte sous 12 px.
- Les avis (brouillon retrouvé, nouvelle version, conflit, fin d'import…) s'affichent dans une seule bande sous le
  dessin : ils ne se recouvrent plus et ne cachent plus le dessin ni une fenêtre (O6).
- Enregistrer : « Cet appareil » proposé d'abord ; navigateur et GitHub sous « Autres emplacements ».
- Téléphone : l'onglet « Contrôle RGIE » se réduit à son compteur d'alertes, toujours visible ; les six onglets
  tiennent sur une ligne.
- Barre du haut sur une seule ligne sur grand écran ; le schéma reste entièrement visible après un ajout.
- Exports (v1, Trikker, Eendraadschema) : confirmation « Fichier … créé » (O8).

### Dossier imprimé : mentions RGIE 3.1.2 (2026-11-25)

- Numéro du dossier (onglet Projet) imprimé dans le cartouche de chaque page, avec la version et la date ; donné
  par l'installateur, il est proposé automatiquement (date du projet + code) et reste modifiable.
- Cartouche : « Tension et nature du courant » libellé explicitement.
- Contrôle RGIE : numéro du dossier et qualité du responsable des travaux exigés (mentions documentaires).
- Bilan des mentions exigées : `docs/dossier-imprime-rgie.md`.

### Symboles : même rendu sur toutes les plateformes (2026-11-25)

- Arborescence : vrais symboles RGIE en miniature au lieu de caractères Unicode (absents de certaines polices
  Android, en emoji couleur sur téléphone).
- Textes du dessin dans la police de l'impression (Arial ou équivalent) ; pictogrammes d'interface en version texte.
- `npm run symbols:sheet` : planche de contrôle de tous les symboles et variantes (`docs/symboles/`).
- Comparés au tableau 2.23 du RGIE (édition 2026) : sectionneur de terre ─┤├──┤├─, cuisinière à 3 points et
  télérupteur ┘ └ corrigés ; détail et variantes manquantes dans `docs/symboles/README.md`.

### Plan au téléphone, tablette en portrait, aide au doigt (2026-11-25)

- Plan : outils rares dans un menu « Fond ▾ » ; le catalogue du mobilier s'affiche enfin au téléphone (il s'ouvrait
  hors de l'écran) et se ferme en touchant ailleurs.
- Tablette en portrait : colonne repliée et propriétés sous le dessin, comme au téléphone (dessin sur toute la
  largeur).
- Au doigt, un appui long sur un bouton montre son explication sans le déclencher.

### Téléphone à l'horizontale (2026-11-25)

- Disposition propre au téléphone tenu à l'horizontale : barre du haut sur une ligne, colonne repliée, propriétés
  dans un panneau à droite (bande verticale quand il est replié), réglages repliés au départ. Le dessin passe
  d'environ 472 × 272 à 790 × 332 px (812 × 375).
- Tableau au téléphone : calage cadré sur la photo, réglages repliés pendant le calage, menu « Photo ▾ ».
- Barre compacte : disquette à la place du mot « Enregistrer ».

### Téléphone : propriétés sous le dessin (2026-11-25)

- Colonne masquée, toucher un élément affiche ses propriétés dans un panneau sous le dessin : replié (une ligne)
  par défaut, déplié à la demande (choix retenu), plafonné pour que le dessin garde plus de la moitié de l'écran ;
  ✕ désélectionne. Auparavant, la sélection n'affichait rien.

### Accessibilité au clavier (2026-11-25)

- **Arborescence** utilisable au clavier : flèches pour parcourir et sélectionner, gauche/droite pour replier ou
  déplier, « + » ou Inser pour ajouter un élément dedans ; rôles ARIA pour les lecteurs d'écran.
- **Fenêtres** : le focus entre dans la fenêtre, y reste (Tab), **Échap ferme** et le focus revient d'où il venait.
- **Menus** Fichier et Ajouter : flèches, Début, Fin, Échap. Onglets de vue et de stockage signalés aux lecteurs
  d'écran. Constats et mesures : `docs/audit/ux-audit-visuel-2026-11-25.md`.

### Licence, provenance et identification (branche provenance-agpl, 2026-11-25)

- **Licence `AGPL-3.0-only`** (auparavant `-or-later`), titulaire unique des droits ; mention « Copyright (C) 2026
  Sébastien Batteur and Voltaplan contributors » ; `REUSE.toml`. Les versions déjà publiées restent sous
  `-or-later` pour qui les a obtenues.
- **Accord de contribution (CLA)** exigé avant toute contribution externe, pour garder une double licence
  possible ; modèle à choisir (`docs/legal/cla.md`), aucune contribution externe fusionnée d'ici là.
- **Identifiant permanent du projet** `urn:uuid:55b25e7a-c2a4-4787-bebc-42ecee353f9e` (`codemeta.json`).
- **À chaque compilation** : `build-info.json`, `fingerprints.json`, `THIRD-PARTY-LICENSES.txt`, balises
  d'identification, bandeau légal dans les fichiers JavaScript ; schémas génériques « oss-provenance 1.0 ».
- **« À propos de Voltaplan »** : version, commit, licence, code source correspondant (celui de la version
  utilisée, fork compris), licences tierces, copie des informations techniques.
- **Releases** : arbre propre exigé, compilation reproductible vérifiée, SBOM web et bureau, `SHA256SUMS`,
  attestations de provenance.
- Aucune télémétrie, aucun appel réseau ajouté. Documentation : `docs/architecture/`, `docs/legal/`,
  `docs/security/artifact-integrity.md`, ADR-0008.

### Stockage en ligne : corrections issues des essais réels (2026-11-25)

- **Google Drive : faux conflit corrigé.** Le 2ᵉ enregistrement d'un projet créé dans la session créait une copie
  de conflit : Drive change le numéro de version sans changer le contenu. Seule la révision de tête compte.
- **README.txt des dossiers de projet** : texte propre aux dossiers (et non plus à l'archive), envoyé seulement
  s'il manque ou si son texte a changé, au lieu de repartir à chaque enregistrement.
- **Enregistrement sur l'appareil sans sélecteur de fichiers** : l'archive téléchargée porte son type propre
  (`application/vnd.voltaplan+zip`, au lieu de `application/zip`) et son nom finit toujours par `.voltaplan`, même
  pour une copie de conflit.
- **Dates des dossiers** : même présentation pour Google Drive, OneDrive et Dropbox (date du projet, le plus
  récent d'abord), sans une requête par dossier.
- **iPhone, iPad : connexion à Dropbox et OneDrive.** Safari bloquait la fenêtre de connexion, ouverte après un
  calcul de sécurité (PKCE). Elle s'ouvre maintenant tout de suite, puis reçoit l'adresse de connexion.
- **iPhone, iPad : rouvrir un fichier `.voltaplan`.** Le fichier était grisé dans le sélecteur d'iOS, qui ne
  connaît pas cette extension. Sur ces appareils, le sélecteur ne filtre plus ; le fichier choisi est toujours
  reconnu par son contenu.
- **Reprise automatique d'un envoi en attente**, même quand le navigateur ne signale pas le retour du réseau
  (Windows avec une autre carte réseau active) : nouvel essai à 10 s, 30 s, 1 min, 2 min, puis toutes les 5 min.
  Jamais deux envois à la fois : un second clic sur « Enregistrer » pendant un envoi est ignoré.
- **Application de bureau : enregistrement atomique.** Le projet est écrit dans un fichier temporaire du même
  dossier, vérifié, puis il remplace l'ancien ; la version précédente est gardée en `.bak`. Une coupure, un disque
  plein ou un fichier verrouillé ne laissent jamais un projet vide ou tronqué (essai réel sous Windows, dossier
  OneDrive compris). « Ouvrir » passe par la boîte du système : « Enregistrer » réécrit ensuite le fichier ouvert.
  Message clair quand le fichier est utilisé par un autre logiciel (ces deux points revérifiés dans l'application
  installée) ; avertissement à la fermeture de la fenêtre s'il reste des modifications non enregistrées, géré côté
  Rust (la version côté page ne s'affichait pas dans l'application installée ; revérifié).
- **Reconnexion avant l'expiration de la session (R2).** Cinq minutes avant la fin de la session du service où est
  enregistré le projet, un repère discret apparaît dans la barre : « Session … : fin dans N min · Reconnecter ». Un
  clic rouvre la connexion sans recharger la page ; un enregistrement en attente part aussitôt. Fermé, il ne revient
  qu'à l'échéance suivante.
- **Google Drive : une mise à jour ne fait plus perdre la demande de Drive.** Si « Recharger » est cliqué avant de
  répondre au bandeau « Ouvrir » ou « Créer », le bandeau revient après le rechargement (même onglet, 10 minutes au
  plus).
- **OneDrive (comptes personnels) : rouvrir un projet** échouait (« Failed to fetch ») : le contenu est servi par
  `my.microsoftpersonalcontent.com`, maintenant autorisé dans la politique de sécurité (CSP).
- **Google Drive, « Nouveau → Voltaplan »** : la demande de Drive est acceptée même quand la clé du dossier est
  vide (dossier de « Mon Drive ») ; une demande non reconnue est signalée ; « Enregistrer » avant d'avoir répondu au
  bandeau Drive renvoie au bandeau au lieu de proposer l'appareil ; le bandeau Drive s'affiche en haut.
- **Messages plus justes** : une première connexion bloquée ne parle plus de « session expirée » ; les messages de
  réussite (autorisation donnée, jeton prêt) sont en vert ; ouvrir un projet affiche « Projet ouvert » (« Import
  terminé » reste réservé aux fichiers Trikker).
- **Google Drive : un gros document interrompu reprend où il s'était arrêté** à l'essai suivant (au lieu de repartir
  de zéro), tant que l'onglet reste ouvert.

### Site et publication

- **GitHub Sponsors** : bouton « ♥ Soutenir » dans l'en-tête du site, encart sur la page d'accueil (FR, NL, EN),
  lien dans le pied de page et le menu « ⋯ » de l'application. Simples liens : aucun contenu de GitHub n'est
  chargé par les pages (pas de cadre intégré, donc ni cookie ni requête vers un tiers avant le clic).
- Pages publiques Confidentialité et Conditions d'utilisation (FR, NL, EN) sur voltaplan.org, liées depuis toutes les pages ; mention « utilisation limitée » des données Google.
- Liens « Code source » corrigés sur le domaine voltaplan.org (ils pointaient vers github.com sans dépôt) ; plus de bouton « Télécharger » tant qu'aucune version de bureau n'est publiée (installation de la version web comme application expliquée).
- Dossier de validation OAuth Google (`docs/google-oauth-verification.md`) et logo 120 × 120.

Détail : [docs/audit/FINAL-REPORT.md](docs/audit/FINAL-REPORT.md).

### Contrôle RGIE
- Éditions datées (avant 1981, ancien RGIE de 1981, Livre 1 depuis le 1/6/2020), appliquées partie par partie (date de réalisation d'un tableau ou d'un circuit).
- Statut de chaque constat (non conforme, information manquante, avertissement, à vérifier, recommandation, dérogation), gravité et caractère bloquant séparés. Installation existante : les règles de sécurité restent non conformes et bloquantes.
- Dérogations motivées, visibles dans le dossier. « Local avec baignoire ou douche » explicite. Référentiel inconnu signalé.
- Vérifications manuelles signalées : bornes de recharge, photovoltaïque, dispositions transitoires.

### Contrôle RGIE : inconnu ≠ absent
- Un élément absent du dessin n'est plus considéré comme absent de l'installation réelle. Installation existante (relevé) : prise de terre, différentiel général ou différentiel 30 mA non dessinés → « Informations insuffisantes », non bloquant, avec les boutons « Confirmer présent / Confirmer absent / Je ne sais pas ». Une absence confirmée redonne une non-conformité (bloquante pour la sécurité). Installation neuve (conception) : le dessin reste la référence, résultats inchangés.
- Nouveaux statuts : « Anomalie potentielle » (information déduite ou non confirmée), « Informations contradictoires » (dessin et déclaration, ou sources de l'assistant, en désaccord), « Règle non évaluée ». Libellés : « Non-conformité détectée », « Informations insuffisantes », « Vérification manuelle nécessaire » ; résumé « Aucune anomalie détectée parmi les N règles vérifiées ».
- Exigences documentaires (mentions, schéma incomplet, valeurs non renseignées) séparées des exigences de l'installation, dans le contrôle et dans le dossier : jamais présentées comme des non-conformités de l'installation.
- Sensibilité d'un différentiel non renseignée : « Informations insuffisantes » au lieu de « non conforme ». Mesures à faire signalées : liaisons équipotentielles, essai des différentiels.
- Dossier de réception : mention « PROJET — NON-CONFORMITÉS À TRAITER », « PROJET — VÉRIFICATIONS À FAIRE » ou « PROJET — DOSSIER INCOMPLET » selon la situation ; phrase « ni une certification ni un contrôle de conformité » sur les pages de constats. Voir [ADR-0007](docs/adr/0007-etats-de-connaissance-et-exigences.md).

### Assistant de relevé (prototype)
- Fichier → Nouveau relevé (installation existante) ; photo du tableau lue par l'IA → brouillon de tableau, protections, circuits et unifilaire, avec des questions pour ce qui n'est pas lisible. Rien n'est inventé ni appliqué sans accord ; acceptation groupée de ce qui est sûr ; relevé figé daté (non certifié).
- Valeurs reprises d'une photo et non confirmées : signalées au contrôle RGIE ; les constats qui en dépendent sont marqués « à vérifier ».
- « Créer depuis la photo » n'ajoute plus de valeurs par défaut (calibre, courbe, pouvoir de coupure) aux valeurs lues.
- Plusieurs photos d'un même tableau (une par rangée, ou des prises qui se recouvrent) : fusion par position ; valeurs d'accord plus sûres ; désaccord → une seule question avec les valeurs de chaque photo ; même photo relue → lecture réutilisée sans nouvel appel à l'IA ; lecture identique à une autre photo → doublon signalé, rien d'ajouté. Une nouvelle photo ne repropose pas ce qui est déjà accepté et ne repose aucune question.
- Plusieurs tableaux : « Ajouter un tableau » (sous-tableau, alimentation inconnue) ; un brouillon par tableau ; rattachement proposé sous le circuit étiqueté « sous-tableau … » (à vérifier une par une).
- Étiquettes : abréviations belges FR, NL, EN reconnues (PC, Ecl., SDB, Ch.1, Slpk, LL, LV, Stopc., Verl.…), étiquettes à plusieurs usages, réserve et général.
- Questions : section groupée par usage (une réponse pour tous, ou chacun séparément), rien pour une réserve ou un appareil non protecteur, « Tout à vérifier plus tard ».
- Correction d'une proposition avant de l'accepter : calibre, courbe, sensibilité, usage, pièce, différentiel amont.
- Banc d'évaluation de la lecture par l'IA, à lancer avec sa propre clé ou un modèle local (`tools/ai-eval/`, [docs/assistant-evaluation.md](docs/assistant-evaluation.md)). Les tests automatiques utilisent des lectures simulées et ne mesurent pas la qualité réelle de la reconnaissance.
- Protocole d'évaluation sur photos réelles anonymisées (corpus stratifié d'au moins 30 tableaux, guide d'annotation, indicateurs, prudence statistique, seuils proposés pour la bêta) et mode matrice du banc (`npm run ai-eval:matrix`) : comparaison de plusieurs fournisseurs et modèles (qualité, valeurs inventées, abstention, durée p50/p95, jetons, coût par photo et pour 100 tableaux), répétitions, reconstruction complète de plusieurs photos et tableaux par le code de l'assistant. Plan et coût estimé seulement par défaut ; aucun appel sans `--live --i-authorize-costs` (et, pour un fournisseur payant, prix, clé et plafond `--max-cost`) ; résultats gardés hors suivi git.

### Modèle et fichiers
- **Aucun écrasement silencieux** : « Enregistrer » vérifie que le fichier n'a pas été modifié ailleurs depuis son ouverture (OneDrive : eTag ; Dropbox : révision ; Google Drive : version ; GitHub : SHA ; navigateur : révision ; fichier local : date et taille). En cas de conflit, votre version est enregistrée en copie datée, au même endroit ; les deux versions sont conservées.
- Versions locales (20 dernières par projet) et brouillon automatique par onglet, récupérable après une fermeture ou un plantage. Pas de réseau : l'enregistrement est mis en attente et repris au retour de la connexion.
- État de l'enregistrement affiché en permanence (enregistré, en attente, conflit, erreur).
- Enregistrement en attente gardé après fermeture et proposé à la reprise ; brouillon écrit avant chaque enregistrement (récupération après interruption) ; jeton expiré : reconnexion, version gardée ; Google Drive : modification concurrente pendant l'envoi détectée et recopiée ; rétention des versions adaptée à l'espace du navigateur.
- Hors ligne : fonctions indisponibles signalées sur place (IA en ligne, GitHub, services en ligne) ; un modèle d'IA local reste utilisable. Procédure de validation par plateforme : [docs/validation-plateformes.md](docs/validation-plateformes.md).
- Suppression : plus de références orphelines (tableau, mesures, dérogations…).
- Ouverture validée et migrable ; message clair pour un fichier tronqué, inconnu ou d'une version plus récente.

### Format v2
- Projet enregistré en **archive `.voltaplan` (ZIP)** : modèle, documents originaux (photos, PDF) gardés tels quels, manifest avec empreintes SHA-256, README pour récupérer les données sans Voltaplan ([docs/file-format.md](docs/file-format.md), [ADR-0006](docs/adr/0006-format-v2-implementation.md)).
- Ouverture rapide quelle que soit la taille (seul le modèle est lu ; documents lus et vérifiés à la demande), écriture en flux ; mesures de 10 à 500 Mo dans [docs/format-v2-performance.md](docs/format-v2-performance.md) (ordinateur ; mobile à mesurer).
- Archives importées validées : chemins en liste blanche, tailles et taux de compression plafonnés, liens et entrées chiffrées refusés, type vérifié par signature (SVG et HTML refusés), CRC et SHA-256 ; un élément invalide est isolé, le reste s'ouvre (mode de récupération, archive tronquée).
- Anciens projets (JSON) toujours lisibles, convertis à l'ouverture sans jamais réécrire l'original ; « Exporter au format v1 » liste ce qui ne peut pas être gardé.
- Documents rangés une seule fois sur l'appareil (stockage de travail dédoublonné) ; un document utilisé par un projet, un brouillon ou une version n'est jamais supprimé. Fichier déplacé pendant le travail : documents déjà copiés disponibles, message clair pour les autres.
- Fonds de plan PDF et photos : l'original est conservé (avant : première page réduite seulement).
- OneDrive : « Enregistrer comme dossier de projet » (chaque document envoyé une fois, puis seul le modèle) ; « Exporter en dossier » sur ordinateur (Chrome, Edge).
- Google Drive : révisions conservées limitées en nombre et en taille.
- Pannes pendant l'enregistrement (tests avec pannes et réponses simulées, [à vérifier avec de vrais comptes]) : disque plein, espace OneDrive, Dropbox ou Google Drive épuisé, archive trop grosse pour GitHub (100 Mo) → message clair, version gardée dans le navigateur, original intact, et plus de reprise automatique en boucle. Écriture interrompue : jamais de fichier ou de modèle incomplet publié ; dossier de projet repris sans renvoyer les documents déjà envoyés ; un fichier vide laissé par une coupure dans un dossier local ne bloque plus.
- Stockage du navigateur plein à l'ajout d'une photo : les images d'affichage (régénérables) sont libérées d'abord.
- Ouverture d'un ancien projet (JSON) avec photos : mémoire nettement réduite (lecture par tranches, images décodées au fil de l'eau ; +184 Mo → +34 Mo pour 47 Mo, mesure sur ordinateur).
- Garanties après une fermeture brutale et entre deux appareils décrites dans [ADR-0006](docs/adr/0006-format-v2-implementation.md) § 13.
- Dossier de projet aussi sur Dropbox et Google Drive (mêmes garanties que OneDrive : documents envoyés une fois et vérifiés avant le modèle, modèle conditionnel, copie de conflit dans le même dossier, reprise après coupure, gros documents par tranches, aucune suppression). Pour chaque service, choix « dossier de projet » ou « fichier unique », avec une courte explication ; import d'un fichier `.voltaplan` dans un nouveau dossier ; passage d'un service à l'autre. Tests avec des services simulés [à vérifier avec de vrais comptes].
- Google Drive : « Ouvrir avec Voltaplan » et « Nouveau → Voltaplan » (paramètre de Drive validé, ouverture seulement après un clic, adresse nettoyée, fichier rouvert à sa version pour un enregistrement sans écrasement ; lecture seule ou ancien format : nouveau fichier). Configuration à faire dans la console Google : [docs/oauth-configuration.md](docs/oauth-configuration.md).
- Un seul type MIME pour l'archive : `application/vnd.voltaplan+zip` (envois Drive, « Enregistrer sous », manifeste de l'application installée) ; les anciens fichiers JSON restent acceptés.

### Calculs
- Câbles en aluminium, chute de tension cumulée depuis l'origine, méthode détaillée avec les puissances, bilan de puissance et équilibrage des phases.

### Dossier
- Types de document : travail, réception, rapport d'anomalies, dossier complet. Tous les constats imprimés (plus de coupure).

### IA
- Fournisseur au choix : Anthropic, API compatible OpenAI (OpenAI, Gemini, Mistral), modèles locaux (Ollama, LM Studio) sans clé.

### Hors ligne
- Toute l'application est copiée pour un usage hors ligne dès la première visite, y compris les fonctions jamais utilisées en ligne (fond de plan PDF, import/export Trikker, Eendraadschema…). Liste des fichiers et version calculées à la construction ; les anciennes versions sont supprimées du cache.
- Mises à jour annoncées par un bandeau « Nouvelle version disponible — Recharger », jamais imposées pendant le travail ; les modifications non enregistrées sont gardées comme brouillon avant de recharger.
- Protection des projets gardés dans le navigateur contre l'effacement automatique (stockage persistant), place utilisée affichée, conseil pour Safari / iPhone / iPad.
- Repère « Hors ligne » près du bouton IA. Voir [docs/offline.md](docs/offline.md).

### Téléphone et tablette (ergonomie tactile)
- Au doigt, chaque bouton, champ, liste et case fait au moins 44 × 44 px (lignes de l'arborescence, « ＋ », dépliage, titres et bande de la colonne, séparation à glisser, menus, fenêtres). Champs en 16 px : iOS ne zoome plus à la saisie. Rien ne change à la souris.
- Barre d'outils compacte sur petit écran (et sur tablette au doigt) : deux lignes au lieu de trois ; « Annuler », « Rétablir », « Mettre à jour », « IA » et la langue passent dans un menu « ⋯ » ; « Enregistrer » reste visible ; onglets des vues sur une ligne qui défile ; nom du fichier tronqué.
- Plan et tableau : réglages empilés au-dessus du dessin au lieu de le recouvrir, repliables (« Réglages du tableau », « Outils du plan ») ; restent ouverts pendant le calage de la photo.
- Appui long au doigt : ouvre le menu « Ajouter » sur un élément de l'unifilaire, et « Ajouter ici » sur le plan (comme le clic droit, absent sur iPhone et iPad). Indications « appui long » au lieu de « clic droit » sur écran tactile.
- Zoom à deux doigts (pincement) sur l'unifilaire, le plan et le tableau.
- Vérifié en émulation seulement (Chrome, 375 × 812 et 767 × 1024 tactiles) : [docs/validation-plateformes.md](docs/validation-plateformes.md#5-ergonomie-tactile-émulation).

### Application de bureau (Tauri)
- Première compilation réelle (CI) : Windows, macOS (Apple Silicon et Intel) et Linux. État, risques et recommandations : [docs/desktop-tauri.md](docs/desktop-tauri.md).
- `release.yml` échouait avant toute compilation (script npm `tauri` absent) : corrigé.
- Nouveau workflow `desktop-build.yml` : construction sans publication (manuelle et sur les demandes de fusion touchant `src-tauri` ou les paquets npm), cache Rust.
- `Cargo.lock` versionné et vérifié ; `@tauri-apps/plugin-fs` aligné sur la crate (2.7.1) ; Dependabot regroupe les mises à jour Tauri.
- Enregistrement atomique et vérifié : l'archive est écrite en flux (morceaux de 4 Mo) dans un fichier temporaire du même dossier, relue et vérifiée, puis renommée ; la version précédente d'un projet est gardée en `<nom>.voltaplan.bak`. Une coupure ou un disque plein laisse l'ancien fichier intact. Boîte « Enregistrer » ouverte côté Rust : la page ne peut écrire qu'aux chemins choisis par l'utilisateur et aux extensions de l'application (`.voltaplan`, `.trik`, `.eds`, `.csv`, `.jpg`) ; droits `dialog` et `fs` retirés de la page. Compilé et testé (`cargo test`) sur Windows, macOS et Linux ; essai dans l'application installée à faire. Détails : [docs/desktop-tauri.md](docs/desktop-tauri.md), section 13.
- Droit `core:webview:allow-print` : sur macOS, l'impression du dossier était refusée sans lui.

### Sécurité
- CSP, tailles maximales à l'import, fichiers XML avec DTD refusés, images limitées aux images intégrées, ESLint, audit des dépendances, CodeQL, Dependabot, recherche de secrets.

### Base de départ
- Première version : unifilaire, plan de position, tableau, contrôle RGIE, import/export Trikker, export Eendraadschema, dossier PDF.
