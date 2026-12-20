/**
 * Interface et dossier imprimé (ADR-0010, étape 6) : une valeur non confirmée porte la marque « ? », expliquée en
 * légende ; la synthèse imprimée ne présente jamais l'absence de constat comme une conformité.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { unconfirmedMarks } from '../src/assist/marks';
import { confirmHistoric } from '../src/assist/apply';
import { proposeCorrection } from '../src/assist/corrections';
import { emptyEvidence, markProjectFields } from '../src/assist/evidence';
import { cableLabel, makeLabelFn, protectionLines } from '../src/ui/labels';
import { circuitRows } from '../src/print/circuitList';
import { layoutUnifilar } from '../src/unifilar/layout';
import { buildPages, type PrintSections } from '../src/print/PrintDocument';
import { checkProject } from '../src/rules';
import { fixesFor } from '../src/rules/fixes';
import { computeNumbering, createNode, emptyProject, isCircuit, isRcd, walk } from '../src/model/tree';
import { parseProjectText } from '../src/model/migrate';
import { translate } from '../src/i18n';
import type { ElNode, Project } from '../src/model/types';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);

/** Circuit de prises (une prise sans terre) sous le 30 mA du modèle ; ancien fichier ou fichier récent. */
function project(opts: { kind: 'existing' | 'new'; old: boolean }): { p: Project; prot: ElNode; cable: ElNode; socket: ElNode } {
  const p = emptyProject();
  if (opts.old) delete p.meta.provenanceSince;
  p.meta.installationKind = opts.kind;
  if (opts.kind === 'existing') p.meta.installationDate = '1998-01-01';
  const socket = createNode('socket', { earth: false, childSafety: true });
  const cable = { ...createNode('cable', { cableType: 'VOB', section: 2.5, conductors: 3 }), children: [socket] };
  const prot = { ...createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'Prises' }), children: [cable] };
  p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0].children.push(prot);
  const q = opts.old ? parseProjectText(JSON.stringify(p)).project : p;
  return { p: q, prot, cable, socket };
}

const SECTIONS: PrintSections = { unifilar: true, plan: false, board: false, circuits: true, legend: false, labels: false, checks: true, measures: false, bom: false };
function printed(p: Project): { kind: string; html: string }[] {
  const numbering = computeNumbering(p.roots);
  const labelFn = makeLabelFn(p, numbering, 'fr', t);
  const ctx = { project: p, t, labelFn, numbering, findings: checkProject(p), draft: 'none' as const, lang: 'fr' as const };
  return buildPages(ctx, 'A4', SECTIONS).map((pg) => ({ kind: pg.kind, html: renderToStaticMarkup(<>{pg.body}</>) }));
}

