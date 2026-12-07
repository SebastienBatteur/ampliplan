/**
 * Affichette de 8.2.1 point 3 (relecture RGIE, section 3.16) : le rappel doit se voir là où l'utilisateur lit le
 * constat — panneau Contrôle (où le conseil général est masqué en cas de dérogation) et dossier imprimé (qui
 * n'affiche que le texte du constat). Trouvé par l'essai dans l'application du 01/12/2026.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { CheckPanel, ruleText } from '../src/ui/CheckPanel';
import { useStore } from '../src/store';
import { checkProject } from '../src/rules';
import { translate } from '../src/i18n';
import { circuit, existing, node, project } from './rule-cases/fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

const pre1981 = () => existing(project(circuit('mcb', 10, 1, [node('light')], 'Éclairage')), '1975-01-01').p;

describe('affichette d’avant 1981 visible', () => {
  it('panneau Contrôle : le constat en dérogation rappelle l’affichette', () => {
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(pre1981(), 'ancien.ampliplan');
    });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<CheckPanel />));
    const card = [...host.querySelectorAll('.rule-id')].find((e) => e.textContent === 'R-CABLE-MIN')!.closest('.finding') as HTMLElement;
    expect(card.textContent).toMatch(/affichette/);
    expect(card.textContent).toMatch(/8\.2\.1, point 3/);
    // le conseil propre au cas s'affiche sous la dérogation (le conseil général reste masqué)
    expect(card.textContent).toMatch(/Conseil :.*Vérifiez sa présence/);
    expect(card.textContent).not.toMatch(/2,5 mm² pour les prises|au moins 1,5 mm²/);
  });
  it('texte du constat (repris par le dossier imprimé) : l’affichette y figure, dans les 4 langues', () => {
    const f = checkProject(pre1981()).find((x) => x.ruleId === 'R-CABLE-MIN')!;
    expect(ruleText(f, (k, p) => translate('fr', k, p))).toMatch(/affichette/);
    for (const l of ['nl', 'en', 'de'] as const) expect(ruleText(f, (k, p) => translate(l, k, p))).toMatch(/8\.2\.1/);
  });
});
