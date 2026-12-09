/**
 * Section « Apprendre l'électricité » du site : pages produites à partir des sources de learn/ (articles, rubriques,
 * lexique) et des exercices de tools/learn/exercices/. Le schéma unifilaire de chaque exercice est dessiné par le
 * moteur d’Ampliplan lui-même (src/unifilar), comme dans l'application.
 *
 *   npm run learn:build   → site/apprendre/*.html (pages versionnées ; test/learn.test.ts vérifie qu'elles sont à jour)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { layoutUnifilar } from '../../src/unifilar/layout';
import { Symbol } from '../../src/unifilar/symbols';
import { computeNumbering, createNode, emptyProject } from '../../src/model/tree';
import { makeLabelFn } from '../../src/ui/labels';
import { translate } from '../../src/i18n';
import type { ElNode } from '../../src/model/types';
import type { AlertMeta, ArticleMeta, ExerciseModule, LexEntry, MakeNode, Rubrique } from './types';
import { TRANSPARENCY_FILE, transparencyBody } from './transparency';
import { BE_RULES } from '../../src/rules/be/catalog';
import { requirementOfRule } from '../../src/regulations';
import { LANGS, STR, learnDir, type Lang } from './i18n';

export const BASE = 'https://ampliplan.org/apprendre/';
const LANG = 'fr';
const SITE = 'https://ampliplan.org/';
/** Adresse publique des pages « Apprendre » d'une langue. */
const baseOf = (lang: Lang) => SITE + learnDir(lang);
/** Chemin relatif vers la racine du site depuis une page « Apprendre » de la langue. */
const rootOf = (lang: Lang) => (lang === 'fr' ? '../' : '../../');

export interface Article extends ArticleMeta {
  slug: string;
  body: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * Retire les balises d'un texte. Répété jusqu'à ce que rien ne change : un retrait en une passe laisserait une balise
 * reconstituée (« <scr<b>ipt> » donne « <script> »). Un « < » resté seul est ensuite échappé par esc() là où il sort.
 */
export function stripTags(s: string): string {
  let prev: string;
  do {
    prev = s;
    s = s.replace(/<[^>]+>/g, '');
  } while (s !== prev);
  return s;
}
/** Texte d'un champ qui peut contenir du HTML simple (liens, <strong>) : retiré pour les attributs et les données. */
const plain = (s: string) => stripTags(s).replace(/&nbsp;/g, ' ');

export function readArticles(root: string, lang: Lang = LANG): Article[] {
  const dir = join(root, 'learn', lang);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.html'))
    .map((f) => {
      const src = readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n');
      const m = /^<!--\s*(\{[\s\S]*?\})\s*-->\n?/.exec(src);
      if (!m) throw new Error(`learn/${lang}/${f} : en-tête JSON absent`);
      let meta: ArticleMeta;
      try {
        meta = JSON.parse(m[1]);
      } catch (e) {
        throw new Error(`learn/${lang}/${f} : en-tête JSON invalide (${(e as Error).message})`, { cause: e });
      }
      return { ...meta, slug: f.replace(/\.html$/, ''), body: src.slice(m[0].length).trim() };
    });
}

export interface Alert extends AlertMeta {
  slug: string;
}

/** Fiches des alertes : learn/fr/alertes/<slug>.json. */
export function readAlerts(root: string, lang: Lang = LANG): Alert[] {
  const dir = join(root, 'learn', lang, 'alertes');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      try {
        return { ...(JSON.parse(readFileSync(join(dir, f), 'utf8')) as AlertMeta), slug: f.replace(/\.json$/, '') };
      } catch (e) {
        throw new Error(`learn/${lang}/alertes/${f} : JSON invalide (${(e as Error).message})`, { cause: e });
      }
    });
}
export const alertFile = (slug: string) => `alerte-${slug}.html`;
export const ALERTS_FILE = 'alertes.html';

export const readRubriques = (root: string, lang: Lang = LANG): Rubrique[] => JSON.parse(readFileSync(join(root, 'learn', lang, 'rubriques.json'), 'utf8'));
export const hasRubriques = (root: string, lang: Lang) => existsSync(join(root, 'learn', lang, 'rubriques.json'));

/** Textes traduits d'un exercice (learn/<langue>/exercices.json) ; le reste (bornes, solution, cas) est commun. */
export interface ExerciseText {
  title: string;
  task: string;
  unifilarCaption: string;
  labels: Record<string, string>;
  circuitNames?: Record<string, string>;
}
export function readExerciseTexts(root: string, lang: Lang): Record<string, ExerciseText> {
  const p = join(root, 'learn', lang, 'exercices.json');
  return lang !== 'fr' && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
}

