# Checklist : les 16 scénarios cloud réels (F1 à F10, D1 à D6)

Date : 2026-11-24. Détail de chaque scénario : [tests-cloud-reels.md](tests-cloud-reels.md). Les résultats vont dans
son tableau « 4. Résultats ».

Qui fait quoi :

- **Toi** : ce qui exige ta main ou ton compte. Connexions OAuth (le navigateur intégré bloque les fenêtres de
  connexion que j'ouvre), consoles Google, Microsoft, Dropbox, second appareil, coupure Wi-Fi, second compte.
- **Moi** : une fois connecté, je pilote l'application dans le navigateur intégré, je prépare les fichiers d'essai et
  je vérifie le résultat sur le site du service (drive.google.com, dropbox.com, onedrive.live.com).
- Chaque scénario est noté **réel** (vrai service, vrai réseau) ou **réel partiel** (vrai service, mais coupure ou
  second appareil remplacé par un second onglet). Les mêmes 15 scénarios existent déjà en **simulé**
  (`test/cloudFolders.test.ts`, `test/driveOpenWith.test.ts`) : ils ne remplacent pas ces essais.

## Séance commune (à jour au 2026-11-25)

**Priorités de la séance**, dans cet ordre, et aucun nouveau développement avant la fin :

1. **Conflits concurrents** : F9, F4, B1 en réel (Drive) ;
2. **Coupures réseau** : F3, F5 ;
3. **Expiration des sessions** : F10, mesure O1 (OneDrive) et `expires_in` des trois services ;
4. **iOS** (iPhone ou iPad, Safari) : ouvrir l'application, ouvrir un dossier Dropbox, ajouter une photo, enregistrer
   (F4) ; enregistrer **sur l'appareil** et vérifier que le fichier garde son extension `.ampliplan` et se rouvre
   (O4) ; connexion à un service depuis Safari (fenêtre de connexion autorisée ou bloquée) ; travail hors ligne
   puis retour du réseau. Type : réel, sur ton appareil ; je vérifie le résultat côté service.

Déjà fait en réel : F1 sur les trois services ; F2 et F7 sur Dropbox et Google Drive (avec photo et PDF).
**Séance du 2026-11-25 : les quatre priorités sont faites** (B1, F9, F4, F3, F5, F10, O1, iOS) ; résultats et
écarts S1 à S8 dans [tests-cloud-reels.md](tests-cloud-reels.md). Restent D1 à D6, F8, OneDrive F2/F7, F6, puis la
revérification iOS après correction de S1 et S2.

Leçons de la séance pour la suivante :
- Couper le Wi-Fi de l'ordinateur coupe aussi Claude : placer d'abord un enregistreur dans la page, puis relire son
  journal après la coupure.
- Le navigateur intégré bloque les fenêtres de connexion ouvertes sans clic humain, n'affiche pas `alert()` et
  refuse « Cet appareil » (`createWritable`).
- Chaque onglet a ses propres jetons ; un rechargement les efface.

1. **toi** : ouvrir `https://ampliplan.org/app/` dans le navigateur intégré, accepter « Recharger » si proposé, me
   dire « go ». **moi** : je place la mesure de la connexion OneDrive (O1) avant ta connexion.
2. **toi**, 3 clics de connexion d'affilée (Google Drive, OneDrive, Dropbox). **moi** : puis, seul :
   - revérifier F2 sur Google Drive (faux conflit corrigé, B1) et le README / les dates sur les trois services ;
   - F1, F2, F7 sur OneDrive ; F8 (transfert Dropbox → Drive) ;
   - surveiller la connexion OneDrive toutes les 5 minutes (O1).
3. **toi**, à mon signal, **retirer l'accès d'Ampliplan** dans la page de sécurité d'un service (lien dans la
   politique de confidentialité) pendant que le projet a des modifications non enregistrées, puis cliquer
   « Enregistrer » et te reconnecter (F10, partie rapide). La partie longue (expiration naturelle, environ 1 h)
   court pendant toute la séance. Analyse des jetons : [oauth-jetons.md](oauth-jetons.md).
