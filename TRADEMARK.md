# Nom et logo d'Ampliplan

> Politique du titulaire, pas un avis juridique. **[à faire relire]** avant une première release officielle.

Le **code** d'Ampliplan est libre, sous [AGPL-3.0-only](LICENSE) : vous pouvez l'utiliser, l'étudier, le modifier et
le redistribuer, y compris dans une version modifiée. Le **nom** « Ampliplan » et le **logo**, eux, désignent la
version publiée par son auteur. Comme Firefox, Thunderbird ou Inkscape, Ampliplan sépare donc les deux : une version
modifiée est libre, mais elle porte un autre nom et un autre logo. Ainsi, personne ne confond une copie modifiée avec
la version d'origine.

L'AGPL le permet expressément : son § 7 e) autorise à refuser les droits sur les noms et marques.

## Ce qui est concerné

- Le nom « Ampliplan », seul ou dans une expression qui pourrait faire croire à la version officielle.
- Le logo et les icônes, dans tous leurs formats :
  - `docs/brand/logo/` et `docs/brand/social/` ;
  - `docs/assets/logo-google-oauth-120.png` ;
  - les icônes de `public/`, de `site/` et de `src-tauri/icons/` ;
  - l'image de partage `site/social.png`.
  
  Leur licence est [`LICENSES/LicenseRef-Ampliplan-Brand.txt`](LICENSES/LicenseRef-Ampliplan-Brand.txt), et la liste
  exacte des fichiers est dans [`REUSE.toml`](REUSE.toml).

La charte graphique (`docs/brand/BRAND-GUIDELINES.md`), les jetons de couleur et le reste du code restent sous AGPL.
Les copies de ces fichiers obtenues avant le 8 décembre 2026 sous AGPL le restent pour qui les a obtenues.

Le nom et le logo ne sont pas enregistrés comme marque à ce jour. Sans enregistrement, la protection légale du nom
est limitée : cette page exprime surtout l'intention du titulaire. Les fichiers du logo, eux, sont protégés par le
droit d'auteur.

## Permis sans demande

- **Parler d'Ampliplan** : articles, tutoriels, comparatifs, cours, présentations, liens vers le projet, en
  utilisant le nom et le logo tels quels.
- **Montrer l'application officielle** : captures d'écran et vidéos.
- **Redistribuer une version officielle sans la modifier** : celle publiée sur ampliplan.org ou dans les
  releases du dépôt.
- **Dire d'où vient une version modifiée**, de façon factuelle : « basé sur Ampliplan », « dérivé d'Ampliplan »,
  « compatible avec les fichiers .ampliplan ». Le nom doit rester plus discret que celui de votre version, et le
  logo d'Ampliplan ne doit pas y figurer.

## Demande un accord écrit

- **Distribuer ou mettre en ligne une version modifiée** sous le nom « Ampliplan » ou avec son logo. Corriger ou
  traduire, c'est déjà modifier.
- **Utiliser le nom ou le logo dans un autre produit**, un service, un nom de domaine, un nom de compte ou un
  nom de paquet.
- **Modifier le logo** : couleurs, proportions, ajout d'éléments.
- **Laisser croire à un partenariat, un soutien ou une certification**. Ampliplan n'est d'ailleurs certifié
  conforme au RGIE par aucun organisme.

## Faire une version modifiée

1. **Changez le nom** : `codemeta.json` (`name`), `src/brand.ts`, le manifeste web, `src-tauri/tauri.conf.json`.
2. **Remplacez les icônes et le logo** : les fichiers listés plus haut.
3. **Gardez les mentions de copyright et de licence** exigées par l'AGPL : voir
   [docs/legal/fork-compliance.md](docs/legal/fork-compliance.md).

## Contact

Pour une demande d'accord, ouvrez un ticket sur le dépôt :
<https://github.com/SebastienBatteur/ampliplan/issues>.

---

*English summary.* The Ampliplan source code is free software (AGPL-3.0-only). The Ampliplan name and logo are not:
you may use them unmodified to refer to or write about Ampliplan, to show the official application, and to
redistribute unmodified official releases. A modified version must use its own name and logo (AGPL-3.0 § 7 e).
Any other use requires prior written permission.
