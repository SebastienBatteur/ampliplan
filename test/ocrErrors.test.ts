/** Lecture locale qui échoue : un échec de téléchargement est expliqué, le reste montré tel quel. */
import { describe, expect, it } from 'vitest';
import { isFetchFailure, ocrErrorText } from '../src/ocr/errors';

const t = (k: string, p?: Record<string, string | number>) => k + (p ? ' ' + JSON.stringify(p) : '');

describe('ocrErrorText', () => {
  it('fichiers du moteur non téléchargés : message expliqué', () => {
    expect(isFetchFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isFetchFailure('NetworkError when attempting to fetch resource.')).toBe(true);
    expect(isFetchFailure(new Error('Network error while fetching https://x/fra.traineddata.gz'))).toBe(true);
    expect(ocrErrorText(new TypeError('Failed to fetch'), t)).toBe('ocr.filesUnavailable');
  });

  it('autre erreur : montrée, sans parler d’IA', () => {
    expect(ocrErrorText(new Error('image illisible'), t)).toBe('ocr.error {"msg":"image illisible"}');
  });
});
