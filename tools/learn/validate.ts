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
import { stripTags, type Alert, type Article } from './build';
import { ALERT_PAGES } from '../../src/rules/alertPages';
import { requirementOfRule } from '../../src/regulations';
import type { Exercise, ExerciseModule } from './types';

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
