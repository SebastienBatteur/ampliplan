/**
 * Contrôle et dossier : les constats séparés en travaux sur l'installation (le schéma change), vérifications et
 * mesures sur place (rien ne change dans le schéma), informations à compléter, exigences documentaires.
 */
import { describe, expect, it } from 'vitest';
import { findingGroup, type Finding } from '../src/rules';
import { findingRows } from '../src/print/PrintDocument';

const f = (o: Partial<Finding>): Finding => ({ ruleId: 'R-X', severity: 'warning', ...o });

describe('groupes de constats', () => {
  it('travaux, sur place, à compléter, dossier', () => {
    expect(findingGroup(f({ ruleId: 'R-RCD30-MAX', status: 'nonCompliant', requirement: 'physical' }))).toBe('works');
    expect(findingGroup(f({ ruleId: 'R-SOCKET-MAX', status: 'manualCheck', requirement: 'physical' }))).toBe('works');
    expect(findingGroup(f({ ruleId: 'R-RCD-TEST', status: 'manualCheck', knowledge: 'measureNeeded' }))).toBe('onSite');
    expect(findingGroup(f({ ruleId: 'R-VDROP', status: 'manualCheck', knowledge: 'unknown' }))).toBe('data');
    expect(findingGroup(f({ ruleId: 'R-X', status: 'potential', knowledge: 'deduced' }))).toBe('data');
    expect(findingGroup(f({ ruleId: 'R-CIRCUIT-NAME', status: 'recommendation', requirement: 'documentary', knowledge: 'measureNeeded' }))).toBe('documentary');
  });

  it('dossier imprimé : un titre par groupe, dans cet ordre', () => {
    const rows = findingRows([
      f({ ruleId: 'R-CIRCUIT-NAME', requirement: 'documentary' }),
      f({ ruleId: 'R-VDROP', knowledge: 'unknown' }),
      f({ ruleId: 'R-RCD-TEST', knowledge: 'measureNeeded' }),
      f({ ruleId: 'R-RCD30-MAX', status: 'nonCompliant' }),
    ]);
    expect(rows.map((r) => r.head ?? r.f.ruleId)).toEqual(['works', 'R-RCD30-MAX', 'onSite', 'R-RCD-TEST', 'data', 'R-VDROP', 'documentary', 'R-CIRCUIT-NAME']);
  });
});
