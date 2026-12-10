/**
 * Vérification des sources de la section « Apprendre » (utilisée par les tests et pendant la rédaction).
 *   npm run learn:check -- [slug…]   (sans argument : tous les articles présents)
 * Contrôle : en-tête JSON complet, longueurs du titre et de la description, article prévu dans learn/fr/plan.json,
 * liens vers des articles prévus et vers des mots prévus du lexique, références RGIE limitées à la liste vérifiée,
 * exercice : la solution fonctionne et respecte les règles, un montage vide ne passe pas.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { stripTags, type Alert, type Article, type ExerciseText } from './build';
import { ALERT_PAGES } from '../../src/rules/alertPages';
import { requirementOfRule } from '../../src/regulations';
import type { Exercise, ExerciseModule, LexEntry, Rubrique } from './types';
import { STR, type Lang } from './i18n';

interface Plan {
  articles: { slug: string; rubrique: string; order: number; title: string; exercise?: string }[];
  lexique: string[];
  rgieRefs: string[];
}

export const readPlan = (root: string): Plan => JSON.parse(readFileSync(join(root, 'learn', 'fr', 'plan.json'), 'utf8'));

interface SimApi {
  check: (ex: Exercise, wires: Exercise['solution']) => { ok: boolean; errors: { code: string }[]; warnings: { code: string }[] };
}
export function loadSim(root: string): SimApi {
  const ctx: { CablageSim?: SimApi } = {};
  runInNewContext(readFileSync(join(root, 'site', 'apprendre', 'cablage-sim.js'), 'utf8'), ctx);
  return ctx.CablageSim!;
}

export function checkArticle(a: Article, plan: Plan): string[] {
  const e: string[] = [];
  const p = plan.articles.find((x) => x.slug === a.slug);
  if (!p) return [`${a.slug} : article absent de learn/fr/plan.json`];
  if (a.rubrique !== p.rubrique || a.order !== p.order) e.push(`rubrique/ordre différents du plan (${p.rubrique} ${p.order})`);
  if ((a.exercise ?? undefined) !== (p.exercise ?? undefined)) e.push(`exercice attendu : ${p.exercise ?? 'aucun'}`);
  const tab = a.pageTitle ?? `${stripTags(a.title)} — Ampliplan`;
  if (tab.length > 70 || tab.length < 10) e.push(`titre d’onglet de ${tab.length} caractères (10 à 70) : ${tab}`);
  if (a.description.length < 70 || a.description.length > 160) e.push(`description de ${a.description.length} caractères (70 à 160)`);
  if (!a.retenir?.length) e.push('« retenir » vide');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.updated)) e.push('date « updated » invalide');
  for (const r of a.related ?? []) if (!plan.articles.some((x) => x.slug === r)) e.push(`article lié inconnu : ${r}`);
  const all = [a.body, ...(a.retenir ?? []), ...(a.faq ?? []).flatMap((f) => [f.q, f.a])].join('\n');
  if (/<h1[\s>]/.test(all)) e.push('pas de <h1> dans le corps (le titre est ajouté par le générateur)');
  for (const m of a.body.matchAll(/<h2([^>]*)>/g)) if (!/\bid="[a-z0-9-]+"/.test(m[1])) e.push('chaque <h2> du corps a un id');
  for (const m of all.matchAll(/href="([^"#]*)(?:#([^"]*))?"/g)) {
    const [, file, frag] = m;
    if (/^(https?:|mailto:)/.test(file)) continue;
    if (file === 'lexique.html') {
      if (!frag || !plan.lexique.includes(frag)) e.push(`mot du lexique non prévu : ${frag}`);
    } else if (file === '../app/' || file === '../guide.html' || file === '../faq.html') continue;
    else if (file.endsWith('.html')) {
      if (!plan.articles.some((x) => x.slug + '.html' === file)) e.push(`lien vers un article non prévu : ${file}`);
    } else if (file) e.push(`lien non pris en charge : ${file}`);
  }
  // Illustrations : 1 ou 2 schémas SVG dans la page, couleurs par classes (thème clair et sombre), accessibles
  const figs = [...a.body.matchAll(/<figure class="illu">([\s\S]*?)<\/figure>/g)].map((m) => m[1]);
  if (figs.length < 1 || figs.length > 2) e.push(`${figs.length} illustration(s) : 1 ou 2 attendues (<figure class="illu">)`);
  for (const f of figs) {
    const svg = /<svg ([^>]*)>([\s\S]*)<\/svg>/.exec(f);
    if (!svg) {
      e.push('illustration sans <svg>');
      continue;
    }
    const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg[1]);
    if (!vb || +vb[1] > 640 || +vb[2] > 480) e.push('viewBox "0 0 L H" attendu, L ≤ 640 et H ≤ 480');
    if (!/role="img"/.test(svg[1]) || !/aria-label="[^"]{20,}"/.test(svg[1])) e.push('svg : role="img" et aria-label descriptif attendus');
    if (!/<figcaption>[^<]{10,}/.test(f)) e.push('illustration sans <figcaption>');
    if (/<(image|script|foreignObject|style|a|use|defs|marker)\b/.test(svg[2])) e.push('svg : image, script, style, lien, use, defs ou marker interdits');
    const bad = [...svg[2].matchAll(/\s(fill|stroke|style|font-size|font-family|font-weight|color|id|href|xlink:href|opacity|stroke-width|transform)="([^"]*)"/g)].filter(
      (m) => !(m[1] === 'fill' && m[2] === 'none') && m[1] !== 'transform',
    );
    if (bad.length) e.push(`svg : attribut ${bad[0][1]}="${bad[0][2]}" interdit (couleurs et styles par classes, voir site/style.css « .illu »)`);
  }
  // Références RGIE : seulement celles vérifiées dans le texte officiel. « RGIE, 4.2.4.3 b », « RGIE art. 3.1.2 »,
  // « article 5.3.5.2 a » ; les figures et tableaux (« figure 3.1 du RGIE ») ne sont pas des articles.
  const refs = [
    ...all.matchAll(/RGIE,?\s+(?:art(?:icle)?\.?\s*)?(\d+(?:\.\d+)+(?:\s?[a-z]\b)?)/g),
    ...all.matchAll(/\barticles?\s+(\d+(?:\.\d+)+(?:\s?[a-z]\b)?)/g),
  ];
  for (const m of refs) if (!plan.rgieRefs.includes(m[1].trim())) e.push(`référence RGIE non vérifiée : ${m[1]}`);
  // Autres numéros à points près de « RGIE » (hors figures et tableaux) : à vérifier aussi
  for (const m of all.matchAll(/(?<!figure |tableau |figures |tableaux )\b(\d+\.\d+(?:\.\d+)+)(?:\s?[a-z]\b)?[^<]{0,12}du RGIE/g))
    if (!plan.rgieRefs.some((r) => r.startsWith(m[1]))) e.push(`référence RGIE non vérifiée : ${m[1]}`);
  return e.map((x) => `${a.slug} : ${x}`);
}

export async function checkExercise(root: string, id: string, sim: SimApi): Promise<string[]> {
  const f = join(root, 'tools', 'learn', 'exercices', id + '.ts');
  if (!existsSync(f)) return [`exercice ${id} : fichier tools/learn/exercices/${id}.ts absent`];
  const mod = (await import(/* @vite-ignore */ './exercices/' + id + '.ts')) as ExerciseModule;
  const e: string[] = [];
  const ex = mod.exercise;
  if (ex.id !== id) e.push('id différent du nom du fichier');
  const r = sim.check(ex, ex.solution);
  if (!r.ok) e.push('la solution ne passe pas : ' + r.errors.map((x) => x.code).join(', '));
  if (r.warnings.length) e.push('la solution a des remarques : ' + r.warnings.map((x) => x.code).join(', '));
  if (sim.check(ex, []).ok) e.push('un montage vide passe : ajouter des cas attendus');
  if (!ex.cases?.length && !ex.sequence?.length && !ex.toggle) e.push('aucun cas attendu');
  if (typeof mod.unifilar !== 'function' || !mod.unifilarCaption) e.push('unifilar / unifilarCaption absents');
  const ids = new Set(ex.devices.map((d) => d.id));
  for (const w of ex.solution) for (const k of [w.a, w.b]) if (!ids.has(k.split('.')[0])) e.push(`borne inconnue : ${k}`);
  return e.map((x) => `exercice ${id} : ${x}`);
}

