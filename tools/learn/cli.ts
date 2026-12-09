// npm run learn:build : écrit les pages de site/apprendre/ et site/<langue>/apprendre/ (et retire celles dont la source a disparu)
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, buildLang } from './build';
import { TRANSLATED, learnDir } from './i18n';

const root = resolve(__dirname, '..', '..');
const sets: [string, Map<string, string>][] = [[learnDir('fr'), await build(root)], ...(await Promise.all(TRANSLATED.map(async (l): Promise<[string, Map<string, string>]> => [learnDir(l), await buildLang(root, l)])))];
for (const [sub, pages] of sets) {
  const dir = join(root, 'site', sub);
  mkdirSync(dir, { recursive: true });
  let changed = 0;
  for (const [f, html] of pages) {
    const p = join(dir, f);
    let old = '';
    try {
      old = readFileSync(p, 'utf8');
    } catch {
      // nouvelle page
    }
    if (old !== html) {
      writeFileSync(p, html);
      changed++;
    }
  }
  for (const f of readdirSync(dir)) if (f.endsWith('.html') && !pages.has(f)) {
    unlinkSync(join(dir, f));
    changed++;
  }
  console.log(`site/${sub} : ${pages.size} pages (${changed} modifiées)`);
}
