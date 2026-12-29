# Bêta publique et version stable : liste de contrôle

Mise à jour : 2026-12-29.

**État actuel** :

- dépôt **public** ; site et application sur **https://ampliplan.org** en HTTPS ; `voltaplan.org` y redirige ;
- CI, CI multi-OS, CodeQL, Secrets et Pages verts sur `main` (commit `1b7a870`) ;
- [notes de version 0.1.0](../versions/0.1.0.md) prêtes ;
- **0.1.0 publiée le 2026-12-29** (tag `v0.1.0`, commit `5622a17`) : installateur Windows de cette version essayé par le
  propriétaire avant la publication ; macOS et Linux non essayés.

Rapport de la phase de stabilisation : [RAPPORT-STABILISATION.md](RAPPORT-STABILISATION.md). Audit de publication
(GO, sans point bloquant) : [PUBLICATION-AUDIT.md](PUBLICATION-AUDIT.md).

**Rien de ce qui suit n'est fait sans l'autorisation explicite du propriétaire** : release, dépense, suppression de
données distantes, DNS.

## A. Bloquant pour la bêta publique

| # | Point | État | Qui |
|---|---|---|---|
| A1 | Le site s'ouvre en HTTPS depuis un réseau **sans** filtrage, application sur `/app/`, guide, installation en PWA | **fait** (essais réels, 2026-12-09, puis téléphones) | — |
| A2 | **Enregistrer, rouvrir et réenregistrer** un projet v2 dans un vrai Chrome (Windows), puis un vrai Firefox et un vrai Safari ; ouvrir un ancien fichier v1 et vérifier la conversion | **fait pour Chrome et Firefox** (essais réels, 2026-12-09) ; **Safari sur Mac non essayé** | propriétaire : accepter cette limite ou l'essayer |
| A3 | **Un téléphone Android et un iPhone** : ouverture, installation en PWA, prise de photo du tableau, hors ligne, mise à jour de la PWA sans perte | **fait** (essais réels, 2026-12-10 au 2026-12-29 ; détail et limites : [validation-plateformes.md](../validation-plateformes.md#6-essais-réels-du-propriétaire)) | propriétaire |
| A4 | Mentions de la bêta : « aide au dessin et à la vérification, pas de certification » visible (README, site, application, dossier) | **fait** | — |
| A5 | Assistant IA affiché comme **expérimental** tant que l’évaluation réelle n’est pas faite (A6) | **fait** (titre et menu, FR, NL, EN) | — |
| A6 | **Évaluation réelle minimale** de la lecture des photos : au moins 10 tableaux anonymisés, 1 ou 2 modèles, taux d'informations inventées mesuré ([assistant-evaluation.md](../assistant-evaluation.md)) | **reporté** par le propriétaire (2026-12-09) : l'IA est livrée « expérimentale » | propriétaire |
| A7 | **Installateurs de bureau** : présentés comme « aperçu non signé » (décision du 2026-12-09) ; installation, double-clic et une fenêtre par projet essayés sous Windows | **fait pour Windows** ; macOS et Linux construits, non essayés | — |
| A8 | **Stockage cloud** : au moins un fournisseur validé avec de vrais comptes | **fait** pour Google Drive, OneDrive et Dropbox (essais réels du 2026-11-24 et du 2026-11-25, dossiers de projet et archives : [tests-cloud-reels.md](../tests-cloud-reels.md) ; opérationnels, confirmé par le propriétaire le 2026-12-29) | — |
| A9 | Bouton « Sponsor » : inscription à GitHub Sponsors faite, sinon retirer ou remplacer la ligne de `FUNDING.yml` | **fait** (page GitHub Sponsors active, vérifiée le 2026-12-07) | — |
| A10 | Activer *Private vulnerability reporting*, *Secret scanning* et *Push protection* dans les réglages du dépôt | **fait** le 2026-12-07 : *Private vulnerability reporting* (contact privé de PRIVACY.md et SECURITY.md), *Secret scanning* et *Push protection* activés | — |

## Publication de la 0.1.0 : étapes du jour (faites le 2026-12-29)

Dans cet ordre ; les étapes 4 et 6 demandent chacune l'**accord explicite** du propriétaire.

1. Fusionner les PR retenues ; vérifier que tous les contrôles de `main` sont verts sur le commit choisi.
2. Vérifier la date de la 0.1.0 dans `CHANGELOG.md` (2026-12-29) : la corriger si la publication a lieu un autre jour.
3. Répétition : lancer `release.yml` à la main (installateurs seulement, aucune release) ; le dernier passage datait du
   2026-11-24.
4. Créer le tag `v0.1.0`. `release.yml` construit alors les installateurs et crée une release **brouillon**.
5. Dans le brouillon : remplacer le texte par les notes de version, cocher *pre-release* si voulu, vérifier que chaque
   installateur est joint séparément, puis installer celui de Windows une fois.
6. Publier la release.
7. Mettre à jour le README (« aucun installateur n'est encore publié ») et la page du site qui parle des installateurs.

## B. Bloquant pour la version stable

| # | Point |
|---|---|
| B1 | **Relecture réglementaire** du catalogue et de la matrice par un expert RGIE ou un organisme agréé ; numéros d'articles vérifiés ; règles sorties de « à relire » |
| B2 | **Relecture juridique** de [CONDITIONS.md](../CONDITIONS.md) et de la phrase de responsabilité des rapports (juriste belge) ; RGPD (rôle du projet). Le 2026-12-07, le propriétaire a décidé de publier la 0.1.0 sans cette relecture et a retiré la mention « à faire relire par un juriste » des conditions ; la relecture reste souhaitable avant la version stable |
| B3 | **Évaluation IA complète** : au moins 30 tableaux, comparaison de fournisseurs, seuils validés (proposition dans assistant-evaluation.md, § 11) |
| B4 | **Validation par plateforme** complète : 7 plateformes de [validation-plateformes.md](../validation-plateformes.md), dont l'éviction des données sur Safari et iOS |
| B5 | **Cloud** : les 4 fournisseurs testés avec de vrais comptes, dont les erreurs réelles de quota, les gros fichiers et la CSP OneDrive (`*.1drv.com`, `*.sharepoint.com`) ; vérification de la marque Google pour une publication hors mode test |
| B6 | **Bureau (Tauri)** : écriture atomique (branche `tauri-ecriture-atomique-v2`, compilée et `cargo test` 12/12 sur 3 systèmes) **testée dans l'application installée** puis intégrée ; installateurs signés au moins pour Windows (SignPath Foundation, gratuit pour l'open source **[à vérifier]**) |
| B7 | **Performances mobiles** du format v2 (ouverture, enregistrement, migration) sur un appareil d'entrée de gamme ; plafonds F5 ajustés aux mesures |
| B8 | **Dossier PDF** : vérifié par un organisme agréé sur une vraie réception ; page « Portée de l'analyse » (règles non évaluées, hypothèses) |
| B9 | **Ergonomie mobile** : écran de relevé pour téléphone, zoom à deux doigts, cibles tactiles d'au moins 44 px (17 boutons trop petits relevés en émulation), réglages du tableau qui se superposent au dessin |

## C. Amélioration ultérieure

- Plans d'architecte, documents existants (anciens schémas, PDF) et génération du plan de position par l'assistant.
- Dossiers cloud (F8) pour Google Drive, Dropbox et GitHub ; ouverture d'un répertoire local.
- Interface « Vérifier l'intégrité » et indicateur de progression des copies.
- Message à l'utilisateur quand le navigateur est plein pendant l'ajout d'une photo (aujourd'hui, seule l'image
  réduite est gardée, sans le dire).
- Nettoyage des fichiers temporaires laissés par une interruption sous Tauri.
- Allemand complet ; autres pays (architecture prête).
- Accessibilité (lecteurs d'écran, contrastes) à évaluer.
- Indication « appui long » au lieu de « clic droit » sur un écran tactile.

## Réglages GitHub et branches (pour mémoire)

- Ruleset `main` actif : historique linéaire (aucun commit de fusion). Toutes les intégrations sont faites par
  rebase.
- Branches : seules `main` et `tauri-ecriture-atomique-v2` (en attente de l'essai dans l'application installée) restent. Les anciennes branches (`tauri-ecriture-atomique`, `eval/protocole-ia-photos`, `worktree-agent-…`) ont été **supprimées** le 2026-11-24, après leur intégration.
