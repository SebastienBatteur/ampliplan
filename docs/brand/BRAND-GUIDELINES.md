# Ampliplan — Charte graphique

**Version :** 0.3 — brouillon à valider  
**Date :** 7 décembre 2026  
**Périmètre :** identité visuelle, site, application, PWA, documentation et communication.

![Logo Ampliplan](logo/ampliplan-horizontal-light.svg)

## 1. Identité de marque

Ampliplan est un logiciel open source de conception d'installations électriques domestiques belges : schéma unifilaire, plan de position, tableau et contrôles RGIE. Son identité doit exprimer la précision, la simplicité, la fiabilité et l'accessibilité.

- Nom public : **Ampliplan**, avec une seule majuscule.
- Identifiant technique : `ampliplan`.
- Ton : professionnel, pédagogique, clair, inclusif, sans promesse de conformité automatique absolue.

### 1.1 Signature

La signature dit ce qui distingue le projet : le RGIE belge, le logiciel libre et le travail hors ligne.

| Langue | Signature | Statut |
|---|---|---|
| Français | Vos schémas RGIE, libres et hors ligne | Proposée |
| Néerlandais | Je AREI-schema's, vrij en offline | Proposée, à faire relire |
| Anglais | Belgian electrical plans, free and offline | Proposée |
| Allemand | À rédiger avec un germanophone | À faire |

Le nom et le logo restent soumis à une vérification d'antériorité. Cette charte ne constitue pas une autorisation juridique d'exploitation.

## 2. Logo

Le logo représente une pièce vue en plan, avec son ouverture, et un symbole de prise contre le mur : le plan de position d'une installation domestique. Le symbole est simplifié pour l'icône ; ce n'est pas le symbole normatif et il ne doit pas le remplacer dans les schémas.

Le logo n'utilise ni éclair ni lettre, et sa couleur dominante est le vert : ces trois choix le séparent des logos des outils concurrents relevés le 7 décembre 2026.

### 2.1 Versions

| Version | Fichier | Usage |
|---|---|---|
| Icône | `logo/ampliplan-icon.svg` | Application, PWA, avatar |
| Horizontal, fond clair | `logo/ampliplan-horizontal-light.svg` | En-tête web, documentation |
| Horizontal, fond sombre | `logo/ampliplan-horizontal-dark.svg` | Thème sombre, bannières |
| Monochrome | `logo/ampliplan-monochrome.svg` | Impression, gravure, documents techniques |
| Petite taille | `icons/favicon.svg` | Favicon et tout usage sous 24 px |
| Vertical, fond clair | `logo/ampliplan-vertical-light.svg` | Affiches, présentations |
| Vertical, fond sombre | `logo/ampliplan-vertical-dark.svg` | Affiches, présentations sur fond sombre |

La version verticale reprend l'icône et le mot-symbole du logo horizontal, sans les redessiner : nom centré sous l'icône, à 25 % de la largeur de l'icône (même écart qu'au § 2.2).

### 2.2 Mot-symbole

- Police : Inter SemiBold (600), vectorisée dans les fichiers SVG.
- Hauteur des capitales : 45 % de la hauteur de l'icône.
- Écart entre l'icône et le nom : 25 % de la largeur de l'icône.
- Approche : −0,01 em.
- Couleur : Ink `#14251F` sur fond clair, Dark Text `#F1F7F3` sur fond sombre.
- Le nom n'est jamais écrit en vert citron ni en capitales intégrales.

### 2.3 Géométrie et protection

- Conserver les proportions 1:1 de l'icône, ses arrondis et les rapports entre les traits.
- Zone de protection : 12,5 % de la largeur de l'icône sur chaque côté.
- Taille minimale : 24 px pour l'icône, 120 px de large pour le bloc horizontal, 8 mm pour l'icône imprimée.
- Sous 24 px, utiliser la variante petite taille, dont les traits sont plus épais. Elle a été dessinée pour 16 px et doit encore être contrôlée dans un vrai onglet de navigateur.
- Ne pas étirer, incliner, ajouter d'ombre, de dégradé ou de contour décoratif, ni modifier les couleurs.
- Sur un fond proche de l'émeraude, utiliser la version monochrome ou laisser un espace neutre autour de l'icône.