/**
 * Fiche d'une alerte : liée à son identifiant de règle, titre et description aux bonnes longueurs, au moins une
 * solution avec ses étapes, liens vers des articles prévus, références RGIE vérifiées (liste du plan ou registre de la
 * règle).
 */
export function checkAlert(a: Alert, plan: Plan): string[] {
  const e: string[] = [];
  if (ALERT_PAGES[a.ruleId] !== a.slug) e.push(`ALERT_PAGES[${a.ruleId}] devrait valoir « ${a.slug} » (src/rules/alertPages.ts)`);
  const tab = `${a.title} — Ampliplan`;
  if (tab.length > 70 || a.title.length < 10) e.push(`titre d’onglet de ${tab.length} caractères (≤ 70) : ${tab}`);
  if (a.description.length < 70 || a.description.length > 160) e.push(`description de ${a.description.length} caractères (70 à 160)`);
  if (!a.plain || stripTags(a.plain).length < 40) e.push('« plain » (en clair) trop court');
  if (!a.why?.length) e.push('« why » vide');
  if (!a.solutions?.length) e.push('aucune solution');
  for (const s of a.solutions ?? []) {
    if (!s.title || !s.who) e.push('solution sans titre ou sans « who »');
    if (!s.steps?.length) e.push(`solution « ${s.title} » sans étapes`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.updated)) e.push('date « updated » invalide');
  for (const r of a.related ?? []) if (!plan.articles.some((x) => x.slug === r)) e.push(`article lié inconnu : ${r}`);
  const all = [a.plain, ...a.why, ...a.solutions.flatMap((s) => [s.title, s.who, ...s.steps])].join('\n');
  if (/<(h\d|script|style|img|iframe)\b/.test(all)) e.push('balises admises : liens, <strong>, <em>, <code>');
  for (const m of all.matchAll(/href="([^"#]*)(?:#([^"]*))?"/g)) {
    const [, file, frag] = m;
    if (/^https?:/.test(file) || ['../app/', '../guide.html', '../faq.html', 'regles-rgie.html', 'alertes.html'].includes(file)) continue;
    if (file === 'lexique.html') {
      if (!frag || !plan.lexique.includes(frag)) e.push(`mot du lexique non prévu : ${frag}`);
    } else if (/^alerte-[a-z0-9-]+\.html$/.test(file)) {
      if (!Object.values(ALERT_PAGES).some((x) => `alerte-${x}.html` === file)) e.push(`fiche inconnue : ${file}`);
    } else if (!plan.articles.some((x) => x.slug + '.html' === file)) e.push(`lien vers un article non prévu : ${file}`);
  }
  const allowed = [...plan.rgieRefs, ...(requirementOfRule(a.ruleId)?.references ?? []).map((r) => r.ref)];
  for (const m of all.matchAll(/RGIE,?\s+(?:art(?:icle)?\.?\s*)?(\d+(?:\.\d+)+(?:\s?[a-z]\b)?)/g))
    if (!allowed.some((r) => r === m[1].trim() || r.startsWith(m[1].trim() + ' ') || r.startsWith(m[1].trim() + ','))) e.push(`référence RGIE non vérifiée : ${m[1]}`);
  return e.map((x) => `alerte ${a.slug} : ${x}`);
}

/** Squelette d'un texte HTML : ses balises dans l'ordre, attributs compris (une traduction ne change que le texte). */
const tagsOf = (s: string) => [...s.matchAll(/<[^>]+>/g)].map((m) => m[0]);
/** Articles cités dans les références réglementaires « (RGIE, 4.2.4.3 b ; 6.5.8.1) », quel que soit le nom du règlement. */
const refsOf = (s: string) => [...s.matchAll(/\((?:RGIE|AREI|A\.O\.E\.A\.),?\s+([^)]*)\)/g)].flatMap((m) => [...m[1].matchAll(/\d+(?:\.\d+)+/g)].map((x) => x[0])).sort();

