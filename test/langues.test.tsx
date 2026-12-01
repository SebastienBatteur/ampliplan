/**
 * Affichage des constats selon la langue (demande du 01/12/2026, après l'essai dans l'application) : séparateur
 * décimal, ligne « Dérogation » traduite (nom du règlement, « point », ponctuation), et texte E1 sur la protection du
 * gestionnaire de réseau (5.3.5.5 j).
 */
import { describe, expect, it } from 'vitest';
import { ruleText } from '../src/ui/CheckPanel';
import { checkProject } from '../src/rules';
import { translate, type Lang } from '../src/i18n';
import { circuit, node, project } from './rule-cases/fixtures';


const t = (l: Lang) => (k: string, p?: Record<string, string | number>) => translate(l, k, p);

describe('nombres des constats selon la langue', () => {
  const f = () => checkProject(project(circuit('mcb', 6, 0.5, [node('pushButton')], 'Commande')).p).find((x) => x.ruleId === 'R-CABLE-MIN')!;
  it('virgule en français, néerlandais et allemand ; point en anglais', () => {
    for (const l of ['fr', 'nl', 'de'] as const) {
      expect(ruleText(f(), t(l))).toMatch(/0,5 mm²/);
      expect(ruleText(f(), t(l))).not.toMatch(/0\.5/);
    }
    expect(ruleText(f(), t('en'))).toMatch(/0\.5 mm²/);
  });
});


describe('E1 : protection du gestionnaire de réseau (5.3.5.5 j)', () => {
  it('le texte « à vérifier » dit quand la protection du gestionnaire suffit', () => {
    const b = project(circuit('mcb', 16, 2.5));
    const cable = node('cable', { section: 2.5, length: 5 }, [node('socket', { earth: true, childSafety: true })]);
    b.p.roots[0].children[0].children.push(cable);
    const f = checkProject(b.p).find((x) => x.ruleId === 'R-CABLE-NO-OVERCURRENT' && x.nodeId === cable.id)!;
    const s = ruleText(f, t('fr'));
    expect(s).toMatch(/gestionnaire de réseau/);
    expect(s).toMatch(/5\.3\.5\.5 j/);
    for (const l of ['nl', 'en', 'de'] as const) expect(ruleText(f, t(l))).toMatch(/5\.3\.5\.5 j/);
  });
});