describe('Marque « ? » des valeurs non confirmées', () => {
  it('ancien relevé : valeurs historiques marquées ; confirmées sur place : plus marquées', () => {
    const { p, prot, socket } = project({ kind: 'existing', old: true });
    const marks = unconfirmedMarks(p);
    expect([...(marks.get(prot.id) ?? [])]).toEqual(expect.arrayContaining(['ratedCurrent', 'curve', 'poles']));
    expect(marks.get(socket.id)?.has('earth')).toBe(true);
    const q = confirmHistoric(p, prot.id);
    expect(unconfirmedMarks(q).has(prot.id)).toBe(false);
    expect(unconfirmedMarks(q).has(socket.id)).toBe(true);
  });

  it('valeur de l’assistant non confirmée marquée ; conception sans provenance : rien', () => {
    const { p, prot } = project({ kind: 'new', old: false });
    expect(unconfirmedMarks(p).size).toBe(0);
    p.evidence = { ...emptyEvidence(), provenance: [{ nodeId: prot.id, prop: 'ratedCurrent', basis: 'aiInferred', observations: [], confidence: 0.7, at: 'x' }, { nodeId: prot.id, prop: '@node', basis: 'aiInferred', observations: [], confidence: 0.7, at: 'x' }] };
    expect([...unconfirmedMarks(p).get(prot.id)!]).toEqual(['ratedCurrent']);
  });

  it('ancien fichier en conception : pas de marque (comme R-HISTORIC)', () => {
    const { p } = project({ kind: 'new', old: true });
    expect(p.evidence?.historic ?? []).toEqual([]);
    expect(unconfirmedMarks(p).size).toBe(0);
  });

  it('libellés : chaque valeur non confirmée est marquée, les autres non', () => {
    const { prot, cable } = project({ kind: 'new', old: false });
    expect(protectionLines(prot, 'A', 'fr', t, new Set(['ratedCurrent', 'breakingCapacity']))).toEqual(['A · Prises', 'C20 A ? · 1P+N', '3000 A ?']);
    expect(protectionLines(prot, 'A', 'fr', t)).toEqual(['A · Prises', 'C20 A · 1P+N', '3000 A']);
    expect(cableLabel(cable, 'fr', new Set(['section']))).toBe('VOB 3G2,5 ?');
    expect(cableLabel(cable, 'fr', new Set(['cableType']))).toBe('VOB ? 3G2,5');
  });

  it('unifilaire et liste des circuits : marque et repère de la prise, différentiel', () => {
    const { p, socket } = project({ kind: 'existing', old: true });
    const numbering = computeNumbering(p.roots);
    const labelFn = makeLabelFn(p, numbering, 'fr', t);
    expect(labelFn.marked).toBe(true);
    const texts = layoutUnifilar(p.roots, labelFn).prims.flatMap((x) => (x.t === 'text' ? [x.text] : []));
    expect(texts).toContain(numbering.get(socket.id) + ' ?');
    expect(texts.some((s) => s.includes('C20 A ?'))).toBe(true);
    const row = circuitRows(p, numbering, labelFn).find((r) => r.name === 'Prises')!;
    expect(row.protection).toContain('C20 A ?');
    expect(row.cable).toContain('?');
    expect(row.rcd).toMatch(/30 mA.* \?$/);
  });
});

describe('Dossier imprimé : légende et synthèse', () => {
  it('ancien relevé : légende sur la liste des circuits et la synthèse', () => {
    const { p } = project({ kind: 'existing', old: true });
    const pages = printed(p);
    const legend = t('marks.legend');
    expect(pages.find((x) => x.kind === t('print.circuits'))!.html).toContain(legend.slice(0, 20));
    expect(pages.find((x) => x.kind === t('print.summary'))!.html).toContain(legend.slice(0, 20));
  });

  it('aucun constat : la synthèse est imprimée et dit que ce n’est pas une attestation de conformité', () => {
    const { p } = project({ kind: 'new', old: false });
    const html = renderToStaticMarkup(<>{buildPages({ project: p, t, labelFn: makeLabelFn(p, computeNumbering(p.roots), 'fr', t), numbering: computeNumbering(p.roots), findings: [], draft: 'none', lang: 'fr' }, 'A4', SECTIONS).find((x) => x.kind === t('print.summary'))!.body}</>);
    expect(html).toContain('pas une attestation de conformité');
    expect(html).not.toContain(t('marks.legend').slice(0, 20));
  });

  it('corrections proposées listées dans la synthèse (exécution non confirmée)', () => {
    const { p, socket } = project({ kind: 'existing', old: false });
    const f = checkProject(p).find((x) => x.ruleId === 'R-SOCKET-EARTH' && x.nodeId === socket.id)!;
    const q = proposeCorrection(p, f, fixesFor(f, p)[0], '2026-11-28T10:00:00.000Z');
    const html = printed(q).find((x) => x.kind === t('print.summary'))!.html;
    expect(html).toContain(t('print.corrections', { n: 1 }));
    expect(html).toContain('Prise avec terre');
    expect(html).toContain('2026-11-28');
  });
});

/** Point 10 de la revue du 29/11/2026 : la liste des travaux du dossier imprimé se coupe sur plusieurs pages. */
describe('dossier imprimé : travaux sur plusieurs pages', () => {
  it('30 corrections proposées : toutes imprimées, sans page surchargée, suite sur des pages « Synthèse »', () => {
    let { p } = project({ kind: 'existing', old: false });
    const group = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
    for (let i = 0; i < 29; i++) {
      const socket = createNode('socket', { earth: false, childSafety: true });
      group.children.push({ ...createNode('protection', { device: 'mcb', ratedCurrent: 20, curve: 'C', poles: '1P+N', circuitName: 'P' + i }), children: [{ ...createNode('cable', { cableType: 'VOB', section: 2.5, conductors: 3 }), children: [socket] }] });
    }
    for (const f of checkProject(p).filter((x) => x.ruleId === 'R-SOCKET-EARTH')) p = proposeCorrection(p, f, fixesFor(f, p)[0], '2026-11-29T10:00:00.000Z');
    const pages = printed(p).filter((x) => x.kind === t('print.summary'));
    const per = pages.map((x) => (x.html.match(/class="print-correction"/g) ?? []).length);
    expect(per.reduce((a, b) => a + b, 0)).toBe(30);
    expect(pages.length).toBeGreaterThan(1);
    expect(Math.max(...per)).toBeLessThanOrEqual(22);
  });
});


