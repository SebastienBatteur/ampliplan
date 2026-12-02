/**
 * Texte officiel en ligne dans la langue de l'utilisateur (demande du 02/12/2026) : RGIE (français), AREI
 * (néerlandais), A.O.E.A. (allemand, traduction plus ancienne : signalée) ; l'anglais, sans version officielle,
 * renvoie au français. Lien affiché dans le panneau Contrôle.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { officialText } from '../src/regulations';
import { CheckPanel } from '../src/ui/CheckPanel';
import { useStore } from '../src/store';
import { emptyProject } from '../src/model/tree';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
});

const BASE = 'https://economie.fgov.be/sites/default/files/Files/Publications/files/';

describe('texte officiel par langue', () => {
  it('adresses officielles du SPF Économie', () => {
    expect(officialText('fr').url).toBe(BASE + 'RGIE-Annexe-Livre-1-Installations-a-basse-tenstion-et-a-tres-basse-tension-2026.pdf');
    expect(officialText('nl').url).toBe(BASE + 'AREI-Bijlage-Boek-1-installaties-op-laagspanning-en-op-zeer-lage-spanning-2026.pdf');
    expect(officialText('de').url).toBe(BASE + 'AVBEA-Anlage-Buch-1-Niederspannungs-und-Kleinspannungsanlagen.pdf');
    expect(officialText('en').url).toBe(officialText('fr').url);
  });
  it('la traduction allemande est signalée plus ancienne que la version de référence', () => {
    expect(officialText('de')).toMatchObject({ version: '06', publishedOn: '2026-04-23', older: true });
    expect(officialText('nl')).toMatchObject({ version: '07', older: false });
  });
  it('panneau Contrôle : lien vers le PDF de la langue', () => {
    for (const [lang, part] of [['nl', 'AREI-Bijlage'], ['de', 'AVBEA-Anlage']] as const) {
      act(() => {
        useStore.getState().setLang(lang);
        useStore.getState().loadProject(emptyProject(), 'x.voltaplan');
      });
      host = document.createElement('div');
      document.body.append(host);
      root = createRoot(host);
      act(() => root!.render(<CheckPanel />));
      const a = [...host.querySelectorAll('a')].find((x) => x.href.includes(part));
      expect(a, lang).toBeDefined();
      expect(a!.rel).toContain('noopener');
      expect(a!.textContent).toContain(lang === 'de' ? '23.04.2026' : '15/09/2026');
      act(() => root!.unmount());
      root = null;
      host.remove();
    }
    act(() => useStore.getState().setLang('fr'));
  });
});