## 3. Palette chromatique

### 3.1 Couleurs de marque

| Nom | HEX | RGB | Usage |
|---|---|---|---|
| Ampli Emerald | `#0B795F` | 11, 121, 95 | Fond du logo, navigation, actions principales |
| Ampli Lime | `#D3D93E` | 211, 217, 62 | Accent du logo, mise en évidence ponctuelle |
| Ampli White | `#FFFFFF` | 255, 255, 255 | Cadre du logo, surfaces claires |

Les couleurs sont définies d'abord en quadrichromie, puis traduites pour l'écran : chaque valeur HEX de cette charte est reproductible en impression CMJN sur papier couché (voir § 3.6).

Le citron est un accent. Il ne sert jamais de couleur de texte sur fond clair, et un texte posé sur du citron est toujours sombre.

Les couleurs de marque ne remplacent jamais les couleurs normatives des conducteurs.

### 3.2 Palette complémentaire

| Nom | HEX | Usage |
|---|---|---|
| Emerald Deep | `#055D45` | Survol des actions principales, focus en thème clair |
| Emerald Bright | `#34B48B` | Actions principales en thème sombre |
| Emerald Tint | `#EAF5F0` | Sélection et surfaces légères |
| Ink | `#14251F` | Texte principal en thème clair |
| Muted | `#58665E` | Texte secondaire en thème clair |
| Canvas | `#F7F9F8` | Fond de l'application |
| Border | `#DCE5E1` | Séparateurs décoratifs |
| Control Border | `#7C8C84` | Contour des champs en thème clair |
| Dark Canvas | `#101C18` | Fond en thème sombre |
| Dark Surface | `#192B24` | Panneaux en thème sombre |
| Dark Border | `#3B5147` | Séparateurs en thème sombre |
| Dark Text | `#F1F7F3` | Texte principal en thème sombre |
| Dark Muted | `#A9BDB3` | Texte secondaire en thème sombre |

### 3.3 Couleurs fonctionnelles

| État | Texte et icône, thème clair | Fond, thème clair | Texte et icône, thème sombre |
|---|---|---|---|
| Succès | `#136335` | `#DCFCE7` | `#86EFAC` |
| Avertissement | `#93420F` | `#FEF3C7` | `#FCD34D` |
| Erreur | `#BA2423` | `#FEE2E2` | `#FCA5A5` |
| Information | `#2953A1` | `#DBEAFE` | `#93C5FD` |
| Neutre | `#475566` | `#F1F5F9` | `#CBD5E1` |

### 3.4 Marque et verdict

Le vert de marque ne doit jamais se lire comme un résultat de contrôle.

- L'émeraude plein est réservé aux boutons et à la navigation. Il n'est jamais utilisé pour afficher un résultat.
- Un résultat s'affiche en pastille : contour, fond teinté, icône et libellé. Une pastille ne ressemble pas à un bouton.
- Chaque résultat a sa forme, pour rester lisible sans la couleur.

| Résultat RGIE | Forme | Couleur |
|---|---|---|
| Conforme selon les règles vérifiées | Coche dans un cercle | Succès |
| Non-conformité détectée | Croix dans un octogone | Erreur |
| Information manquante | Point d'interrogation dans un cercle | Avertissement |
| Règle non évaluée | Tiret dans un cercle | Neutre |

### 3.5 Contrastes calculés

Rapports calculés selon la formule WCAG 2.x le 7 décembre 2026.