/** Exercice dans la langue de la page : titres, consigne, noms des appareils et des circuits remplacés. */
export function localExercise(mod: ExerciseModule, tx: ExerciseText | undefined): ExerciseModule {
  if (!tx) return mod;
  const names = tx.circuitNames ?? {};
  return {
    exercise: { ...mod.exercise, title: tx.title, task: tx.task, devices: mod.exercise.devices.map((d) => ({ ...d, label: tx.labels[d.id] ?? d.label })) },
    unifilar: (node) =>
      mod.unifilar((kind, props, children) => {
        const name = props?.circuitName;
        return node(kind, typeof name === 'string' && names[name] ? { ...props, circuitName: names[name] } : props, children);
      }),
    unifilarCaption: tx.unifilarCaption,
  };
}
export const readLexique = (root: string, lang: Lang = LANG): LexEntry[] => JSON.parse(readFileSync(join(root, 'learn', lang, 'lexique.json'), 'utf8'));
export const hasLexique = (root: string, lang: Lang) => existsSync(join(root, 'learn', lang, 'lexique.json'));

export async function readExercises(root: string): Promise<Map<string, ExerciseModule>> {
  const dir = join(root, 'tools', 'learn', 'exercices');
  const out = new Map<string, ExerciseModule>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) {
    const mod = (await import(/* @vite-ignore */ './exercices/' + f)) as ExerciseModule;
    out.set(mod.exercise.id, mod);
  }
  return out;
}

/** Schéma unifilaire d'un exercice (SVG statique, mêmes symboles et même mise en page que l'application). */
export function unifilarSvg(mod: ExerciseModule, lang: Lang = LANG): string {
  let n = 0;
  const node: MakeNode = (kind, props = {}, children = []) => {
    const x = createNode(kind, props);
    x.id = 'u' + ++n; // identifiants stables : pages identiques d'une construction à l'autre
    x.children = children;
    return x;
  };
  const roots: ElNode[] = mod.unifilar(node);
  const project = emptyProject();
  project.roots = roots;
  const t = (k: string) => translate(lang, k);
  const labelFn = makeLabelFn(project, computeNumbering(roots), lang, t);
  const lay = layoutUnifilar(roots, labelFn, { up: true });
  const pad = 12;
  const svg = (
    <svg
      className="uni"
      viewBox={`${-pad} ${-pad} ${lay.w + 2 * pad} ${lay.h + 2 * pad}`}
      width={Math.round((lay.w + 2 * pad) * 2)}
      role="img"
      aria-label={plain(mod.unifilarCaption)}
    >
      {lay.prims.map((p, i) => {
        switch (p.t) {
          case 'line':
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} className="wire" style={p.w ? { strokeWidth: p.w } : undefined} />;
          case 'bus':
            return <line key={i} x1={p.x1} y1={p.y} x2={p.x2} y2={p.y} className="bus" />;
          case 'text':
            return (
              <text key={i} x={p.x} y={p.y} fontSize={p.size ?? 10} textAnchor={p.anchor ?? 'start'} className={(p.bold ? 'bold ' : '') + (p.muted ? 'muted' : '')}>
                {p.text}
              </text>
            );
          case 'sym':
            return (
              <g key={i} transform={`translate(${p.x},${p.y})`} className="sym">
                <Symbol node={p.node} orient={p.orient} up={p.up} />
              </g>
            );
        }
      })}
    </svg>
  );
  return renderToStaticMarkup(svg);
}

// ——— Gabarit des pages ———

const SPONSOR_ICON =
  '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path fill="currentColor" d="M8 14.25.345 6.595a4.25 4.25 0 0 1 6.01-6.01L8 2.23l1.645-1.645a4.25 4.25 0 0 1 6.01 6.01Z"/></svg>';
const GLOBE =
  '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path fill="none" stroke="currentColor" stroke-width="1.3" d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm-6.5 6.5h13M8 1.5c-1.8 1.8-2.7 4-2.7 6.5s.9 4.7 2.7 6.5c1.8-1.8 2.7-4 2.7-6.5S9.8 3.3 8 1.5Z"/></svg>';

interface PageOpts {
  file: string;
  title: string;
  description: string;
  body: string;
  ld: object[];
  scripts?: string[];
  type?: string;
  lang?: Lang;
  /** Langues dans lesquelles la même page existe (elle comprise) : liens hreflang et menu des langues. */
  alts?: Lang[];
}

function langMenu(o: PageOpts, lang: Lang): string {
  const R = rootOf(lang);
  const same = o.file === 'index.html' ? '' : o.file;
  const items = LANGS.map((l) => {
    const name = { fr: 'Français', nl: 'Nederlands', en: 'English', de: 'Deutsch' }[l];
    if (l === lang) return `<a href="./" aria-current="true" lang="${l}">${name}</a>`;
    if (o.alts?.includes(l)) return `<a href="${R}${learnDir(l)}${same}" lang="${l}" hreflang="${l}">${name}</a>`;
    const title = l === 'fr' ? '' : ` title="${STR[l].onlyFr}"`;
    return `<a href="${R}${learnDir(l)}" lang="${l}" hreflang="${l}"${title}>${name}</a>`;
  }).join('');
  return `<details class="lang"><summary aria-label="${STR[lang].nav.langAria}">${GLOBE}${lang.toUpperCase()}</summary><div class="lang-menu">${items}</div></details>`;
}