4. **toi**, à mon signal, **couper le Wi-Fi** 10 secondes puis le rétablir, deux fois : F3 (coupure pendant les
   photos) et F5 (gros PDF ; je te demande avant d'envoyer 160 à 260 Mo dans tes comptes).
5. **toi**, sur ton **téléphone** : ouvrir le dossier d'essai Dropbox, ajouter une photo, enregistrer (F4, F9).
6. **toi**, dans **drive.google.com** : clic droit sur un `.ampliplan` → « Ouvrir avec » → Ampliplan (D1, D2), puis
   « Nouveau » → Ampliplan dans un sous-dossier (D5). **moi** : D3 et la vérification.
7. **toi**, avec un **second compte Google** : partager un fichier en lecture seule (D4) et ouvrir depuis ce compte
   (D6).
8. Plus tard, séparément : F6 (compte d'essai presque plein, jamais ton compte principal).

## Avant de commencer (toi)

- [ ] Google Cloud : onglet « Drive UI integration » rempli, `drive.install` déclarée, ton compte dans les
      utilisateurs de test.
- [ ] Microsoft Entra : seule `Files.ReadWrite.AppFolder`, plateforme SPA, redirection
      `https://ampliplan.org/app/oauth.html`.
- [ ] Dropbox : accès « App folder », les 3 permissions cochées, redirection identique, clients publics autorisés.
- [ ] Ouvrir `https://ampliplan.org/app/` dans le navigateur intégré et accepter « Recharger » si proposé.
- [ ] Dire « go » : je prépare le projet d'essai.

## Préparation (moi)

- [ ] Projet « Essai cloud (à supprimer) », **sans aucune donnée de client**, avec trois photos synthétiques
      générées (dont une de plus de 10 Mo).
- [ ] Pour F5 seulement : un PDF synthétique de **49 Mo** (l'import d'un PDF est limité à 50 Mo ; les 160 et 260 Mo
      prévus d'abord sont refusés). Il occupe cet espace dans ton compte jusqu'à ce que tu le supprimes : **je te
      demande avant**. Les envois par tranches au-delà de 150 Mo (Dropbox) et 250 Mo (OneDrive) ne sont donc
      atteignables que par une archive importée (F7), pas par un PDF seul.

## Scénarios

| # | Scénario | Toi | Moi | Type |
|---|---|---|---|---|
| F1 | Premier enregistrement en dossier | cliquer « Enregistrer ici » et accepter la connexion (1 fois par service) | lancer l'enregistrement, vérifier `project.json`, `README.txt`, `assets/` sur le site du service | réel |
| F2 | Modifier le schéma seul | — | modifier un circuit, enregistrer, vérifier que seules les dates de `project.json` changent | réel |
| F3 | Coupure pendant l'envoi des photos | **couper le Wi-Fi** au signal, puis le rétablir | lancer l'envoi, constater « En attente », vérifier que seules les photos manquantes repartent | réel |
| F4 | Deux appareils ajoutent une photo | **ouvrir le dossier sur un 2ᵉ appareil** (téléphone), ajouter une photo, enregistrer | côté ordinateur : ajouter l'autre photo, enregistrer, vérifier les 2 photos et la copie de conflit | réel (ou réel partiel avec 2 onglets, par moi seul) |
| F5 | Gros document | accepter l'espace utilisé ; couper le Wi-Fi pendant l'envoi | importer le PDF, suivre l'envoi par tranches, vérifier la taille finale | réel |
| F6 | Espace plein | fournir un **compte d'essai presque plein** (jamais ton compte principal) et t'y connecter | enregistrer, vérifier le message et que rien n'est perdu | réel |
| F7 | Import d'une archive `.ampliplan` | — | importer l'archive d'essai, comparer avec l'original | réel |
| F8 | Transfert Dropbox → Drive | accepter les 2 connexions | ouvrir le dossier Dropbox, l'enregistrer sur Drive, comparer, vérifier Dropbox intact | réel |
| F9 | Drive : version concurrente | (facultatif) enregistrer en même temps sur ton 2ᵉ appareil | provoquer la course avec 2 onglets, vérifier le conflit ou la copie | réel partiel |
| F10 | Travail prolongé : session expirée, modifications non enregistrées, reconnexion | rapide : **retirer l'accès** d'Ampliplan dans la page de sécurité du service, puis cliquer « Enregistrer » et accepter la reconnexion ; long : laisser l'onglet ouvert au-delà de la durée du jeton (Google environ 1 h, OneDrive 60 à 90 min, Dropbox [à vérifier]) | modifier le schéma et ajouter une photo **sans enregistrer** ; relever `expires_in` (jamais le jeton) ; à l'expiration ou au retrait : vérifier « en attente de connexion », aucune perte (schéma, photo, historique local), aucun envoi partiel du modèle ; après reconnexion : un seul enregistrement, documents déjà présents non renvoyés, pas de faux conflit ; recharger la page et vérifier que rien d'enregistré ne manque | réel (rapide) ; réel (long, si la séance dure assez) |
| D1 | Apparition dans « Ouvrir avec » | cliquer « Ajouter à « Ouvrir avec » de Drive » et accepter `drive.install` | vérifier sur drive.google.com (clic droit sur le `.ampliplan`) ; noter si une fiche Marketplace est exigée | réel |
| D2 | Ouvrir depuis Drive | cliquer « Ouvrir avec → Ampliplan » puis le bandeau (fenêtre de connexion) | vérifier le projet ouvert, l'adresse sans `state`, qu'un rechargement ne rouvre rien | réel |
| D3 | Enregistrer après ouverture | — | modifier, enregistrer, vérifier une version de plus, pas de doublon | réel |
| D4 | Fichier v1 ou en lecture seule | partager un fichier en lecture seule depuis **un autre compte** | ouvrir le v1, enregistrer, vérifier un nouveau fichier et l'original intact | réel |
| D5 | « Nouveau » dans un sous-dossier | Drive → Nouveau → Plus → Ampliplan dans un sous-dossier | premier enregistrement, vérifier l'emplacement ; noter toute erreur `drive.file` | réel |
| D6 | Fichier d'un autre compte | ouvrir depuis le **compte B** alors qu'Ampliplan est connecté au compte A | vérifier le message ou la connexion au bon compte | réel |

## À la fin

- [ ] Moi : remplir le tableau « 4. Résultats » et ouvrir une correction pour chaque écart.
- [ ] Toi : supprimer les fichiers d'essai dans les trois services, si tu le souhaites. **Ampliplan et moi ne
      supprimons rien à distance.**
- [ ] Toi : retirer les accès d'essai si tu veux repartir de zéro (liens dans la politique de confidentialité).

Ordre conseillé, pour regrouper tes interventions : F1 → F2 → F7 → F10 → F3 → F5 → F4 → F9 → F8 sur Dropbox et Drive
(OneDrive : F1 à F7), puis D1 → D2 → D3 → D5 → D4 → D6, puis F6 avec le compte d'essai plein.