| Combinaison | Rapport | Seuil visé |
|---|---:|---:|
| Blanc sur Ampli Emerald | 5,4:1 | 4,5:1 |
| Ampli Lime sur Ampli Emerald | 3,5:1 | 3:1 |
| Ink sur Ampli Lime | 10,5:1 | 4,5:1 |
| Ink sur Canvas | 15,1:1 | 4,5:1 |
| Muted sur Canvas | 5,7:1 | 4,5:1 |
| Control Border sur blanc | 3,5:1 | 3:1 |
| Blanc sur Emerald Deep | 7,9:1 | 4,5:1 |
| Dark Text sur Dark Canvas | 16,1:1 | 4,5:1 |
| Dark Muted sur Dark Surface | 7,5:1 | 4,5:1 |
| Ink sur Emerald Bright | 6,1:1 | 4,5:1 |
| Emerald Bright sur Dark Surface | 5,7:1 | 3:1 |
| Succès, thème clair | 6,7:1 | 4,5:1 |
| Avertissement, thème clair | 6,2:1 | 4,5:1 |
| Erreur, thème clair | 5,1:1 | 4,5:1 |
| Information, thème clair | 6,1:1 | 4,5:1 |
| Neutre, thème clair | 7,0:1 | 4,5:1 |

Les couleurs fonctionnelles du thème sombre dépassent toutes 7:1 sur Dark Surface. Les états survol, désactivé et sélection ne sont pas encore mesurés.

### 3.6 Impression CMJN

Valeurs de référence pour l'impression offset sur papier couché (profil FOGRA39). Elles sont à transmettre telles quelles à l'imprimeur, qui ne doit pas reconvertir les valeurs écran.

| Couleur | HEX | C | M | J | N |
|---|---|---:|---:|---:|---:|
| Ampli Emerald | `#0B795F` | 85 | 20 | 65 | 25 |
| Ampli Lime | `#D3D93E` | 25 | 0 | 85 | 0 |
| Emerald Deep | `#055D45` | 90 | 30 | 75 | 40 |
| Muted | `#58665E` | 65 | 45 | 55 | 30 |
| Control Border | `#7C8C84` | 55 | 35 | 45 | 10 |
| Emerald Tint | `#EAF5F0` | 10 | 0 | 8 | 0 |
| Succès | `#136335` | 85 | 25 | 90 | 40 |
| Avertissement | `#93420F` | 15 | 75 | 100 | 40 |
| Erreur | `#BA2423` | 0 | 95 | 85 | 25 |
| Information | `#2953A1` | 90 | 70 | 0 | 0 |
| Neutre | `#475566` | 70 | 50 | 35 | 40 |
| Texte et nom du logo | — | 0 | 0 | 0 | 100 |

- Le texte imprimé et le nom du logo sont en noir seul (N 100 %), pas en Ink : un texte composé de quatre encres devient flou au moindre défaut de repérage.
- L'encrage total reste sous 300 % pour toutes les couleurs ; le maximum est Succès, à 240 %.
- Les couleurs du thème sombre et Emerald Bright sont réservées à l'écran et n'ont pas de valeur d'impression.
- Sur papier non couché, toutes les couleurs sortent plus ternes : demander une épreuve.
- Quand la couleur n'est pas fiable (photocopie, impression de bureau, gravure), utiliser le logo monochrome.
- Ces valeurs viennent d'une simulation par profil ICC ; seule une épreuve de l'imprimeur fait foi.

## 4. Typographie

**Inter** pour l'interface et les titres ; **IBM Plex Mono** pour les références techniques, les valeurs et les extraits de code. Utiliser des distributions sous licence libre, conserver leurs notices et auto-héberger les fichiers.

| Élément | Taille | Graisse | Interligne |
|---|---:|---:|---:|
| Titre marketing | 40 px | 700 | 1,15 |
| H1 application | 28 px | 700 | 1,25 |
| H2 | 22 px | 600 | 1,3 |
| H3 | 18 px | 600 | 1,4 |
| Texte courant | 16 px | 400 | 1,5 |
| Interface compacte | 14 px | 400–500 | 1,45 |
| Annotation secondaire | 12 px | 400 | 1,4 |
| Valeur technique | 14 px | 500 | 1,45 |

