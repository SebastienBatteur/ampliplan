/**
 * Étiquettes de porte des tableaux : lien du dossier (https) ou texte hors ligne, QR encodé en UTF-8 ; informations du
 * tableau et pictogramme (retour d'usage du 7/12/2026).
 */
import { describe, expect, it } from 'vitest';
import qrcode from 'qrcode-generator';
import { renderToStaticMarkup } from 'react-dom/server';
import { isHttpsUrl, qrLabelPayload } from '../src/print/qrLabel';
import { buildPages, type PrintSections } from '../src/print/PrintDocument';
import { enclosures } from '../src/board/model';
import { makeLabelFn } from '../src/ui/labels';
import { computeNumbering, createNode, emptyProject, walk } from '../src/model/tree';
import type { Project } from '../src/model/types';
import { translate } from '../src/i18n';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);

describe('étiquette QR du coffret', () => {
  it('lien https du dossier si renseigné, sinon texte lisible hors ligne', () => {
    const m = emptyProject().meta;
    m.docNumber = '2026-014';
    m.site = { street: 'Rue des Lilas', number: '5', postalCode: '7500', city: 'Tournai' };
    m.installer = { name: 'Élec SRL', phone: '0470 00 00 00', address: {} };
    const text = qrLabelPayload(m, t);
    expect(text).toContain('2026-014');
    expect(text).toContain('Rue des Lilas 5, 7500 Tournai');
    expect(text).toContain('Élec SRL — 0470 00 00 00');
    m.dossierUrl = 'https://drive.google.com/file/d/abc/view';
    expect(qrLabelPayload(m, t)).toBe('https://drive.google.com/file/d/abc/view');
    m.dossierUrl = 'javascript:alert(1)';
    expect(qrLabelPayload(m, t)).toContain('2026-014');
    expect(isHttpsUrl('http://exemple.be')).toBe(false);
  });

  it('accents encodés en UTF-8 (2 octets pour « É »)', () => {
    const bytes = new TextEncoder().encode('É');
    expect(bytes.length).toBe(2);
    const q = qrcode(0, 'L');
    q.addData(String.fromCharCode(...bytes), 'Byte');
    q.make();
    expect(q.getModuleCount()).toBeGreaterThan(0);
  });
});

describe('étiquettes de porte des tableaux', () => {
  const SECTIONS: PrintSections = { unifilar: false, plan: false, board: false, circuits: false, legend: false, labels: false, checks: false, measures: false, bom: false, qrLabel: true };

  /** Tableau principal et un sous-tableau « Garage » alimenté par une canalisation. */
  function project(): Project {
    const p = emptyProject();
    p.meta.supply = '3N x 400V ~ 50Hz';
    const main = enclosures(p.roots)[0].board;
    const sub = createNode('board', { name: 'Garage' });
    main.children.push({ ...createNode('protection', { device: 'mcb', ratedCurrent: 32, poles: '4P' }), children: [{ ...createNode('cable'), children: [sub] }] });
    return p;
  }

  function cards(p: Project) {
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: [], draft: 'none' as const, lang: 'fr' as const };
    const html = buildPages(ctx, 'A4', SECTIONS)
      .filter((pg) => pg.kind === t('print.qrLabel'))
      .map((pg) => renderToStaticMarkup(<>{pg.body}</>).replace(/<!-- -->/g, ''))
      .join('');
    return html.split('<div class="qr-label board-label').slice(1);
  }

  it('une étiquette par tableau en deux exemplaires : pictogramme, nom, alimentation, Icc, schéma de mise à la terre', () => {
    const p = project();
    const [main] = enclosures(p.roots);
    main.board.props.icc = 6;
    const c = cards(p);
    expect(c).toHaveLength(4);
    // Tableau principal en grand, sous-tableau en petit
    expect(c.filter((h) => h.startsWith('"'))).toHaveLength(2);
    expect(c.filter((h) => h.startsWith(' sub"'))).toHaveLength(2);
    for (const h of c) {
      expect(h).toContain('class="hazard-sign"');
      expect(h).toContain('Alimentation : 3N x 400V ~ 50Hz');
      expect(h).toContain('Schéma de mise à la terre : TT');
    }
    expect(c[0]).toContain('Icc : 6 kA');
    expect(c[2]).toContain('Tableau : Garage');
    // Icc du sous-tableau non saisi : borné par le pouvoir de coupure de son disjoncteur d'arrivée (3 kA par défaut)
    expect(c[2]).toContain('Icc : ≤ 3 kA <span class="qr-label-note">(pouvoir de coupure du disjoncteur amont)</span>');
  });

  it('alimentation du sous-tableau selon les pôles de sa protection ; Icc de 0 kA imprimé tel quel', () => {
    const p = project();
    const feeder = enclosures(p.roots)[0].board.children.at(-1)!;
    feeder.props.poles = '2P';
    enclosures(p.roots)[1].board.props.icc = 0;
    let c = cards(p);
    expect(c[0]).toContain('Alimentation : 3N x 400V ~ 50Hz');
    expect(c[2]).toContain('Alimentation : mono 230 V');
    expect(c[2]).toContain('Icc : 0 kA');
    // Pôles inconnus : à compléter à la main
    delete feeder.props.poles;
    c = cards(p);
    expect(c[2]).toContain('Alimentation : <span class="blank"></span>');
  });

  it('Icc d’un sous-tableau : saisi en priorité ; sans pouvoir de coupure en amont, à compléter à la main', () => {
    const p = project();
    const feeder = enclosures(p.roots)[0].board.children.at(-1)!;
    feeder.props.breakingCapacity = 6;
    let c = cards(p);
    expect(c[2]).toContain('Icc : ≤ 6 kA');
    enclosures(p.roots)[1].board.props.icc = 1.5;
    c = cards(p);
    expect(c[2]).toContain('Icc : 1,5 kA');
    delete enclosures(p.roots)[1].board.props.icc;
    // Pouvoir de coupure inconnu partout en amont : jamais supposé
    for (const { node } of walk(p.roots)) delete node.props.breakingCapacity;
    c = cards(p);
    expect(c[2]).toContain('Icc : <span class="blank short"></span> kA');
    // Tableau principal : jamais déduit (Icc du réseau, donné par le gestionnaire)
    expect(c[0]).toContain('Icc : <span class="blank short"></span> kA');
  });

  it('schéma de mise à la terre inconnu : cases à cocher', () => {
    const p = project();
    delete p.meta.earthing;
    const c = cards(p);
    expect(c[0]).toContain('Schéma de mise à la terre : <span class="opt">☐ TT</span><span class="opt">☐ TN</span><span class="opt">☐ IT</span>');
  });
});
