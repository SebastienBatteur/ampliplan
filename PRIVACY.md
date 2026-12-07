# Confidentialité

Voltaplan fonctionne **sur votre appareil** (« local d'abord ») : il n'y a **pas de serveur Voltaplan**, pas de compte, pas de publicité, **aucune télémétrie ni pistage** (ni cookie, ni traceur). Le site, qui passe par Cloudflare, ne fait que livrer les fichiers de l'application et compte les visites côté serveur (voir « Statistiques de visite ») ; ensuite, tout se passe dans votre navigateur ou dans l'application de bureau.

Un dossier d'installation électrique contient des données personnelles (nom et adresse du client, adresse du chantier, coordonnées de l'installateur, photos du tableau, plan du logement). Voici où elles vont.

## Ce qui est enregistré, et où

| Donnée | Où | Remarques |
|---|---|---|
| Projets enregistrés « dans le navigateur », **brouillons automatiques** (un par onglet) et **versions locales** (dernières versions de chaque projet) | IndexedDB du navigateur (base `voltaplan`), sur cet appareil | Ils permettent de récupérer le travail après une fermeture inattendue ou un conflit. Le nombre de versions gardées diminue si l'espace manque. Visibles dans Fichier → Versions locales. |
| Enregistrements **en attente** (pas de réseau, reconnexion nécessaire) | `localStorage` (emplacement visé, nom, date ; pas le contenu, qui est dans les versions locales) | Proposés à la reprise au lancement suivant. |
| **Dossier de l'assistant** (sources, lectures, propositions, questions, historique) | Dans le projet lui-même | Contient ce qui a été lu sur les photos (calibres, étiquettes) et l'empreinte des photos ; il voyage avec le projet. |
| Projets enregistrés « sur cet appareil » | Le fichier `.voltaplan` que vous choisissez | Archive ZIP : modèle JSON lisible et documents originaux (photos, PDF de fonds de plan) tels quels. |
| Réglages : langue, disposition des panneaux, dépôt GitHub choisi, identifiants d'application Drive / OneDrive / Dropbox, réglages de l'IA | `localStorage` du navigateur (clés `voltaplan.…`) | Aucune donnée de projet. |
| **Clé d'API de l'IA** et **jeton GitHub** | `localStorage`, **chiffrés** (AES-GCM 256 bits, clé dérivée de votre phrase secrète par PBKDF2-SHA-256, 600 000 itérations) | La phrase secrète n'est jamais enregistrée. La clé ou le jeton déchiffré reste en mémoire le temps de la session. |
| Transfert des réglages de l'IA vers un autre appareil (QR code ou lien « …/app/#ia=… », à votre demande) | Dans le lien lui-même : réglages et clé d'API **toujours chiffrée** par votre phrase secrète | Aucun serveur : la partie après « # » n'est jamais envoyée au site ; elle est retirée de la barre d'adresse à l'ouverture (elle peut rester dans l'historique du navigateur, toujours chiffrée). L'appareil qui reçoit demande la phrase secrète. Ne partagez pas le QR code publiquement. |
| Jetons de connexion Google Drive / OneDrive / Dropbox | Mémoire uniquement | Perdus à la fermeture de l'onglet ou de l'application. |
| Fichiers de l'application (hors ligne) | Cache du service worker (version web) | Uniquement le code et les images de l'application (et le moteur de lecture locale des photos après une première lecture), jamais vos projets. |

Dans l'application de bureau, les mêmes réglages sont gardés dans le profil de la fenêtre de l'application, et les projets dans les fichiers que vous choisissez avec la boîte de dialogue du système.

