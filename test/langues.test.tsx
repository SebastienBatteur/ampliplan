/**
 * Affichage des constats selon la langue (demande du 01/12/2026, après l'essai dans l'application) : séparateur
 * décimal, ligne « Dérogation » traduite (nom du règlement, « point », ponctuation), et texte E1 sur la protection du
 * gestionnaire de réseau (5.3.5.5 j).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { CheckPanel, derogationText, ruleText } from '../src/ui/CheckPanel';
import { useStore } from '../src/store';
import { checkProject } from '../src/rules';
import { translate, type Lang } from '../src/i18n';
import { circuit, existing, node, project } from './rule-cases/fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

const t = (l: Lang) => (k: string, p?: Record<string, string | number>) => translate(l, k, p);
const pre1981 = () => existing(project(circuit('mcb', 10, 1, [node('light')], 'Éclairage')), '1975-01-01').p;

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

describe('ligne « Dérogation » traduite', () => {
  const d = () => checkProject(pre1981()).find((x) => x.ruleId === 'R-CABLE-MIN')!.derogation!;
  it('français inchangé', () => {
    expect(derogationText(d(), t('fr'))).toBe('RGIE (8.2.1, point 5 ; 8.2.1, point 3)');
  });
  it('néerlandais : AREI, « punt », ponctuation néerlandaise', () => {
    expect(derogationText(d(), t('nl'))).toBe('AREI (8.2.1, punt 5; 8.2.1, punt 3)');
  });
  it('allemand (A.O.E.A.) et anglais : « Punkt » / « point », sans espace avant le point-virgule', () => {
    expect(derogationText(d(), t('de'))).toBe('A.O.E.A. (8.2.1, Punkt 5; 8.2.1, Punkt 3)');
    expect(derogationText(d(), t('en'))).toBe('RGIE (8.2.1, point 5; 8.2.1, point 3)');
  });
  it('une dérogation saisie par l’utilisateur garde son texte', () => {
    expect(derogationText({ reason: 'Accord de l’organisme', reference: 'PV 12' }, t('nl'))).toBe('Accord de l’organisme (PV 12)');
  });
  it('panneau en néerlandais : « Afwijking: AREI », « Advies: » sans espace avant les deux-points', () => {
    act(() => {
      useStore.getState().setLang('nl');
      useStore.getState().loadProject(pre1981(), 'oud.voltaplan');
    });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<CheckPanel />));
    const card = [...host.querySelectorAll('.rule-id')].find((e) => e.textContent === 'R-CABLE-MIN')!.closest('.finding') as HTMLElement;
    expect(card.textContent).toContain('Afwijking: AREI (8.2.1, punt 5; 8.2.1, punt 3)');
    expect(card.textContent).toContain('Advies:');
    expect(card.textContent).not.toMatch(/ :/);
    act(() => useStore.getState().setLang('fr'));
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

describe('nom du règlement dans les libellés des éditions et du référentiel (essai dans l’application, 02/12/2026)', () => {
  it('AREI en néerlandais, A.O.E.A. en allemand, RGIE en français et en anglais', async () => {
    const { BE_EDITIONS } = await import('../src/rules/be/catalog');
    const { belgium } = await import('../src/rules/be/rgie');
    const named = [...BE_EDITIONS.map((e) => e.label), belgium.label].filter((label) => /RGIE/.test(label.fr ?? ''));
    expect(named).toHaveLength(3);
    for (const label of named) {
      expect(label.nl).toMatch(/AREI/);
      expect(label.de).toMatch(/A\.O\.E\.A\./);
      expect(label.de).not.toMatch(/AREI|RGIE/);
      expect(label.en).toMatch(/RGIE/);
    }
  });
});