/**
 * Fiche traduite (learn/<langue>/alertes/<slug>.json) comparée à la fiche française : même règle, mêmes articles liés,
 * même nombre de raisons, de solutions et d'étapes, mêmes balises (liens compris), mêmes articles du RGIE cités, nom
 * du règlement de la langue, titre et description aux bonnes longueurs. Une fiche française modifiée après la
 * traduction (date « updated » plus récente) est signalée.
 */
export function checkAlertTranslation(fr: Alert, tr: Alert, lang: Lang): string[] {
  const e: string[] = [];
  if (tr.ruleId !== fr.ruleId) e.push(`ruleId ${tr.ruleId} au lieu de ${fr.ruleId}`);
  if (JSON.stringify(tr.related ?? []) !== JSON.stringify(fr.related ?? [])) e.push('« related » différent du français');
  if (tr.updated < fr.updated) e.push(`fiche française modifiée le ${fr.updated}, après la traduction (${tr.updated}) : à mettre à jour`);
  const tab = `${tr.title} — Ampliplan`;
  if (tab.length > 70 || tr.title.length < 10) e.push(`titre d’onglet de ${tab.length} caractères (≤ 70)`);
  if (tr.description.length < 70 || tr.description.length > 160) e.push(`description de ${tr.description.length} caractères (70 à 160)`);
  if (tr.why?.length !== fr.why.length) e.push('« why » : nombre de paragraphes différent');
  if (tr.solutions?.length !== fr.solutions.length) e.push('nombre de solutions différent');
  else tr.solutions.forEach((s, i) => {
    if (!s.title || !s.who) e.push(`solution ${i + 1} sans titre ou sans « who »`);
    if (s.steps?.length !== fr.solutions[i].steps.length) e.push(`solution ${i + 1} : nombre d’étapes différent`);
  });
  const text = (a: Alert) => [a.plain, ...(a.why ?? []), ...(a.solutions ?? []).flatMap((s) => [s.title, s.who, ...(s.steps ?? [])])];
  const fT = text(fr);
  const tT = text(tr);
  if (fT.length === tT.length)
    fT.forEach((f, i) => {
      if (tagsOf(f).join('') !== tagsOf(tT[i] ?? '').join('')) e.push(`balises différentes du français : ${stripTags(tT[i] ?? '').slice(0, 60)}…`);
    });
  const all = tT.join('\n');
  if (JSON.stringify(refsOf(all)) !== JSON.stringify(refsOf(fT.join('\n')))) e.push(`références réglementaires différentes du français : ${refsOf(all).join(', ')} au lieu de ${refsOf(fT.join('\n')).join(', ')}`);
  const reg = STR[lang].reg;
  for (const other of ['RGIE', 'AREI', 'A.O.E.A.'].filter((r) => r !== reg)) if (all.includes(`(${other},`)) e.push(`règlement nommé « ${other} » au lieu de « ${reg} »`);
  return e.map((x) => `alerte ${lang}/${tr.slug} : ${x}`);
}

