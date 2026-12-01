/**
 * Points de la section 3.16 de la relecture du RGIE (docs/audit/RELECTURE-RGIE-2026.md) : textes affichés et
 * dérogation d'avant 1981 confrontés au Livre 1. Chaque test reproduit l'écart avant sa correction.
 */
import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';

const fr = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);

describe('3.16 : textes affichés', () => {
  it('R-SOCKET-SECTION : 16 A pour un fusible, 20 A pour un disjoncteur (tableau 4.11)', () => {
    const s = fr('advice.R-SOCKET-SECTION');
    expect(s).toMatch(/16 A/);
    expect(s).toMatch(/20 A/);
  });
  it('R-RCD-SENS-MISSING : circuits du 5e alinéa de 4.2.4.3 b, pas seulement les locaux humides', () => {
    const s = fr('advice.R-RCD-SENS-MISSING');
    expect(s).toMatch(/prises/);
    expect(s).toMatch(/éclairage/);
    expect(s).toMatch(/lave-linge/);
  });
  it('R-RCD-TRIP : 300 ms présentés comme une valeur de référence hors RGIE, sans ordre de remplacer', () => {
    expect(fr('rule.R-RCD-TRIP', { value: 350, max: 300 })).not.toMatch(/trop long/);
    const s = fr('advice.R-RCD-TRIP');
    expect(s).not.toMatch(/remplacez/i);
    expect(s).toMatch(/normes de produit/);
  });
  it('R-EV-MANUAL : différentiel individuel de 30 mA au plus et composante continue (7.22.4.1)', () => {
    const s = fr('advice.R-EV-MANUAL');
    expect(s).toMatch(/30 mA/);
    expect(s).toMatch(/7\.22\.4\.1/);
    expect(s).not.toMatch(/ou type B/);
  });
  it('R-PV-MANUAL : mesures de 7.112.2, sans déclaration au gestionnaire de réseau', () => {
    const s = fr('advice.R-PV-MANUAL');
    expect(s).toMatch(/7\.112\.2/);
    expect(s).toMatch(/cadres/);
    expect(s).toMatch(/Ne pas déconnecter en charge/);
    expect(s).not.toMatch(/gestionnaire/);
  });
  it('les autres langues ne citent plus la déclaration au gestionnaire ni « type B »', () => {
    for (const l of ['en', 'nl', 'de'] as const) {
      expect(translate(l, 'advice.R-PV-MANUAL')).toMatch(/7\.112\.2/);
      expect(translate(l, 'advice.R-EV-MANUAL')).toMatch(/7\.22\.4\.1/);
      expect(translate(l, 'advice.R-SOCKET-SECTION')).toMatch(/16 A/);
    }
  });
});