function page(o: PageOpts): string {
  const lang = o.lang ?? LANG;
  const S = STR[lang];
  const R = rootOf(lang);
  const url = baseOf(lang) + (o.file === 'index.html' ? '' : o.file);
  const ld = o.ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n');
  const same = o.file === 'index.html' ? '' : o.file;
  const alternates =
    o.alts && o.alts.length > 1
      ? '\n' + [...o.alts.map((l) => `<link rel="alternate" hreflang="${l}" href="${baseOf(l)}${same}">`), ...(o.alts.includes('fr') ? [`<link rel="alternate" hreflang="x-default" href="${baseOf('fr')}${same}">`] : [])].join('\n')
      : '';
  const learnRoot = lang === 'fr' ? '' : R + 'apprendre/';
  return `<!doctype html>
<html lang="${S.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- Page produite par tools/learn/build.tsx à partir de learn/ : modifier la source, puis npm run learn:build -->
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${url}">${alternates}
${ld}
<meta property="og:type" content="${o.type ?? 'website'}">
<meta property="og:site_name" content="Ampliplan">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${S.ogLocale}">
<meta property="og:image" content="https://ampliplan.org/social.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta property="og:image:alt" content="Ampliplan — ampliplan.org">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${R}favicon.svg">
<link rel="stylesheet" href="${R}style.css">
</head>
<body>
<header class="top"><div class="in">
  <a class="brand" href="../"><img src="${R}icon.svg" alt="">Ampliplan</a>
  <nav class="links">
    <a href="../guide.html">${S.nav.guide}</a>
    <a href="./"${o.file === 'index.html' ? ' aria-current="page"' : ''}>${S.nav.learn}</a>
    <a href="../faq.html">${S.nav.faq}</a>
    <a class="repo-link" href="#">${S.nav.source}</a>
    <a class="btn sponsor" href="https://github.com/sponsors/SebastienBatteur" title="${S.nav.sponsorTitle}">${SPONSOR_ICON}<span>${S.nav.sponsor}</span></a>
    <a class="btn primary" href="${R}app/">${S.nav.open}</a>
    ${langMenu(o, lang)}
  </nav>
</div></header>
${o.body}
<footer>Ampliplan — ${S.footer.tagline} — <a href="./">${S.footer.learn}</a> — <a href="lexique.html">${S.footer.lexicon}</a> — <a href="${ALERTS_FILE}">${S.footer.alerts}</a> — <a href="${learnRoot}regles-rgie.html"${lang === 'fr' ? '' : ' hreflang="fr"'}>${S.footer.transparency}</a> — <a href="../faq.html">FAQ</a> — <a href="../privacy.html">${S.footer.privacy}</a> — <a href="../terms.html">${S.footer.terms}</a> — ${S.footer.licence} <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU AGPL v3</a> — <a class="repo-link" href="https://github.com/SebastienBatteur/ampliplan">${S.footer.source}</a></footer>
<script src="${R}site.js"></script>
${(o.scripts ?? []).map((s) => `<script src="${learnRoot}${s}"></script>`).join('\n')}
</body>
</html>
`;
}

const PUBLISHER = { '@type': 'Organization', name: 'Ampliplan', url: 'https://ampliplan.org/' };
const crumbs = (items: { name: string; url: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.url })),
});
const disclaimer = (lang: Lang) => `<p class="note learn-note">${STR[lang].disclaimer}</p>`;

/**
 * Articles d'une langue : la traduction quand elle existe, sinon l'article français (lien marqué hreflang="fr" et
 * « (Frans) »). En français, tous les articles sont « locaux ».
 */
interface ArticleSet {
  lang: Lang;
  fr: Article[];
  /** Articles traduits dans la langue (en français : tous). */
  local: Map<string, Article>;
}
const shown = (s: ArticleSet, slug: string) => s.local.get(slug) ?? s.fr.find((x) => x.slug === slug)!;
const isLocal = (s: ArticleSet, slug: string) => s.local.has(slug);
/** Lien vers un article depuis une page de la langue (avec hreflang="fr" s'il n'est pas traduit). */
const artLink = (s: ArticleSet, slug: string, frag = '') =>
  isLocal(s, slug) ? `href="${slug}.html${frag}"` : `href="${rootOf(s.lang)}apprendre/${slug}.html${frag}" hreflang="fr"`;
const artTitle = (s: ArticleSet, slug: string) => esc(plain(shown(s, slug).title)) + (isLocal(s, slug) ? '' : esc(STR[s.lang].art.frTag));