Prévoir des chiffres tabulaires pour les tableaux et les mesures. Respecter les accents et les caractères des quatre langues prises en charge. Ne pas utiliser de capitales intégrales pour les longs textes.

## 5. Design system

- Grille d'espacement : 4, 8, 12, 16, 24, 32, 48, 64 px.
- Rayons : 6 px pour les champs, 8 px pour les boutons, 12 px pour les cartes, 16 px pour les dialogues.
- Icônes : style linéaire, grille 24 px, trait de 2 px ; bibliothèque proposée : Lucide.
- Bouton primaire : fond émeraude, texte blanc ; survol en Emerald Deep.
- Bouton secondaire : fond neutre, texte émeraude foncé, bordure visible.
- Action destructive : rouge fonctionnel, avec confirmation lorsque l'action est irréversible.
- Focus clavier : contour visible de 2 px, décalé de 2 px ; la couleur s'adapte au fond.
- Cibles tactiles : au moins 44 × 44 px.
- Animations : 120 à 200 ms ; respecter `prefers-reduced-motion`.
- Aucune action importante n'est accessible uniquement au survol.

Inter et Lucide sont des choix sûrs et libres, mais très répandus. La reconnaissance de la marque repose donc sur le logo et sur la couleur.

## 6. Tokens CSS

Les tokens de marque sont invariants. Les tokens sémantiques changent selon le thème. Le thème initial suit la préférence du système, avec un choix manuel possible.

En thème sombre, la couleur primaire reste un émeraude, éclairci pour le contraste. Le citron sert au focus et aux accents.

```css
:root {
  color-scheme: light;
  --brand-emerald: #0B795F;
  --brand-lime: #D3D93E;
  --brand-white: #FFFFFF;
  --bg: #F7F9F8;
  --surface: #FFFFFF;
  --text: #14251F;
  --text-muted: #58665E;
  --border: #DCE5E1;
  --control-border: #7C8C84;
  --primary: #0B795F;
  --on-primary: #FFFFFF;
  --primary-hover: #055D45;
  --accent: #D3D93E;
  --on-accent: #14251F;
  --selection: #EAF5F0;
  --focus: #055D45;
  --success: #136335;
  --warning: #93420F;
  --danger: #BA2423;
  --info: #2953A1;
  --neutral: #475566;
  --font-ui: Inter, system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', monospace;
  --radius-control: 8px;
  --radius-card: 12px;
}
```

```css
[data-theme="dark"] {
  color-scheme: dark;
  --bg: #101C18;
  --surface: #192B24;
  --text: #F1F7F3;
  --text-muted: #A9BDB3;
  --border: #3B5147;
  --control-border: #82998D;
  --primary: #34B48B;
  --on-primary: #14251F;
  --primary-hover: #3DBE94;
  --accent: #D3D93E;
  --on-accent: #14251F;
  --selection: #23483A;
  --focus: #D3D93E;
  --success: #86EFAC;
  --warning: #FCD34D;
  --danger: #FCA5A5;
  --info: #93C5FD;
  --neutral: #CBD5E1;
}
```

## 7. Application de conception électrique

### 7.1 Espace de travail

- Priorité au dessin : panneaux repliables, outils regroupés par fonction, grille discrète.
- Sélection : contour identifiable, poignées et état explicite ; la couleur normative d'un conducteur sélectionné ne change pas.
- Symboles électriques : respecter les conventions applicables au pays et au type de document ; ne pas les styliser pour les rapprocher du logo.
- Les couleurs de phase, de neutre et de protection dépendent du référentiel technique, jamais de la palette de marque.
- Distinguer visuellement les avertissements réglementaires, les erreurs de manipulation et les erreurs de données.
- Prévoir le zoom, la navigation au clavier et une alternative accessible au glisser-déposer.

### 7.2 Rapports et exports