/** Lexique traduit : mêmes mots, dans le même ordre, mêmes articles liés, mêmes balises que le français. */
export function checkLexiqueTranslation(fr: LexEntry[], tr: LexEntry[], lang: Lang): string[] {
  const e: string[] = [];
  if (tr.length !== fr.length) e.push(`${tr.length} mots au lieu de ${fr.length}`);
  fr.forEach((f, i) => {
    const t = tr[i];
    if (!t) return;
    if (t.id !== f.id) e.push(`mot ${i + 1} : « ${t.id} » au lieu de « ${f.id} »`);
    else {
      if (JSON.stringify(t.see ?? []) !== JSON.stringify(f.see ?? [])) e.push(`${f.id} : « see » différent du français`);
      if (!t.term || !t.def) e.push(`${f.id} : terme ou définition vide`);
      if (tagsOf(t.def).join('') !== tagsOf(f.def).join('')) e.push(`${f.id} : balises différentes du français`);
    }
  });
  return e.map((x) => `lexique ${lang} : ${x}`);
}

/** Balises d'un texte d'article, sans la valeur des attributs traduits (aria-label, alt, title)
 *  ni les exposants, que les dates (« 1<sup>er</sup> juin ») n'ont pas dans toutes les langues. */
const articleTags = (s: string) =>
  tagsOf(s)
    .filter((x) => !/^<\/?sup>$/.test(x))
    .map((x) => x.replace(/\s(aria-label|alt|title)="[^"]*"/g, ' $1'));
/** Numéros d'articles du règlement cités (« RGIE, 4.2.4.3 b », « AREI 5.1.6.2 », « article 5.3.5.2 a »…). */
const regNumbers = (s: string) =>
  [...s.matchAll(/(?:RGIE|AREI|A\.O\.E\.A\.|[Aa]rti[ck]e?l(?:e|s|en)?|Art\.),?\s+(?:art(?:icle)?\.?\s*)?(\d+(?:\.\d+)+)/g)].map((m) => m[1]).sort();

/**
 * Article traduit (learn/<langue>/<slug>.html) comparé à l'article français : mêmes rubrique, ordre, exercice et
 * articles liés, même nombre de points à retenir, de questions et de sources, mêmes balises (attributs traduits
 * exceptés), mêmes numéros du règlement, nom du règlement de la langue, longueurs du titre d'onglet et de la
 * description. Un article français modifié après la traduction est signalé.
 */
export function checkArticleTranslation(fr: Article, tr: Article, lang: Lang): string[] {
  const e: string[] = [];
  for (const k of ['rubrique', 'order', 'exercise'] as const) if (tr[k] !== fr[k]) e.push(`« ${k} » différent du français`);
  if (JSON.stringify(tr.related ?? []) !== JSON.stringify(fr.related ?? [])) e.push('« related » différent du français');
  if (tr.updated < fr.updated) e.push(`article français modifié le ${fr.updated}, après la traduction (${tr.updated}) : à mettre à jour`);
  const tab = tr.pageTitle ?? `${stripTags(tr.title)} — Ampliplan`;
  if (tab.length > 70 || tab.length < 10) e.push(`titre d’onglet de ${tab.length} caractères (10 à 70) : ${tab}`);
  if (tr.description.length < 70 || tr.description.length > 160) e.push(`description de ${tr.description.length} caractères (70 à 160)`);
  if (tr.retenir?.length !== fr.retenir.length) e.push('« retenir » : nombre de points différent');
  if ((tr.faq ?? []).length !== (fr.faq ?? []).length) e.push('« faq » : nombre de questions différent');
  if ((tr.sources ?? []).length !== (fr.sources ?? []).length) e.push('« sources » : nombre différent');
  const parts = (a: Article) => [a.title, a.body, ...(a.retenir ?? []), ...(a.faq ?? []).flatMap((f) => [f.q, f.a])];
  const fP = parts(fr);
  const tP = parts(tr);
  if (fP.length === tP.length)
    fP.forEach((f, i) => {
      const a = articleTags(f);
      const b = articleTags(tP[i] ?? '');
      if (a.join('') !== b.join('')) {
        const d = a.findIndex((x, j) => x !== b[j]);
        const k = d < 0 ? a.length : d;
        e.push(`balises différentes du français (partie ${i + 1}, balise ${k + 1} : ${b[k] ?? 'absente'} au lieu de ${a[k] ?? 'aucune'})`);
      }
    });
  const all = tP.join('\n');
  const want = regNumbers(fP.join('\n'));
  const got = regNumbers(all);
  if (JSON.stringify(got) !== JSON.stringify(want)) e.push(`numéros du règlement différents du français : ${got.join(', ')} au lieu de ${want.join(', ')}`);
  const reg = STR[lang].reg;
  for (const other of ['RGIE', 'AREI', 'A.O.E.A.'].filter((r) => r !== reg)) if (new RegExp(`\\b${other.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ ,]`).test(stripTags(all))) e.push(`règlement nommé « ${other} » au lieu de « ${reg} »`);
  return e.map((x) => `article ${lang}/${tr.slug} : ${x}`);
}

/** Rubriques et textes d'exercices traduits : mêmes identifiants, tous les libellés et noms de circuits. */
export function checkLearnExtras(frRubs: Rubrique[], trRubs: Rubrique[] | undefined, mods: Map<string, ExerciseModule>, texts: Record<string, ExerciseText> | undefined, lang: Lang): string[] {
  const e: string[] = [];
  if (trRubs) {
    if (JSON.stringify(trRubs.map((r) => r.id)) !== JSON.stringify(frRubs.map((r) => r.id))) e.push('rubriques : identifiants ou ordre différents du français');
    for (const r of trRubs) if (!r.title || !r.intro) e.push(`rubrique ${r.id} : titre ou introduction vide`);
  }
  if (texts) {
    for (const [id, mod] of mods) {
      const t = texts[id];
      if (!t) {
        e.push(`exercice ${id} : textes absents`);
        continue;
      }
      if (!t.title || !t.task || !t.unifilarCaption) e.push(`exercice ${id} : titre, consigne ou légende vide`);
      if (tagsOf(t.task).join('') !== tagsOf(mod.exercise.task).join('')) e.push(`exercice ${id} : balises de la consigne différentes du français`);
      for (const d of mod.exercise.devices) if (!t.labels?.[d.id]) e.push(`exercice ${id} : nom de l’appareil « ${d.id} » absent`);
      const names: string[] = [];
      mod.unifilar((_k, props) => {
        if (typeof props?.circuitName === 'string') names.push(props.circuitName);
        return { kind: 'board', id: '', props: {}, children: [] } as never;
      });
      for (const n of names) if (!t.circuitNames?.[n]) e.push(`exercice ${id} : nom de circuit « ${n} » non traduit`);
    }
  }
  return e.map((x) => `${lang} : ${x}`);
}