function articlePage(a: Article, set: ArticleSet, rubs: Rubrique[], ex: Map<string, ExerciseModule>, extx: Record<string, ExerciseText> = {}, alts: Lang[] = [set.lang]): string {
  const lang = set.lang;
  const S = STR[lang];
  const base = baseOf(lang);
  const L = (s: string) => localizeLinks(s, lang, set.local);
  const rub = rubs.find((r) => r.id === a.rubrique)!;
  const same = set.fr.filter((x) => x.rubrique === a.rubrique).sort((x, y) => x.order - y.order);
  const i = same.findIndex((x) => x.slug === a.slug);
  const prev = same[i - 1];
  const next = same[i + 1];
  const card = (slug: string) => `<li><a ${artLink(set, slug)}>${artTitle(set, slug)}</a><span>${esc(shown(set, slug).description)}</span></li>`;

  let exo = '';
  const scripts: string[] = [];
  if (a.exercise) {
    const frMod = ex.get(a.exercise);
    if (!frMod) throw new Error(`${a.slug} : exercice « ${a.exercise} » introuvable`);
    const mod = localExercise(frMod, extx[a.exercise]);
    const json = JSON.stringify(mod.exercise).replace(/</g, '\\u003c');
    exo = `
  <section class="exo-sec" id="exercice">
    <h2>${S.art.exercise}${mod.exercise.title}</h2>
    <p>${mod.exercise.task}</p>
    <div class="exo"><script type="application/json">${json}</script><p class="muted">${S.art.needsJs}</p></div>
    <h3 id="unifilaire">${S.art.unifilar}</h3>
    <figure class="uni-fig">${unifilarSvg(mod, lang)}<figcaption>${mod.unifilarCaption}</figcaption></figure>
    <p><a class="btn" href="${rootOf(lang)}app/">${S.art.draw}</a></p>
  </section>`;
    scripts.push('cablage-sim.js', 'cablage.js');
  }
  const faq = a.faq?.length
    ? `\n  <section class="learn-faq"><h2 id="questions">${S.art.faq}</h2>\n${a.faq.map((f) => `    <details><summary>${f.q}</summary><div>${L(f.a)}</div></details>`).join('\n')}\n  </section>`
    : '';
  const sources = a.sources?.length
    ? `\n  <section class="learn-sources"><h2 id="sources">${S.art.sources}</h2><ul>${a.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}">${s.label}</a>` : s.label}</li>`).join('')}</ul></section>`
    : '';
  for (const s of a.related ?? []) if (!set.fr.some((x) => x.slug === s)) throw new Error(`${a.slug} : article lié « ${s} » introuvable`);
  const related = a.related ?? [];
  const body = `<main class="learn">
  <nav class="crumbs" aria-label="${S.crumbsAria}"><a href="../">${S.home}</a> › <a href="./">${S.learn}</a> › <a href="./#${rub.id}">${esc(rub.title)}</a></nav>
  <article>
  <h1>${a.title}</h1>
  ${L(a.body)}
  <section class="retenir"><h2 id="a-retenir">${S.art.retenir}</h2><ul>${a.retenir.map((r) => `<li>${L(r)}</li>`).join('')}</ul></section>${exo}${faq}${sources}
  </article>
  <nav class="pager" aria-label="${S.art.pagerAria}">${prev ? `<a class="prev" ${artLink(set, prev.slug)}>← ${artTitle(set, prev.slug)}</a>` : '<span></span>'}${next ? `<a class="next" ${artLink(set, next.slug)}>${artTitle(set, next.slug)} →</a>` : '<span></span>'}</nav>
  ${related.length ? `<section class="learn-more"><h2 id="complements">${S.art.complements}</h2><ul class="learn-list">${related.map(card).join('')}</ul></section>` : ''}
  <section class="learn-more"><h2 id="rubrique">${S.art.sameRub}${esc(rub.title)}</h2><ul class="learn-list">${same.filter((x) => x.slug !== a.slug).map((x) => card(x.slug)).join('')}</ul></section>
  ${disclaimer(lang)}
</main>`;
  const url = base + a.slug + '.html';
  return page({
    file: a.slug + '.html',
    lang,
    alts,
    title: a.pageTitle ?? `${plain(a.title)} — Ampliplan`,
    description: a.description,
    type: 'article',
    body,
    scripts,
    ld: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: plain(a.title),
        description: a.description,
        inLanguage: lang,
        dateModified: a.updated,
        mainEntityOfPage: url,
        isAccessibleForFree: true,
        publisher: PUBLISHER,
      },
      crumbs([
        { name: S.home, url: SITE + (lang === 'fr' ? '' : lang + '/') },
        { name: S.learn, url: base },
        { name: plain(a.title), url },
      ]),
    ],
  });
}

