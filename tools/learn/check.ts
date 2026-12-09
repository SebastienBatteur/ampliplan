// npm run learn:check -- [slug…] : vérifie les articles (tous sans argument) et leurs exercices
import { join } from 'node:path';
import { hasLexique, readAlerts, readArticles, readLexique } from './build';
import { TRANSLATED } from './i18n';
import { checkAlert, checkAlertTranslation, checkArticle, checkExercise, checkLexiqueTranslation, loadSim, readPlan } from './validate';

const root = join(__dirname, '..', '..');
const plan = readPlan(root);
const want = process.argv.slice(2).filter((a) => a !== '--');
const sim = loadSim(root);
const arts = readArticles(root).filter((a) => !want.length || want.includes(a.slug));
const errors: string[] = [];
for (const a of arts) {
  errors.push(...checkArticle(a, plan));
  if (a.exercise) errors.push(...(await checkExercise(root, a.exercise, sim)));
}
const alerts = readAlerts(root).filter((a) => !want.length || want.includes(a.slug));
for (const a of alerts) errors.push(...checkAlert(a, plan));
const frAlerts = new Map(readAlerts(root).map((a) => [a.slug, a]));
let translated = 0;
for (const lang of TRANSLATED) {
  for (const a of readAlerts(root, lang).filter((x) => !want.length || want.includes(x.slug))) {
    const fr = frAlerts.get(a.slug);
    if (!fr) errors.push(`alerte ${lang}/${a.slug} : pas de fiche française du même nom`);
    else errors.push(...checkAlertTranslation(fr, a, lang));
    translated++;
  }
  if (!want.length && hasLexique(root, lang)) errors.push(...checkLexiqueTranslation(readLexique(root), readLexique(root, lang), lang));
}
for (const w of want.filter((x) => !alerts.some((a) => a.slug === x))) if (!arts.some((a) => a.slug === w)) errors.push(`${w} : fichier learn/fr/${w}.html absent`);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`OK : ${arts.length} article(s), ${alerts.length} fiche(s) d’alerte et ${translated} fiche(s) traduite(s) vérifiés`);
