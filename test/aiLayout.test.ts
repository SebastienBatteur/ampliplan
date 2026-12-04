import { describe, expect, it } from 'vitest';
import { circuitRefs, closeKind, fieldsFromReading, layoutFromReading, protectionFromReading, type PhotoDeviceT, type PhotoReadingT } from '../src/ai/boardPhoto';
import { createNode } from '../src/model/tree';
import { boardCandidates, enclosures, moduleWidth } from '../src/board/model';

const dev = (props: Record<string, string | number>) => createNode('protection', props);
const seen = (startModule: number, widthModules: number, kind: PhotoDeviceT['kind'], more: Partial<PhotoDeviceT> = {}): PhotoDeviceT => ({
  startModule,
  widthModules,
  kind,
  poles: null,
  ratedCurrentA: null,
  curve: null,
  residualCurrentmA: null,
  rcdType: null,
  label: null,
  confidence: 'high',
  ...more,
});

describe("disposition d'après la lecture de l'IA", () => {
  const rcd = dev({ device: 'rcd', poles: '2P', residualCurrent: 30, ratedCurrent: 40 });
  const a = dev({ device: 'mcb', poles: '1P+N', modules: 1, ratedCurrent: 16, curve: 'B' });
  const b = dev({ device: 'mcb', poles: '1P+N', modules: 1, ratedCurrent: 20, curve: 'B' });
  const c = dev({ device: 'mcb', poles: '1P+N', modules: 1, ratedCurrent: 10, curve: 'B' });
  const labels = new Map([
    [a.id, 'A Prises cuisine'],
    [b.id, 'B Four'],
    [c.id, 'C Éclairage'],
  ]);

  it('place chaque appareil, y compris ceux de la réserve, selon calibre et étiquette', () => {
    // Photo : disjoncteurs dans l'ordre C, A, B après le différentiel ; une rangée plus bas, un cache
    const reading: PhotoReadingT = {
      rows: [
        {
          row: 0,
          devices: [
            seen(0, 2, 'rcd', { residualCurrentmA: 30 }),
            seen(2, 1, 'mcb', { ratedCurrentA: 10, label: 'Eclairage' }),
            seen(3, 1, 'mcb', { ratedCurrentA: 16 }),
            seen(4, 1, 'mcb', { label: 'B' }),
            seen(5, 3, 'blank'),
          ],
        },
      ],
      notes: null,
    };
    const r = layoutFromReading([rcd, a, b, c], reading, 13, (n) => labels.get(n.id) ?? '');
    expect(r.slots).toEqual({ [rcd.id]: { row: 0, col: 0 }, [c.id]: { row: 0, col: 2 }, [a.id]: { row: 0, col: 3 }, [b.id]: { row: 0, col: 4 } });
    expect(r.unplaced).toEqual([]);
  });

  it("sans indice, suit l'ordre de l'arbre ; la largeur lue sur la photo remplace celle du projet", () => {
    const wide = dev({ device: 'mcb', poles: '2P', ratedCurrent: 20 }); // 2 modules dans le projet, 1 sur la photo
    const reading: PhotoReadingT = {
      rows: [{ row: 1, devices: [seen(0, 1, 'mcb'), seen(1, 1, 'mcb'), seen(2, 1, 'mcb')] }],
      notes: null,
    };
    const r = layoutFromReading([wide, a, b], reading, 3);
    expect(r.slots).toEqual({ [wide.id]: { row: 1, col: 0 }, [a.id]: { row: 1, col: 1 }, [b.id]: { row: 1, col: 2 } });
    expect(r.props).toEqual({ [wide.id]: { modules: 1 } });
    expect(r.unplaced).toEqual([]);
  });

  it('les appareils en trop dans le projet restent en réserve', () => {
    const reading: PhotoReadingT = { rows: [{ row: 0, devices: [seen(0, 1, 'mcb', { ratedCurrentA: 20 })] }], notes: null };
    const r = layoutFromReading([a, b, c], reading, 13);
    expect(Object.keys(r.slots)).toEqual([b.id]);
    expect(r.unplaced).toEqual([a, c]);
  });

  it('tableau réel : tétrapolaires de 2 modules, différentiel 300 mA, compteur connecté ; marque et modèle repris', () => {
    // Projet : U (C32, 4P → 4 modules par défaut), V (C20 4P), W (C32 4P), différentiel 300 mA 4P, compteur divisionnaire
    const U = dev({ device: 'mcb', poles: '4P', ratedCurrent: 32, curve: 'C' });
    const V = dev({ device: 'mcb', poles: '4P', ratedCurrent: 20, curve: 'C' });
    const W = dev({ device: 'mcb', poles: '4P', ratedCurrent: 32, curve: 'C' });
    const rcd300 = dev({ device: 'rcd', poles: '4P', ratedCurrent: 40, residualCurrent: 300 });
    const meter = createNode('meter', { name: 'Compteur connecté' });
    expect(moduleWidth(U)).toBe(4);
    // Photo, rangée 3 : cache de 5 modules, U et V en 2 modules, différentiel 4 modules, compteur 4 modules
    const reading: PhotoReadingT = {
      rows: [
        {
          row: 2,
          devices: [
            seen(0, 5, 'blank'),
            seen(5, 2, 'mcb', { ratedCurrentA: 32, curve: 'C', brand: 'Hager', model: 'MBN432' }),
            seen(7, 2, 'mcb', { ratedCurrentA: 20, curve: 'C', brand: 'Hager', model: 'MBN420' }),
            seen(9, 4, 'rcd', { residualCurrentmA: 300 }),
            seen(13, 4, 'domotic', { brand: 'EARU', model: 'EAKCB-Z-M' }),
          ],
        },
      ],
      notes: null,
    };
    const r = layoutFromReading([U, V, W, rcd300, meter], reading, 18);
    expect(r.slots[U.id]).toEqual({ row: 2, col: 5 });
    expect(r.slots[V.id]).toEqual({ row: 2, col: 7 });
    expect(r.slots[rcd300.id]).toEqual({ row: 2, col: 9 });
    // Compteur du projet et module connecté de la photo : compatibles
    expect(r.slots[meter.id]).toEqual({ row: 2, col: 13 });
    expect(r.props[U.id]).toEqual({ modules: 2, reference: 'Hager MBN432' });
    expect(r.props[V.id]).toEqual({ modules: 2, reference: 'Hager MBN420' });
    expect(r.props[meter.id]).toEqual({ modules: 4, reference: 'EARU EAKCB-Z-M' });
    // W n'est pas sur la photo : réserve, jamais à la place du compteur
    expect(r.unplaced).toEqual([W]);
  });

  it('relais et compteur après le tableau comptent comme appareils du tableau ; un transformateur seulement si coché', () => {
    const board = createNode('board');
    const mcb = dev({ device: 'mcb' });
    const cable = createNode('cable');
    const relay = createNode('relay', { relayType: 'teleswitch' });
    const trafo = createNode('transformer', { inBoard: false });
    const trafo2 = createNode('transformer', { inBoard: true });
    relay.children = [trafo, trafo2];
    cable.children = [relay];
    mcb.children = [cable];
    board.children = [mcb];
    const e = enclosures([board])[0];
    expect(e.devices.map((n) => n.id)).toEqual([mcb.id, relay.id, trafo2.id]);
  });

  it("candidats pour un appareil en trop : éléments de l'unifilaire hors rail, sans les tableaux divisionnaires", () => {
    const board = createNode('board');
    const mcb = dev({ device: 'mcb' });
    const cable = createNode('cable');
    const bell = createNode('transformer', { inBoard: false });
    const sub = createNode('board');
    const subMcb = dev({ device: 'mcb' });
    const subTrafo = createNode('transformer', { inBoard: false });
    subMcb.children = [subTrafo];
    sub.children = [subMcb];
    const cable2 = createNode('cable');
    cable2.children = [sub];
    cable.children = [bell, cable2];
    mcb.children = [cable];
    board.children = [mcb];
    const all = enclosures([board]);
    expect(all.length).toBe(2);
    expect(boardCandidates(all[0], all).map((n) => n.id)).toEqual([bell.id]);
  });

  it('disjoncteurs connectés (EARU) lus comme modules domotiques : les disjoncteurs du projet y vont faute de mieux', () => {
    const T = dev({ device: 'mcb', ratedCurrent: 20 });
    const S = dev({ device: 'mcb', ratedCurrent: 20 });
    const reading: PhotoReadingT = {
      rows: [{ row: 1, devices: [seen(12, 1, 'domotic', { brand: 'EARU', model: 'EAKCB-Z-M' }), seen(13, 1, 'domotic', { brand: 'EARU', model: 'EAKCB-Z-M' })] }],
      notes: null,
    };
    const r = layoutFromReading([T, S], reading, 18);
    expect(r.slots).toEqual({ [T.id]: { row: 1, col: 12 }, [S.id]: { row: 1, col: 13 } });
  });

  it("menu « Associer à… » : types proches seulement ; nouvelle protection d'après la lecture", () => {
    const rgb = createNode('domotic', { name: 'Controleur RGBCW' });
    const bell = createNode('transformer');
    const earu = seen(12, 1, 'mcb', { brand: 'EARU', model: 'EAKCB-Z-M', ratedCurrentA: 16, curve: 'c', poles: '1P + N', label: 'PAC' });
    expect(closeKind('mcb', rgb)).toBe(false);
    expect(closeKind('mcb', a)).toBe(true);
    expect(closeKind('transformer', bell)).toBe(true);
    expect(closeKind('transformer', rgb)).toBe(false);
    expect(protectionFromReading(earu)).toEqual({
      device: 'mcb',
      modules: 1,
      ratedCurrent: 16,
      curve: 'C',
      poles: '1P+N',
      reference: 'EARU EAKCB-Z-M',
      circuitName: 'PAC',
    });
  });

  it("différentiels identiques : dans l'ordre de l'unifilaire, jamais croisés", () => {
    // Arbre : D1 (6 disjoncteurs), D2 (5), D3 (2) ; photo : 13 disjoncteurs en rangée 1, les 3 différentiels en rangée 2
    const mk = () => dev({ device: 'rcd', poles: '2P', ratedCurrent: 40, residualCurrent: 30 });
    const D1 = mk();
    const D2 = mk();
    const D3 = mk();
    const brk = (n: number) => Array.from({ length: n }, () => dev({ device: 'mcb', ratedCurrent: 20 }));
    const devices = [D1, ...brk(6), D2, ...brk(5), D3, ...brk(2)];
    const reading: PhotoReadingT = {
      rows: [
        { row: 0, devices: Array.from({ length: 13 }, (_, i) => seen(i, 1, 'mcb', { ratedCurrentA: 20 })) },
        { row: 1, devices: [seen(0, 2, 'rcd', { residualCurrentmA: 30 }), seen(2, 2, 'rcd', { residualCurrentmA: 30 }), seen(4, 2, 'rcd', { residualCurrentmA: 30 })] },
      ],
      notes: null,
    };
    const r = layoutFromReading(devices, reading, 18);
    expect([D1, D2, D3].map((d) => r.slots[d.id])).toEqual([
      { row: 1, col: 0 },
      { row: 1, col: 2 },
      { row: 1, col: 4 },
    ]);
  });

  it("étiquette d'un différentiel : plage de circuits lue sur la photo", () => {
    expect([...circuitRefs('A-F')].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(circuitRefs('K à M').has('L')).toBe(true);
    expect([...circuitRefs('G H I J')].sort()).toEqual(['G', 'H', 'I', 'J']);
    expect(circuitRefs('Diff 30 mA').size).toBe(0);
    // Arbre : D1 → A, B ; D2 → C, D ; sur la photo, l'étiquette « C-D » est sur le premier différentiel
    const mk = () => dev({ device: 'rcd', poles: '2P', ratedCurrent: 40, residualCurrent: 30 });
    const D1 = mk();
    const D2 = mk();
    const circuits = new Map([
      [D1.id, ['A', 'B']],
      [D2.id, ['C', 'D']],
    ]);
    const reading: PhotoReadingT = {
      rows: [{ row: 0, devices: [seen(0, 2, 'rcd', { residualCurrentmA: 30, label: 'C-D' }), seen(2, 2, 'rcd', { residualCurrentmA: 30, label: 'A à B' })] }],
      notes: null,
    };
    const r = layoutFromReading([D1, D2], reading, 13, () => '', (n) => circuits.get(n.id) ?? []);
    expect(r.slots[D2.id]).toEqual({ row: 0, col: 0 });
    expect(r.slots[D1.id]).toEqual({ row: 0, col: 2 });
  });

  it('caractéristiques lues : complétées si sûres, proposées sinon, jamais écrasées', () => {
    // Courbe et pôles vides dans le projet (les valeurs par défaut de createNode sont effacées)
    const n = dev({ device: 'mcb', ratedCurrent: 16, curve: '', poles: '' });
    const sure = fieldsFromReading(seen(0, 1, 'mcb', { ratedCurrentA: 20, curve: 'c', poles: '1P+N' }), n);
    expect(sure.sure).toEqual({ curve: 'C', poles: '1P+N' });
    expect(sure.proposals).toEqual([{ nodeId: n.id, prop: 'ratedCurrent', from: 16, to: 20 }]);
    const unsure = fieldsFromReading(seen(0, 1, 'mcb', { curve: 'B', confidence: 'low' }), n);
    expect(unsure.sure).toEqual({});
    expect(unsure.proposals).toEqual([{ nodeId: n.id, prop: 'curve', from: null, to: 'B' }]);
    const r = dev({ device: 'rcd', residualCurrent: 30, poles: '2P', rcdType: '' });
    expect(fieldsFromReading(seen(0, 2, 'rcd', { residualCurrentmA: 30, rcdType: 'A', curve: 'C' }), r).sure).toEqual({ rcdType: 'A' });
  });

  it('étiquettes « PRISES I », « PRISES II »… : chaque circuit à sa place, pas seulement « prises »', () => {
    const names: [string, number][] = [
      ['G Eclairage I (Halls, Living)', 16],
      ['H Prises I (Chambre 1, Living)', 20],
      ['I Prises II (Garage, Chambre)', 20],
      ['J Prises III (micro-onde)', 20],
      ['K Eclairage II (Grenier)', 16],
      ['L Prises IV (Hall, Living)', 20],
      ['M Prises V (toutes les pièces)', 20],
    ];
    const nodes = names.map(([, r]) => dev({ device: 'mcb', ratedCurrent: r, curve: 'C' }));
    const label = new Map(nodes.map((n, i) => [n.id, names[i][0]]));
    const photo = ['ECLAIRAGE I CONTROLEUR LED', 'PRISES I', 'PRISES II', 'PRISES III', 'ECLAIRAGE II', 'PRISES IV', 'PRISES V'];
    const reading: PhotoReadingT = {
      rows: [{ row: 0, devices: photo.map((l, i) => seen(i, 1, 'mcb', { ratedCurrentA: names[i][1], curve: 'C', label: l })) }],
      notes: null,
    };
    // Projet dans un ordre mélangé : la place vient des étiquettes, pas de l'ordre de l'arbre
    const shuffled = [nodes[6], nodes[5], nodes[3], nodes[0], nodes[4], nodes[1], nodes[2]];
    const r = layoutFromReading(shuffled, reading, 18, (n) => label.get(n.id) ?? '');
    expect(nodes.map((n) => r.slots[n.id]?.col)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // Repère lu sous l'appareil : prioritaire sur l'étiquette
    const withRef: PhotoReadingT = {
      rows: [{ row: 0, devices: [seen(0, 1, 'mcb', { ratedCurrentA: 20, label: 'PRISES', circuitRef: 'L' }), seen(1, 1, 'mcb', { ratedCurrentA: 20, label: 'PRISES', circuitRef: 'H' })] }],
      notes: null,
    };
    const r2 = layoutFromReading([nodes[1], nodes[5]], withRef, 18, (n) => label.get(n.id) ?? '');
    expect(r2.slots[nodes[5].id]).toEqual({ row: 0, col: 0 });
    expect(r2.slots[nodes[1].id]).toEqual({ row: 0, col: 1 });
  });
});