function hubPage(set: ArticleSet, rubs: Rubrique[], lex: LexEntry[], alts: Lang[] = [set.lang]): string {
  const lang = set.lang;
  const S = STR[lang];
  const base = baseOf(lang);
  const sections = rubs
    .map((r) => {
      const list = set.fr.filter((a) => a.rubrique === r.id).sort((x, y) => x.order - y.order);
      return `  <section class="learn-rub" id="${r.id}">
    <h2>${esc(r.title)}</h2>
    <p>${r.intro}</p>
    <ol class="learn-tiles">${list.map((a) => `<li><a ${artLink(set, a.slug)}><strong>${artTitle(set, a.slug)}</strong><span>${esc(shown(set, a.slug).description)}</span>${a.exercise ? `<em>${S.art.exoTag}</em>` : ''}</a></li>`).join('')}</ol>
  </section>`;
    })
    .join('\n');
  const body = `<main class="learn hub">
  <h1>${S.learnHub.title}</h1>
  <p class="lead">${S.learnHub.lead}</p>
  <nav class="learn-toc" aria-label="${S.learnHub.tocAria}">${rubs.map((r) => `<a href="#${r.id}">${esc(r.title)}</a>`).join('')}<a href="lexique.html">${S.learnHub.lexicon(lex.length)}</a><a href="${ALERTS_FILE}">${S.alerts}</a></nav>
${sections}
  ${disclaimer(lang)}
</main>`;
  return page({
    file: 'index.html',
    lang,
    alts,
    title: S.learnHub.pageTitle,
    description: S.learnHub.description,
    body,
    ld: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: S.learnHub.title, url: base, inLanguage: lang, publisher: PUBLISHER },
      crumbs([
        { name: S.home, url: SITE + (lang === 'fr' ? '' : lang + '/') },
        { name: S.learn, url: base },
      ]),
    ],
  });
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Liens d'un texte écrit pour site/apprendre/, depuis site/<langue>/apprendre/ : un article reste local s'il est
 * traduit, sinon il mène à la version française (hreflang="fr") ; l'application et la page de transparence (en
 * français) aussi. Fiches, page des alertes et lexique existent dans la langue et gardent leur lien.
 */
export function localizeLinks(html: string, lang: Lang, local?: Map<string, unknown>): string {
  if (lang === 'fr') return html;
  const R = rootOf(lang);
  return html.replace(/href="([^"#]*)((?:#[^"]*)?)"/g, (m, file: string, frag: string) => {
    if (file === '../app/') return `href="${R}app/${frag}"`;
    if (/^[a-z0-9-]+\.html$/.test(file) && file !== 'lexique.html' && file !== ALERTS_FILE && !file.startsWith('alerte-') && !local?.has(file.replace(/\.html$/, '')))
      return `href="${R}apprendre/${file}${frag}" hreflang="fr"`;
    return m;
  });
}

function lexiquePage(lex: LexEntry[], set: ArticleSet, alts: Lang[] = [set.lang]): string {
  const lang = set.lang;
  const S = STR[lang];
  const base = baseOf(lang);
  const sorted = [...lex].sort((a, b) => norm(a.term).localeCompare(norm(b.term), lang));
  const letter = (e: LexEntry) => norm(e.term).replace(/[^a-z0-9]/g, '').charAt(0).toUpperCase();
  const letters = [...new Set(sorted.map(letter))];
  const groups = letters
    .map(
      (L) => `  <section class="lex-group" id="lettre-${L.toLowerCase()}"><h2>${L}</h2><dl>
${sorted
  .filter((e) => letter(e) === L)
  .map((e) => {
    const see = (e.see ?? []).map((s) => {
      if (!set.fr.some((a) => a.slug === s)) throw new Error(`lexique « ${e.id} » : article « ${s} » introuvable`);
      return `<a ${artLink(set, s)}>${artTitle(set, s)}</a>`;
    });
    return `    <div class="lex" id="${e.id}"><dt>${e.term}</dt><dd>${localizeLinks(e.def, lang, set.local)}${see.length ? ` <span class="lex-see">${S.lex.see} ${see.join(', ')}</span>` : ''}</dd></div>`;
  })
  .join('\n')}
  </dl></section>`,
    )
    .join('\n');
  const body = `<main class="learn lexique">
  <nav class="crumbs" aria-label="${S.crumbsAria}"><a href="../">${S.home}</a> › <a href="./">${S.learn}</a></nav>
  <h1>${S.lex.title}</h1>
  <p class="lead">${S.lex.lead(lex.length)}</p>
  <div class="lex-tools" hidden><input type="search" class="lex-filter" placeholder="${S.lex.filter}" aria-label="${S.lex.filterAria}"></div>
  <nav class="lex-letters" aria-label="${S.lex.letters}">${letters.map((L) => `<a href="#lettre-${L.toLowerCase()}">${L}</a>`).join('')}</nav>
${groups}
  <p class="muted lex-empty" hidden>${S.lex.empty}</p>
</main>`;
  return page({
    file: 'lexique.html',
    lang,
    alts,
    title: S.lex.pageTitle,
    description: S.lex.description(lex.length),
    body,
    scripts: ['lexique.js'],
    ld: [
      {
        '@context': 'https://schema.org',
        '@type': 'DefinedTermSet',
        name: plain(S.lex.pageTitle.replace(/ — Ampliplan$/, '')),
        url: base + 'lexique.html',
        inLanguage: lang,
        hasDefinedTerm: sorted.map((e) => ({ '@type': 'DefinedTerm', name: plain(e.term), description: plain(e.def), url: base + 'lexique.html#' + e.id })),
      },
      crumbs([
        { name: S.home, url: SITE + (lang === 'fr' ? '' : lang + '/') },
        { name: S.learn, url: base },
        { name: S.lex.lexicon, url: base + 'lexique.html' },
      ]),
    ],
  });
}