describe('Mesures non confirmées dans le dossier imprimé (essai dans l’application, 02/12/2026)', () => {
  const measures = (p: Project) => {
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: checkProject(p), draft: 'none' as const, lang: 'fr' as const };
    const page = buildPages(ctx, 'A4', { ...SECTIONS, unifilar: false, circuits: false, checks: false, measures: true }).find((pg) => pg.kind === t('print.measures'))!;
    return renderToStaticMarkup(<>{page.body}</>);
  };
  it('valeur importée d’un PDF : « À confirmer », jamais « Conforme » ; saisie par l’utilisateur : « Conforme »', () => {
    const { p } = project({ kind: 'new', old: false });
    p.measurements = { earthResistanceOhm: 20, insulationMOhm: 10 };
    expect(measures(p).match(/Conforme/g)).toHaveLength(2);
    markProjectFields(p, ['measurements.earthResistanceOhm'], 'pdf');
    const html = measures(p);
    expect(html).toContain('À confirmer (valeur reprise d');
    expect(html.match(/>Conforme</g)).toHaveLength(1);
  });
});

describe('Page « Mesures » du dossier', () => {
  const measures = (docKind: 'reception' | 'working', set?: (p: Project) => void) => {
    const { p } = project({ kind: 'new', old: false });
    p.measurements = {};
    set?.(p);
    const numbering = computeNumbering(p.roots);
    const ctx = { project: p, t, labelFn: makeLabelFn(p, numbering, 'fr', t), numbering, findings: checkProject(p), draft: 'none' as const, lang: 'fr' as const, docKind };
    const pages = buildPages(ctx, 'A4', { ...SECTIONS, unifilar: false, circuits: false, checks: false, measures: true });
    return renderToStaticMarkup(<>{pages.map((pg) => pg.body)}</>);
  };
  const LEFT = 'À mesurer lors du contrôle';

  it('mesures non notées : « à mesurer lors du contrôle » sur le dossier de réception seulement', () => {
    expect(measures('reception')).toContain(LEFT);
    expect(measures('working')).not.toContain(LEFT);
  });

  it('isolement noté pour chaque circuit, terre non notée : seule la terre reste à mesurer', () => {
    const row = (html: string, label: string) => html.split('<tr>').find((r) => r.includes(label))!;
    const all = (p: Project) => { p.measurements = { insulationByCircuit: Object.fromEntries([...walk(p.roots)].filter(({ node }) => isCircuit(node)).map(({ node }) => [node.id, 100])) }; };
    const html = measures('reception', all);
    expect(row(html, 'isolement (MΩ)')).not.toContain(LEFT);
    expect(row(html, t('project.earthResistance'))).toContain(LEFT);
    expect(row(measures('reception'), 'isolement (MΩ)')).toContain(LEFT);
  });

  it('différentiel sans sensibilité notée : son essai est aussi à mesurer', () => {
    const rcds = (p: Project) => [...walk(p.roots)].map((w) => w.node).filter(isRcd);
    let count = 0;
    const html = measures('reception', (p) => { count = rcds(p).length; for (const r of rcds(p)) if (r.props.device === 'rcd') delete r.props.residualCurrent; });
    const rows = html.split('<tr>').filter((r) => r.includes(t('meas.rcd')));
    expect(count).toBeGreaterThan(0);
    expect(rows).toHaveLength(count);
    expect(rows.some((r) => r.includes('? mA'))).toBe(true);
    for (const r of rows) expect(r).toContain(LEFT);
    expect(html).not.toContain('undefined');
  });

  it('mesure notée non conforme : affichée telle quelle', () => {
    const html = measures('reception', (p) => { p.measurements = { bondingOk: false, earthResistanceOhm: 500 }; });
    expect(html.match(/Non conforme/g)?.length).toBe(2);
  });
});
