/** Phrase secrète trop courte ou fausse : message dans la langue choisie, plus en français partout. */
import { describe, expect, it } from 'vitest';
import { seal, unseal } from '../src/ai/secureStore';
import { errorText } from '../src/ui/errors';
import { translate } from '../src/i18n';

const en = (k: string, p?: Record<string, string | number>) => translate('en', k, p);

describe('erreurs de la phrase secrète traduites', () => {
  it('trop courte', async () => {
    const e = await seal('clé', 'court').catch((x: unknown) => x);
    expect(errorText(e, en)).toBe('The passphrase must contain at least 8 characters.');
  });
  it('incorrecte', async () => {
    const sealed = await seal('clé', 'bonne phrase', 1000);
    const e = await unseal(sealed, 'mauvaise phrase').catch((x: unknown) => x);
    expect(errorText(e, en)).toBe('Incorrect passphrase.');
  });
});