/** Page de transparence réglementaire, produite à partir du registre (tools/learn/transparency.ts). */
function transparencyPage(all: Article[]): string {
  const bySlug = new Map(all.map((a) => [a.slug, plain(a.title)]));
  return page({
    file: TRANSPARENCY_FILE,
    title: 'Ce qu’Ampliplan vérifie du RGIE — Ampliplan',
    description: 'Version du RGIE, méthode, exigences contrôlées et leurs références, limites et validations en attente. Ampliplan aide à vérifier, il ne certifie pas.',
    body: transparencyBody((slug) => bySlug.get(slug)),
    ld: [
      crumbs([
        { name: 'Accueil', url: 'https://ampliplan.org/' },
        { name: 'Apprendre', url: BASE },
        { name: 'Ce qu’Ampliplan vérifie du RGIE', url: BASE + TRANSPARENCY_FILE },
      ]),
    ],
  });
}

// ——— Fiches des alertes ———

/** Alertes de l'assistant (hors catalogue du référentiel) : informations dont l'origine n'est pas confirmée. */
const ASSIST_KIND: Record<string, string> = { 'R-UNCONFIRMED': 'manualCheck', 'R-HISTORIC': 'manualCheck', 'R-CONTRADICTION': 'missingData' };

/** Message de l'application, tel qu'il s'affiche, avec « … » à la place des valeurs propres au projet. */
export function alertMessage(ruleId: string, lang: Lang = LANG): string {
  const k = 'rule.' + ruleId;
  const t = translate(lang, k);
  return t === k ? '' : t.replace(/\{\w+\}/g, '…');
}

const QUOTE: Record<Lang, [string, string]> = { fr: ['« ', ' »'], nl: ['“', '”'], en: ['“', '”'], de: ['„', '“'] };

function alertPage(a: Alert, set: ArticleSet, alts: Lang[] = [set.lang]): string {
  const lang = set.lang;
  const S = STR[lang];
  const base = baseOf(lang);
  const L = (s: string) => localizeLinks(s, lang, set.local);
  const meta = BE_RULES[a.ruleId];
  const kind = meta?.kind ?? ASSIST_KIND[a.ruleId] ?? 'info';
  const hazard = meta?.hazard && meta.hazard !== 'none' ? translate(lang, 'hazard.' + meta.hazard) : '';
  const req = requirementOfRule(a.ruleId);
  const msg = alertMessage(a.ruleId, lang);
  const refs = [...new Set((req?.references ?? []).filter((r) => r.source.startsWith('RGIE')).map((r) => r.ref + (r.page ? ` (${S.alert.page} ${r.page})` : '')))];
  const related = a.related ?? [];
  for (const s of related) if (!set.fr.some((x) => x.slug === s)) throw new Error(`alerte ${a.slug} : article lié « ${s} » introuvable`);
  const solutions = a.solutions
    .map(
      (s, i) => `    <li class="alert-sol">
      <h3>${a.solutions.length > 1 ? S.alert.solution(i + 1) : ''}${L(s.title)}</h3>
      <p class="alert-who"><strong>${S.alert.who}</strong> ${L(s.who)}</p>
      <ol>${s.steps.map((x) => `<li>${L(x)}</li>`).join('')}</ol>
    </li>`,
    )
    .join('\n');
  const rule = req
    ? `<p><strong>${S.alert.natureLabel}</strong> ${esc(S.nature[req.nature])}.${refs.length ? ` <strong>${S.alert.reference}</strong> ${S.book}, ${esc(refs.join(' ; '))}.` : ''}</p>`
    : `<p><strong>${S.alert.natureLabel}</strong> ${S.alert.toolNature}</p>`;
  const transparency = lang === 'fr' ? TRANSPARENCY_FILE : `${rootOf(lang)}apprendre/${TRANSPARENCY_FILE}" hreflang="fr`;
  const [qo, qc] = QUOTE[lang];
  const body = `<main class="learn alert-page">
  <nav class="crumbs" aria-label="${S.crumbsAria}"><a href="../">${S.home}</a> › <a href="./">${S.learn}</a> › <a href="${ALERTS_FILE}">${S.alerts}</a></nav>
  <article>
  <h1>${esc(a.title)}</h1>
  <p class="alert-tags"><span class="alert-kind">${S.kind[kind]}</span>${hazard ? ` <span class="alert-hazard">${esc(hazard)}</span>` : ''} <code>${a.ruleId}</code></p>
  ${msg ? `<blockquote class="alert-msg"><p>${S.alert.shown}</p><p>${qo}${esc(msg)}${qc}</p></blockquote>` : ''}
  <h2 id="en-clair">${S.alert.plain}</h2>
  <p class="lead">${L(a.plain)}</p>
  <h2 id="pourquoi">${S.alert.why}</h2>
  ${a.why.map((x) => `<p>${L(x)}</p>`).join('\n  ')}
  <h2 id="solutions">${a.solutions.length > 1 ? S.alert.solveMany : S.alert.solve}</h2>
  <ol class="alert-sols">
${solutions}
  </ol>
  <h2 id="regle">${S.alert.rule}</h2>
  ${rule}
  <p class="muted">${S.alert.classification(S.kind[kind], esc(hazard))}</p>
  <p class="muted">${S.alert.notValidated} <a href="${transparency}">${S.alert.transparency}</a>.</p>
  </article>
  ${related.length ? `<section class="learn-more"><h2 id="complements">${S.alert.understand}</h2>${S.alert.inFrench && related.some((s) => !isLocal(set, s)) ? `<p class="muted">${S.alert.inFrench}</p>` : ''}<ul class="learn-list">${related.map((s) => `<li><a ${artLink(set, s)}>${artTitle(set, s)}</a><span>${esc(shown(set, s).description)}</span></li>`).join('')}</ul></section>` : ''}
  <p><a href="${ALERTS_FILE}">${S.alert.back}</a></p>
  ${disclaimer(lang)}
</main>`;
  const url = base + alertFile(a.slug);
  return page({
    file: alertFile(a.slug),
    lang,
    alts,
    title: `${a.title} — Ampliplan`,
    description: a.description,
    type: 'article',
    body,
    ld: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: a.title,
        description: a.description,
        inLanguage: lang,
        dateModified: a.updated,
        mainEntityOfPage: url,
        isAccessibleForFree: true,
        publisher: PUBLISHER,
      },
      crumbs([
        { name: S.home, url: SITE + (lang === 'fr' ? '' : lang + '/') },
        { name: S.learn, url: base },
        { name: S.alerts, url: base + ALERTS_FILE },
        { name: a.title, url },
      ]),
    ],
  });
}

