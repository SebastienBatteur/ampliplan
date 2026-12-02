/**
 * Aucun texte de constat affiché (règle et conseil) ne garde un paramètre non remplacé (« {state} »…) ni une clé de
 * traduction brute (« enum.applianceType.motor »…), dans les 4 langues : tous les cas de règles, plus les cas ajoutés
 * par la relecture du RGIE ou les essais dans l'application dont aucun cas ne couvre le texte.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { adviceText, ruleText } from '../src/ui/CheckPanel';
import { translate } from '../src/i18n';
import type { Project } from '../src/model/types';
import { CASES as G1 } from './rule-cases/g1';
import { CASES as G2 } from './rule-cases/g2';
import { CASES as G3 } from './rule-cases/g3';
import { CASES as G4 } from './rule-cases/g4';
import { circuit, node, project } from './rule-cases/fixtures';

const LANGS = ['fr', 'nl', 'en', 'de'] as const;
const LEFT = /\{\w+\}|\b(?:enum|prop|kind|rule|advice|reason|survey|bonding|assist|knowledge)\.[A-Za-z]/;

function leftovers(p: Project): string[] {
  const out: string[] = [];
  for (const f of checkProject(p))
    for (const l of LANGS) {
      const t = (k: string, params?: Record<string, string | number>) => translate(l, k, params);
      for (const s of [ruleText(f, t), adviceText(f, t) ?? '']) if (LEFT.test(s)) out.push(`${l} ${f.ruleId}: ${s}`);
    }
  return out;
}

describe('textes des constats : aucun paramètre non remplacé', () => {
  it('essai dans l’application : moteur de puissance inconnue sur un circuit partagé', () => {
    const p = project(circuit('mcb', 16, 2.5, [node('socket', { earth: true, childSafety: true }), node('motor')], 'Atelier')).p;
    expect(checkProject(p).some((f) => f.ruleId === 'R-DEDICATED-CIRCUIT')).toBe(true);
    expect(leftovers(p)).toEqual([]);
  });
  it('relecture RGIE, E3 : salle de bain, liaison supplémentaire non renseignée', () => {
    const p = project(circuit('mcb', 20, 2.5, [node('socket', { earth: true, childSafety: true })], 'Salle de bain', { wetRoom: 'yes' })).p;
    expect(leftovers(p)).toEqual([]);
  });
  it('tous les cas de règles', () => {
    const all = [...G1, ...G2, ...G3, ...G4].filter((c) => !c.notModelled).flatMap((c) => leftovers(c.build()).map((s) => `${c.rule} « ${c.title} » — ${s}`));
    expect([...new Set(all)]).toEqual([]);
  });
});
