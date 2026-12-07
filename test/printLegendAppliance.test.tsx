/**
 * Légende du dossier imprimé : un appareil « Autre » nommé (poêle à pellets…) a sa ligne, dessiné comme sur le plan
 * (début du nom dans le symbole) et décrit par son nom complet, pas par « Autre » ni par sa localisation.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeLabelFn } from '../src/ui/labels';
import { PrintDocument, type PrintSections } from '../src/print/PrintDocument';
import { computeNumbering, createNode, emptyProject } from '../src/model/tree';
import { translate } from '../src/i18n';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);
const SECTIONS: PrintSections = { unifilar: false, plan: false, board: false, circuits: false, legend: true, labels: false, checks: false, measures: false, bom: false };

describe('légende : appareil « Autre » nommé', () => {
  it('une ligne par nom, symbole avec le début du nom, texte = nom complet', () => {
    const p = emptyProject();
    const board30 = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
    const unnamed = createNode('appliance', { applianceType: 'other' });
    const stove = createNode('appliance', { applianceType: 'other', name: 'Poele à pellet', location: 'Salon' });
    const cable = { ...createNode('cable', { section: 2.5 }), children: [createNode('socket'), unnamed, stove] };
    board30.children.push({ ...createNode('protection', { device: 'mcb', ratedCurrent: 20 }), children: [cable] });
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
    const html = renderToStaticMarkup(<PrintDocument ctx={ctx} format="A4" sections={SECTIONS} />);
    const items = [...html.matchAll(/<div class="legend-item[^"]*"[^>]*>(.*?)<\/div>/g)].map((m) => m[1]);
    const line = items.find((x) => x.includes('<span>Poele à pellet</span>'));
    expect(line).toBeTruthy();
    expect(line).toContain('>Poel</text>');
    expect(items.some((x) => x.includes('<span>Autre</span>'))).toBe(true);
    expect(html).not.toContain('Salon');
  });
});