/** Ordre des groupes de la page des alertes (par nature du constat) ; titres et textes dans STR[lang].hub.groups. */
const ALERT_GROUP_KINDS: string[][] = [['nonCompliance'], ['manualCheck'], ['missingData'], ['warning', 'recommendation', 'info']];
/** Ancres des groupes, les mêmes dans toutes les langues. */
const ALERT_GROUP_IDS = STR.fr.hub.groups.map((g) => norm(g.title).replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''));

function alertsHub(alerts: Alert[], lang: Lang = LANG, alts: Lang[] = [lang]): string {
  const S = STR[lang];
  const base = baseOf(lang);
  const kindOf = (a: Alert) => BE_RULES[a.ruleId]?.kind ?? ASSIST_KIND[a.ruleId] ?? 'info';
  const sections = ALERT_GROUP_KINDS.map((kinds, gi) => {
    const g = S.hub.groups[gi];
    const list = alerts.filter((a) => kinds.includes(kindOf(a))).sort((x, y) => norm(x.title).localeCompare(norm(y.title), lang));
    return list.length
      ? `  <section class="learn-rub"><h2 id="${ALERT_GROUP_IDS[gi]}">${esc(g.title)}</h2>
    <p>${esc(g.intro)}</p>
    <ul class="learn-list">${list.map((a) => `<li><a href="${alertFile(a.slug)}">${esc(a.title)}</a><span>${esc(a.description)}</span></li>`).join('')}</ul>
  </section>`
      : '';
  }).join('\n');
  const body = `<main class="learn hub">
  <nav class="crumbs" aria-label="${S.crumbsAria}"><a href="../">${S.home}</a> › <a href="./">${S.learn}</a></nav>
  <h1>${S.hub.title}</h1>
  <p class="lead">${S.hub.lead(alerts.length)}</p>
${sections}
  ${disclaimer(lang)}
</main>`;
  return page({
    file: ALERTS_FILE,
    lang,
    alts,
    title: S.hub.pageTitle,
    description: S.hub.description,
    body,
    ld: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: S.hub.title, url: base + ALERTS_FILE, inLanguage: lang, publisher: PUBLISHER },
      crumbs([
        { name: S.home, url: SITE + (lang === 'fr' ? '' : lang + '/') },
        { name: S.learn, url: base },
        { name: S.alerts, url: base + ALERTS_FILE },
      ]),
    ],
  });
}

/** Accueil « Apprendre » d'une langue traduite : fiches, lexique, et renvoi vers les articles en français. */
function langIndex(lang: Lang, nAlerts: number, nLex: number): string {
  const S = STR[lang];
  const base = baseOf(lang);
  const tile = (href: string, title: string, text: string, fr = false) => `<li><a href="${href}"${fr ? ' hreflang="fr"' : ''}><strong>${esc(title)}</strong><span>${esc(text)}</span></a></li>`;
  const body = `<main class="learn hub">
  <h1>${S.index.title}</h1>
  <p class="lead">${S.index.lead}</p>
  <ol class="learn-tiles">${nAlerts ? tile(ALERTS_FILE, S.index.alerts, S.index.alertsText(nAlerts)) : ''}${nLex ? tile('lexique.html', S.index.lexicon, S.index.lexiconText(nLex)) : ''}${tile(rootOf(lang) + 'apprendre/', S.index.articles, S.index.articlesText, true)}</ol>
  ${disclaimer(lang)}
</main>`;
  return page({
    file: 'index.html',
    lang,
    title: S.index.pageTitle,
    description: S.index.description,
    body,
    ld: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: S.index.title, url: base, inLanguage: lang, publisher: PUBLISHER },
      crumbs([
        { name: S.home, url: SITE + lang + '/' },
        { name: S.learn, url: base },
      ]),
    ],
  });
}