Pour tout effacer : supprimer les données du site dans le navigateur (ou désinstaller l'application de bureau) et supprimer vos fichiers `.voltaplan`.

## Ce qui est envoyé, et à qui

**Rien n'est envoyé sans une action de votre part.** Les seuls envois possibles sont ceux-ci, directement depuis votre appareil vers le service, sans intermédiaire :

| Quand | Vers | Quoi |
|---|---|---|
| Vous activez l'IA, enregistrez **votre** clé d'API (ou un modèle local) et demandez la **lecture d'une photo** (tableau, compteur ou plan, en complément de la lecture locale) | Le fournisseur que **vous** avez choisi : Anthropic (`api.anthropic.com`), OpenAI (`api.openai.com`), Google Gemini (`generativelanguage.googleapis.com`), Mistral (`api.mistral.ai`), ou un **modèle local** sur votre ordinateur (Ollama, LM Studio : rien ne quitte l'ordinateur) | La photo concernée (tableau réduit et redressé, avec le nombre de rangées et de modules ; plaque du compteur ; plan), la langue des remarques. Pas le nom ni l'adresse du client. L'IA est désactivée par défaut, chaque usage doit être autorisé, et le service destinataire est affiché avant l'envoi. Les conditions du fournisseur choisi s'appliquent ; son coût est à votre charge. |
| Vous choisissez d'enregistrer ou d'ouvrir un projet sur **GitHub** | GitHub (`api.github.com`) | Le projet complet, dans le dépôt et le dossier que vous avez indiqués, avec votre jeton personnel. Attention : un dépôt **public** rend le dossier visible par tous. |
| Vous choisissez **Google Drive**, **OneDrive** ou **Dropbox** | Google (`www.googleapis.com`), Microsoft (`login.microsoftonline.com`, `graph.microsoft.com` ; contenu des fichiers OneDrive : `api.onedrive.com`, `*.1drv.com`, `my.microsoftpersonalcontent.com`, `*.sharepoint.com`), Dropbox (`api.dropboxapi.com`, `content.dropboxapi.com`) | La connexion (fenêtre du service, OAuth ; PKCE pour OneDrive et Dropbox), puis le projet complet que vous enregistrez ou ouvrez. Accès limité : dossier de l'application (OneDrive), fichiers créés par Voltaplan (Google Drive), fichiers de l'application Dropbox enregistrée. |
| Vous ouvrez le site ou la version web | Cloudflare (réseau de diffusion de `voltaplan.org`), puis l'hébergeur du site (GitHub Pages) | Les requêtes habituelles pour télécharger les pages et l'application (adresse IP, navigateur, page demandée), comme pour tout site. Aucun cookie ni traceur ajouté par Voltaplan. |

La politique de sécurité du contenu de l'application (`src/security/csp.ts`) **bloque toute connexion vers un autre service** que ceux listés ci-dessus.

La **lecture locale des photos** (OCR) et l'**import des fichiers d'autres logiciels** (dossier PDF compris) se font entièrement sur votre appareil : rien n'est envoyé.

Les exports (PDF, CSV, `.trik`, `.eds`) sont des fichiers créés sur votre appareil ; ce que vous en faites ensuite (envoi à l'organisme agréé, etc.) ne passe pas par Voltaplan.

## Autres traitements, hors de l'application

- **Tickets et discussions sur GitHub** : publics. N'y joignez jamais un dossier, une photo ou une adresse de client.
- **Dons** (GitHub Sponsors) : traités par GitHub selon ses propres conditions ; Voltaplan ne reçoit que ce que GitHub transmet aux bénéficiaires.
- **Lien « Demander une simulation photovoltaïque »** : il ouvre, dans un nouvel onglet et seulement au clic, le formulaire de SBG Energy, l'entreprise de l'auteur de Voltaplan. Aucune donnée du projet n'est transmise ; ce que vous saisissez ensuite sur ce site relève de ses propres conditions.
- **Statistiques de visite** (depuis le 7 décembre 2026) : Cloudflare, par où passe le site, compte les requêtes qu'il reçoit et en montre un résumé à l'auteur : nombre de requêtes et de visites, pays, pages demandées, navigateurs et systèmes, adresses IP les plus actives. Ce comptage se fait côté serveur, sans cookie ni script ajouté dans les pages ou dans l'application : il n'y a rien à accepter ou à refuser dans votre navigateur, et il ne peut donc pas être désactivé de votre côté. Il sert seulement à savoir si le site est utilisé. Vos projets ne sont jamais concernés : ils ne passent pas par le site.

L'absence de serveur réduit fortement les données traitées, mais ne supprime pas toutes les obligations : chaque service concerné (Cloudflare et l'hébergeur du site, stockage, IA) traite des données selon ses propres conditions.

## Vos responsabilités

Vous restez responsable des données de vos clients : n'enregistrez un dossier dans un service en ligne (GitHub, Drive…) que si c'est compatible avec vos obligations (RGPD), et préférez un dépôt GitHub **privé**.

## Contact

- **Question confidentielle** (vos données, une demande au titre du RGPD, un dossier client concerné) : utilisez le
  [signalement privé de GitHub](https://github.com/SebastienBatteur/voltaplan/security/advisories/new) (onglet *Security* → *Report a vulnerability*). Seul le mainteneur le
  voit ; précisez « Confidentialité » dans le titre. Un compte GitHub est nécessaire.
- **Question générale** : [ticket public](https://github.com/SebastienBatteur/voltaplan/issues), sans aucune donnée de client.
- **Faille de sécurité** : suivre [SECURITY.md](SECURITY.md).
