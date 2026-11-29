/**
 * Point 9 de la revue du 29/11/2026 : la caractéristique « S » (différentiel sélectif) est une propriété séparée du
 * type (AC, A, F, B), lue aussi par les imports qui l'écrivent dans le type (« A S », « A-S », « AS »).
 */
import { describe, expect, it } from 'vitest';
import { splitRcdType } from '../src/model/rcd';

describe('caractéristique S du différentiel', () => {
  it('type et caractéristique S séparés', () => {
    expect(splitRcdType('A S')).toEqual({ rcdType: 'A', rcdSelective: true });
    expect(splitRcdType('a-s')).toEqual({ rcdType: 'A', rcdSelective: true });
    expect(splitRcdType('ACS')).toEqual({ rcdType: 'AC', rcdSelective: true });
    expect(splitRcdType('B')).toEqual({ rcdType: 'B' });
    expect(splitRcdType('AC')).toEqual({ rcdType: 'AC' });
    expect(splitRcdType(undefined)).toEqual({});
    // Valeur inconnue : gardée telle quelle, rien n'est déduit
    expect(splitRcdType('HPI')).toEqual({ rcdType: 'HPI' });
  });
});