- Fond blanc, texte sombre, logo discret ; schémas lisibles en niveaux de gris.
- Chaque dossier porte un titre, la référence du projet, la date, la version du logiciel et le référentiel réglementaire utilisé.
- Les contrôles non réalisés et les limites de l'analyse sont indiqués.
- Pas d'aplats de marque gourmands en encre.
- Les schémas exportés ne dépendent pas du thème de l'interface.

### 7.3 Coupures de page à l'impression

Ces règles valent pour les dossiers imprimés, les exports PDF et la documentation.

- Un titre n'est jamais laissé seul en bas de page : il reste avec le début du contenu qu'il annonce.
- Un tableau court, un schéma, une légende, un bloc de code ou une pastille de résultat ne sont pas coupés entre deux pages.
- Un tableau trop long pour une page peut être coupé, mais jamais au milieu d'une ligne, et son en-tête est répété en haut de chaque page.
- Un paragraphe coupé garde au moins trois lignes de chaque côté de la coupure.
- Un schéma et son cartouche restent sur la même page.
- Chaque page porte son numéro et le nombre total de pages.
- Contrôler la mise en page en A4 portrait, et en A3 paysage pour les schémas.

## 8. Site et communication

Utiliser des captures réelles de l'application, des schémas et des illustrations techniques sobres. Préférer des fonds neutres, clairs ou sombres, avec l'émeraude comme couleur structurante et le citron comme accent ponctuel. Éviter les éclairs génériques, les effets 3D et les visuels trompeurs sur les capacités du logiciel.

- GitHub : logo, nom, description et bannière cohérents.
- Réseaux sociaux : icône seule pour l'avatar, bloc horizontal pour la bannière.
- Documentation : titres structurés, tableaux lisibles, blocs de code en police à chasse fixe.
- Mention « by SBG Energy » : facultative, secondaire, à valider selon la gouvernance du projet.

## 9. Accessibilité

Cible : WCAG 2.2 niveau AA.

- Contraste minimal de 4,5:1 pour le texte courant, de 3:1 pour le grand texte et les composants graphiques nécessaires à la compréhension.
- Les logos bénéficient d'une exception de contraste ; les textes et les boutons associés n'en bénéficient pas.
- Vérifier les états survol, focus, désactivé, sélection et erreur dans les deux thèmes.
- Tester à 200 % de zoom, sur mobile, au clavier et avec un lecteur d'écran.
- La couleur n'est jamais le seul vecteur d'une information.

## 10. Livrables graphiques

| Fichier | État |
|---|---|
| `BRAND-GUIDELINES.md` | Livré (ce document) |
| `logo/ampliplan-icon.svg` | Livré |
| `logo/ampliplan-horizontal-light.svg` | Livré |
| `logo/ampliplan-horizontal-dark.svg` | Livré |
| `logo/ampliplan-monochrome.svg` | Livré |
| `icons/favicon.svg` | Livré, à contrôler en 16 px |
| `icons/favicon.ico` (16, 32, 48 px) | Livré |
| `icons/apple-touch-icon.png` (180 px) | Livré |
| `icons/icon-192.png`, `icons/icon-512.png` | Livrés |
| `icons/maskable-512.png` | Livré |
| `logo/ampliplan-vertical-light.svg`, `logo/ampliplan-vertical-dark.svg` | Livrés le 8 décembre 2026 |
| `tokens/brand.css`, `tokens/brand.json` | Livrés le 8 décembre 2026, d'après le § 6 et l'application |
| `site/social.png` (1280 × 640 px), source `social/social-preview.html` | Livré le 8 décembre 2026 ; à téléverser aussi comme « Social preview » du dépôt GitHub |
| Avatar des réseaux sociaux | `public/icons/icon-512.png` (icône seule, § 8) |

## 11. Gouvernance et migration

