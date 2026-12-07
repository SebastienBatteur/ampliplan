// @vitest-environment node
/**
 * Audit de clôture RGIE, D : mesures et date lues automatiquement (texte d'un dossier PDF, année Condui convertie en
 * date) sont marquées « importées » (provenance sur l'élément réservé `@project`) ; elles ne rendent aucune exigence
 * « satisfaite », la non-conformité qui en découle reste « potentielle », et une saisie de l'utilisateur les confirme.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { evaluateProject } from '../src/regulations';
import { importPdfDossier, type PdfText } from '../src/import/pdfDossier';
import { importCondui } from '../src/import/condui';
import { markProjectFields } from '../src/assist/evidence';
import { useStore } from '../src/store';
import { circuit, project } from './rule-cases/fixtures';

const t = (page: number, x: number, y: number, str: string, size = 9): PdfText => ({ page, x, y, str, size });
function pdf() {
  const xs = [46, 81, 173, 232, 316, 442];
  const items: PdfText[] = ['Circuit', 'Description', 'Protection', 'Câble', 'Différentiel', 'Points'].map((h, i) => t(1, xs[i], 90, h, 8));
  ['A', 'Prises séjour', 'C20 · 2P', 'XVB Cca 3G2,5²', '30 mA', '3'].forEach((c, i) => items.push(t(1, xs[i], 108, c)));
  items.push(t(3, 72, 523, 'Mise à la terre'), t(3, 653, 523, '12 Ω'), t(3, 72, 577, 'Isolatieweerstand'), t(3, 653, 577, '2.5 MΩ'));
  items.push(t(1, 223, 600, "Date de l'installation: du 01/01/2022 au 01/02/2022"));
  return importPdfDossier(items, [{ width: 595, height: 842 }, { width: 595, height: 842 }, { width: 595, height: 842 }]).project;
}
const out = (p: ReturnType<typeof pdf>, id: string) => evaluateProject(p).find((r) => r.id === id)?.outcome;

describe('D — champs du projet lus automatiquement', () => {
  it('dossier PDF : terre, isolement et date marqués « importés »', () => {
    const p = pdf();
    const fields = p.evidence!.provenance.filter((x) => x.nodeId === '@project').map((x) => [x.prop, x.basis]);
    expect(fields).toEqual(expect.arrayContaining([['measurements.earthResistanceOhm', 'imported'], ['measurements.insulationMOhm', 'imported'], ['meta.installationDate', 'imported']]));
  });
  it('les exigences qui en dépendent ne sont pas « satisfaites » ; un signalement global liste les valeurs à confirmer', () => {
    const p = pdf();
    expect(out(p, 'BE-EARTH-RESISTANCE')).toBe('toVerify');
    const f = checkProject(p).find((x) => x.ruleId === 'R-UNCONFIRMED' && !x.nodeId);
    expect(String(f?.params?.props)).toContain('measurements.earthResistanceOhm');
  });
  it('Condui : année de construction convertie en date → date « importée »', () => {
    const { project: p } = importCondui(JSON.stringify({ schemaVersion: '2.3.0', project: { name: 'Essai', yearOfConstruction: 2023 }, building: {}, disciplines: { electrical: {} } }));
    expect(p.meta.installationDate).toBe('2023');
    expect(p.evidence?.provenance.some((x) => x.nodeId === '@project' && x.prop === 'meta.installationDate' && x.basis === 'imported')).toBe(true);
  });
  it('non-conformité fondée sur une terre importée → anomalie potentielle', () => {
    const p = project(circuit('mcb', 16, 2.5)).p;
    p.measurements.earthResistanceOhm = 150;
    expect(checkProject(p).find((x) => x.ruleId === 'R-EARTH-VALUE')?.status).toBe('nonCompliant');
    markProjectFields(p, ['measurements.earthResistanceOhm'], 'pdf');
    expect(checkProject(p).find((x) => x.ruleId === 'R-EARTH-VALUE')?.status).toBe('potential');
  });
  it('saisie de l’utilisateur (panneau Projet) : la valeur n’est plus « importée »', () => {
    const p = project(circuit('mcb', 16, 2.5)).p;
    markProjectFields(p, ['measurements.earthResistanceOhm', 'meta.installationDate'], 'pdf');
    useStore.getState().loadProject(p, 'x.ampliplan');
    useStore.getState().setMeasurements({ earthResistanceOhm: 12 });
    useStore.getState().setMeta({ installationDate: '2022-01-01' });
    const q = useStore.getState().project;
    expect(q.evidence!.provenance.filter((x) => x.nodeId === '@project')).toEqual([]);
    expect(evaluateProject(q).find((r) => r.id === 'BE-EARTH-RESISTANCE')?.outcome).toBe('satisfied');
  });
});
