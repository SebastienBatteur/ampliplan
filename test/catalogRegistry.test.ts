/**
 * Catalogue des règles et registre des exigences d'accord : une exigence dont la valeur n'est pas retrouvée dans le
 * RGIE (« insufficientlyDocumented ») ne peut pas être cataloguée comme non-conformité ; la source citée est le texte
 * de référence du registre.
 */
import { describe, expect, it } from 'vitest';
import { BE_RULES } from '../src/rules/be/catalog';
import { REQUIREMENTS } from '../src/regulations/be/requirements';
import { RGIE_L1_V07 } from '../src/regulations/be/source';

describe('catalogue et registre', () => {
  it('exigence insuffisamment documentée : jamais une non-conformité au catalogue', () => {
    const bad = REQUIREMENTS.filter((q) => q.nature === 'insufficientlyDocumented').flatMap((q) =>
      q.rules.filter((id) => BE_RULES[id]?.kind === 'nonCompliance').map((id) => `${q.id} → ${id}`),
    );
    expect(bad).toEqual([]);
  });
  it('source des règles : version du texte de référence', () => {
    expect(BE_RULES['R-RCD-TRIP'].source).toContain(`version ${RGIE_L1_V07.version}`);
    expect(BE_RULES['R-RCD-TRIP'].source).toContain(RGIE_L1_V07.legal);
  });
});