- Séparer la licence du code source de la politique d'utilisation du nom et du logo ; faire valider cette politique avant publication. *Fait le 8 décembre 2026 : [TRADEMARK.md](../../TRADEMARK.md) ; validation juridique à faire.*
- Vérifier les antériorités verbales et figuratives avant l'adoption définitive.
- Conserver la compatibilité des archives `.voltaplan` ; ne pas renommer aveuglément les identifiants internes, les schémas de données ou les API.
- Prévoir les redirections, les métadonnées SEO, la documentation, les manifestes PWA et les tests de non-régression.
- Centraliser les couleurs et les styles dans les tokens ; éviter les valeurs de marque dispersées dans le code.
- Toute évolution du logo ou de la palette est versionnée et revue.

### 11.1 Ordre de travail

1. Vérifier l'antériorité du nom et du logo.
2. Valider le logo et sa variante petite taille.
3. Produire les tokens et les appliquer à l'application.
4. Produire le logo vertical et les visuels de communication.

## 12. Critères de validation

- [ ] Nom et logo vérifiés juridiquement.
- [ ] Comparaison visuelle faite avec les logos de tous les outils concurrents recensés.
- [ ] Variante petite taille contrôlée en 16 px dans un navigateur.
- [ ] Signatures néerlandaise et allemande relues par des locuteurs natifs.
- [ ] Épreuve d'impression CMJN contrôlée sur papier couché.
- [ ] Contrastes des états interactifs vérifiés dans les deux thèmes.
- [ ] Pastilles de résultat RGIE testées sans la couleur.
- [ ] Interface mobile et navigation au clavier testées.
- [ ] Exports électriques et PDF lisibles en niveaux de gris, coupures de page contrôlées.
- [ ] Compatibilité des anciens projets préservée.
- [x] Licences des polices et des icônes, et politique de marque, documentées (`THIRD-PARTY-LICENSES.txt`, `TRADEMARK.md`).

**Statut :** le logo, ses déclinaisons et les trois couleurs de marque sont dessinés et livrés. Le reste est une proposition de design system à valider. Aucun audit juridique ni test d'interface n'a été effectué dans le cadre de cette charte.

## 13. Mise en œuvre dans le dépôt

Relevé le 8 décembre 2026. Dans le dépôt, les icônes de la charte (`icons/`) sont dans `public/` et `site/`.

| Point de la charte | Où | État |
|---|---|---|
| Logo, icônes, palette (§ 2, § 3) | `public/`, `site/`, `src-tauri/icons/`, `src/styles.css`, `site/style.css` | Appliqués |
| Polices Inter et IBM Plex Mono, auto-hébergées (§ 4) | `src/fonts.css`, `site/style.css`, workflow Pages | Appliquées ; licence OFL-1.1 listée dans `THIRD-PARTY-LICENSES.txt` et copiée dans `fonts/` du site |
| Jetons, rayons, focus, contour des champs (§ 5, § 6) | `src/styles.css` | Appliqués |
| Choix manuel du thème (§ 6) | Barre d'outils (grand écran), menu ⋯ (petit écran) | Appliqué |
| Icônes Lucide (§ 5) | Interface de l'application | Appliquées ; les symboles électriques du dessin ne changent pas |
| Pastilles de résultat RGIE (§ 3.4) | Panneau Contrôle RGIE (`src/ui/StatusBadge.tsx`) | Appliquées à l'écran ; le dossier imprimé garde ses libellés texte |
| Échelle typographique (§ 4) | — | Pas appliquée à toute l'interface : les tailles actuelles sont gardées pour ne pas déplacer les écrans |
| Cibles tactiles de 44 px (§ 5) | — | À vérifier écran par écran |
| Nom et logo hors AGPL (§ 11) | `TRADEMARK.md`, `LICENSES/LicenseRef-Ampliplan-Brand.txt`, `REUSE.toml` | Appliqué ; politique à faire relire |
| Signatures (§ 1.1) | — | Pas publiées : le néerlandais est à faire relire, l'allemand à rédiger |

