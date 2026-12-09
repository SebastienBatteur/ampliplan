/** Bureau : un double-clic sur le projet déjà ouvert ne le rouvre pas (src/App.tsx, openLaunched). */
import { describe, expect, it } from 'vitest';
import { isCurrentFile } from '../src/io/files';

describe('isCurrentFile (double-clic sur le projet déjà ouvert)', () => {
  it('aucun fichier ouvert : jamais le même', () => {
    expect(isCurrentFile('C:\\a\\p.ampliplan', null)).toBe(false);
  });
  it('Windows : casse et barres obliques ignorées', () => {
    expect(isCurrentFile('c:\\Users\\Seb\\Desktop\\P.ampliplan', 'C:\\Users\\SEB\\Desktop\\p.ampliplan')).toBe(true);
    expect(isCurrentFile('C:/Users/SEB/Desktop/p.ampliplan', 'C:\\Users\\SEB\\Desktop\\p.ampliplan')).toBe(true);
    expect(isCurrentFile('\\\\nas\\partage\\p.ampliplan', '\\\\NAS\\partage\\p.ampliplan')).toBe(true);
  });
  it('autre fichier : différent', () => {
    expect(isCurrentFile('C:\\a\\autre.ampliplan', 'C:\\a\\p.ampliplan')).toBe(false);
  });
  it('macOS et Linux : chemins comparés tels quels', () => {
    expect(isCurrentFile('/home/seb/p.ampliplan', '/home/seb/p.ampliplan')).toBe(true);
    expect(isCurrentFile('/home/seb/P.ampliplan', '/home/seb/p.ampliplan')).toBe(false);
  });
});