/** Langues (français compris) où chaque page existe : pour les liens hreflang et le menu des langues. */
function availability(root: string) {
  const alertLangs = new Map<string, Lang[]>();
  const artLangs = new Map<string, Lang[]>();
  const lexLangs: Lang[] = [];
  const hubLangs: Lang[] = [];
  const add = (m: Map<string, Lang[]>, k: string, l: Lang) => m.set(k, [...(m.get(k) ?? []), l]);
  for (const l of LANGS) {
    for (const a of readAlerts(root, l)) add(alertLangs, a.slug, l);
    for (const a of readArticles(root, l)) add(artLangs, a.slug, l);
    if (hasLexique(root, l)) lexLangs.push(l);
    if (l === 'fr' || hasRubriques(root, l)) hubLangs.push(l);
  }
  const alertsHubLangs = LANGS.filter((l) => readAlerts(root, l).length);
  return { alertLangs, artLangs, lexLangs, hubLangs, alertsHubLangs };
}

function checkLexIds(lex: LexEntry[]) {
  const ids = new Set<string>();
  for (const e of lex) {
    if (ids.has(e.id)) throw new Error(`lexique : « ${e.id} » en double`);
    ids.add(e.id);
  }
}

/** Toutes les pages françaises de la section : chemin dans site/apprendre → contenu. */
export async function build(root: string): Promise<Map<string, string>> {
  const all = readArticles(root);
  const rubs = readRubriques(root);
  const lex = readLexique(root);
  const ex = await readExercises(root);
  for (const a of all) if (!rubs.some((r) => r.id === a.rubrique)) throw new Error(`${a.slug} : rubrique « ${a.rubrique} » inconnue`);
  checkLexIds(lex);
  const av = availability(root);
  const set: ArticleSet = { lang: 'fr', fr: all, local: new Map(all.map((a) => [a.slug, a])) };
  const out = new Map<string, string>();
  out.set('index.html', hubPage(set, rubs, lex, av.hubLangs));
  out.set('lexique.html', lexiquePage(lex, set, av.lexLangs));
  for (const a of all) out.set(a.slug + '.html', articlePage(a, set, rubs, ex, {}, av.artLangs.get(a.slug)));
  out.set(TRANSPARENCY_FILE, transparencyPage(all));
  const alerts = readAlerts(root);
  if (alerts.length) {
    out.set(ALERTS_FILE, alertsHub(alerts, 'fr', av.alertsHubLangs));
    for (const a of alerts) out.set(alertFile(a.slug), alertPage(a, set, av.alertLangs.get(a.slug)));
  }
  return out;
}

/**
 * Pages d'une langue traduite : chemin dans site/<langue>/apprendre → contenu. Articles traduits (les autres renvoient
 * à la version française), fiches, lexique ; accueil complet dès que les rubriques sont traduites.
 */
export async function buildLang(root: string, lang: Lang): Promise<Map<string, string>> {
  const fr = readArticles(root);
  const av = availability(root);
  const frAlerts = new Set(readAlerts(root).map((a) => a.slug));
  const alerts = readAlerts(root, lang);
  for (const a of alerts) if (!frAlerts.has(a.slug)) throw new Error(`learn/${lang}/alertes/${a.slug}.json : pas de fiche française du même nom`);
  const arts = readArticles(root, lang);
  for (const a of arts) if (!fr.some((x) => x.slug === a.slug)) throw new Error(`learn/${lang}/${a.slug}.html : pas d’article français du même nom`);
  const set: ArticleSet = { lang, fr, local: new Map(arts.map((a) => [a.slug, a])) };
  const lex = hasLexique(root, lang) ? readLexique(root, lang) : [];
  checkLexIds(lex);
  const out = new Map<string, string>();
  if (hasRubriques(root, lang)) out.set('index.html', hubPage(set, readRubriques(root, lang), lex, av.hubLangs));
  else out.set('index.html', langIndex(lang, alerts.length, lex.length));
  if (arts.length) {
    const rubs = hasRubriques(root, lang) ? readRubriques(root, lang) : readRubriques(root);
    const ex = await readExercises(root);
    const extx = readExerciseTexts(root, lang);
    for (const a of arts) out.set(a.slug + '.html', articlePage(a, set, rubs, ex, extx, av.artLangs.get(a.slug)));
  }
  if (lex.length) out.set('lexique.html', lexiquePage(lex, set, av.lexLangs));
  if (alerts.length) {
    out.set(ALERTS_FILE, alertsHub(alerts, lang, av.alertsHubLangs));
    for (const a of alerts) out.set(alertFile(a.slug), alertPage(a, set, av.alertLangs.get(a.slug)));
  }
  return out;
}
