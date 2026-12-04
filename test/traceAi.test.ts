/**
 * Tracé des murs : cloisons en double trait, traits seuls écartés, murs et portes lus par l'IA, ouvertures des façades
 * (montants, portes, porte de garage).
 */
import { describe, expect, it } from 'vitest';
import { bandGaps, linePairs, thinLines, wallLikeShare } from '../src/plan/trace';
import { aiDoors, doorSide, facadeOpenings, matchAiWalls, openingsOnSide, trimOvershoots, wallsForDoors } from '../src/plan/cotes';
import { outlineEdges } from '../src/plan/trace';
import { traceWalls } from '../src/plan/traceImage';
import type { PlanPage } from '../src/model/types';

type Wall = PlanPage['walls'][number];

/** Masque w × h avec des rectangles foncés [x0, y0, x1, y1] (inclus). */
function mask(w: number, h: number, rects: [number, number, number, number][]) {
  const m = new Uint8Array(w * h);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * w + x] = 1;
  return m;
}

describe('traits du plan', () => {
  it('deux traits fins parallèles : une cloison d’axe médian ; un trait seul : rien', () => {
    const m = mask(200, 100, [
      [10, 20, 180, 21], // trait haut
      [10, 32, 180, 33], // trait bas, 12 px plus loin
      [10, 70, 180, 71], // trait seul
    ]);
    const lines = thinLines(m, 200, 100, 100, 2, 4);
    expect(lines.filter((l) => l.horiz)).toHaveLength(3);
    const pairs = linePairs(lines, 8, 20, 100);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].a.y).toBeCloseTo(26.5);
    expect(pairs[0].b.x - pairs[0].a.x).toBe(170);
  });

  it('aplat ou hachures trop épais : pas un trait fin', () => {
    expect(thinLines(mask(200, 60, [[10, 10, 180, 30]]), 200, 60, 100, 2, 4)).toHaveLength(0);
  });

  it('trait seul épais (lit, placard) : pas un mur ; double trait ou aplat : un mur', () => {
    const W = 200;
    const H = 80;
    const wall = { a: { x: 20, y: 40 }, b: { x: 180, y: 40 }, thickness: 12 };
    const single = mask(W, H, [[20, 38, 180, 42]]);
    const double = mask(W, H, [[20, 34, 180, 35], [20, 45, 180, 46]]);
    const solid = mask(W, H, [[20, 34, 180, 46]]);
    expect(wallLikeShare(single, W, H, wall, 9, 10)).toBe(0);
    expect(wallLikeShare(double, W, H, wall, 9, 10)).toBe(1);
    expect(wallLikeShare(solid, W, H, wall, 9, 10, true)).toBe(1);
    expect(wallLikeShare(single, W, H, wall, 9, 10, true)).toBe(0);
  });
});

describe('murs et portes lus par l’IA', () => {
  const v = (x: number, y0: number, y1: number, thickness = 100): Wall => ({ a: { x, y: y0 }, b: { x, y: y1 }, thickness });

  it('traits confirmés réunis en un mur à la position vue ; meubles écartés ; mur manquant ajouté', () => {
    const cands = [
      v(4350, 300, 2000), // cloison, en deux morceaux (une porte entre)
      v(4350, 2900, 7700),
      v(2000, 2500, 4000, 150), // rangée de chaises
      { a: { x: 6000, y: 3000 }, b: { x: 9000, y: 3000 }, thickness: 60 }, // lit
    ];
    const walls = matchAiWalls(cands, [
      { a: { x: 4500, y: 400 }, b: { x: 4450, y: 7600 } }, // lue 15 cm à côté
      { a: { x: 6000, y: 5000 }, b: { x: 9700, y: 5020 } }, // pas de trait sur l'image
    ]);
    expect(walls).toEqual([
      { a: { x: 4350, y: 300 }, b: { x: 4350, y: 7700 }, thickness: 100 },
      { a: { x: 6000, y: 5010 }, b: { x: 9700, y: 5010 }, thickness: 100 },
    ]);
  });

  it('porte intérieure posée sur le mur le plus proche', () => {
    const walls = [v(4350, 300, 7700)];
    expect(aiDoors(walls, [{ a: { x: 4420, y: 2050 }, b: { x: 4400, y: 2880 } }])).toEqual([{ a: { x: 4350, y: 2050 }, b: { x: 4350, y: 2880 }, width: 100 }]);
    // Trop loin d'un mur, ou trop large pour une porte : ignorée
    expect(aiDoors(walls, [{ a: { x: 5200, y: 2000 }, b: { x: 5200, y: 2800 } }])).toEqual([]);
    expect(aiDoors(walls, [{ a: { x: 4350, y: 1000 }, b: { x: 4350, y: 4000 } }])).toEqual([]);
  });
});

describe('ouvertures des façades', () => {
  it('fenêtre coupée par un montant : une seule ; sans IA, des fenêtres', () => {
    expect(facadeOpenings([[800, 1300], [1380, 3200], [5000, 5600]], [])).toEqual([
      { kind: 'window', lo: 800, hi: 3200 },
      { kind: 'window', lo: 5000, hi: 5600 },
    ]);
  });

  it('type lu par l’IA : porte de garage sur deux parties vues, porte d’entrée ajoutée à sa place', () => {
    expect(
      facadeOpenings(
        [[700, 1900], [2200, 3000]],
        [
          { kind: 'garageDoor', lo: 650, hi: 3100 },
          { kind: 'door', lo: 4800, hi: 5900 },
        ],
      ),
    ).toEqual([
      { kind: 'garageDoor', lo: 700, hi: 3000 },
      { kind: 'door', lo: 4800, hi: 5900 },
    ]);
  });

  it('ouvertures de l’IA rattachées à leur façade', () => {
    const R = [
      { x: 0, y: 0 },
      { x: 10000, y: 0 },
      { x: 10000, y: 8000 },
      { x: 0, y: 8000 },
    ];
    const bottom = outlineEdges(R).find((e) => e.horiz && e.c === 8000)!;
    expect(
      openingsOnSide(
        [
          { kind: 'door', a: { x: 4800, y: 7850 }, b: { x: 5900, y: 7870 } },
          { kind: 'window', a: { x: 800, y: 150 }, b: { x: 3000, y: 150 } },
        ],
        bottom,
      ),
    ).toEqual([{ kind: 'door', lo: 4800, hi: 5900 }]);
  });
});

describe('tracé avec murs lus par l’IA', () => {
  // Maison 10 x 8 m hachurée, cloison en double trait fin en x = 4350 (de 2 m à 8 m), « lit » en trait seul épais
  function plan() {
    const k = 1 / 20;
    const off = 1000;
    const W = Math.round(12000 * k);
    const H = Math.round(10000 * k);
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        const x = px / k - off;
        const y = py / k - off;
        const inBox = x >= 0 && x <= 10000 && y >= 0 && y <= 8000;
        const shell = inBox && (x < 300 || x > 9700 || y < 300 || y > 7700);
        const partition = y >= 300 && y <= 7700 && ((x >= 4280 && x < 4320) || (x >= 4380 && x < 4420));
        const bed = y >= 3000 && y < 3080 && x >= 6000 && x <= 9000;
        if ((shell && (px + py) % 2 === 0) || partition || bed) data.set([0, 0, 0], (py * W + px) * 4);
      }
    return { w: W, h: H, data };
  }
  const R = [
    { x: 0, y: 0 },
    { x: 10000, y: 0 },
    { x: 10000, y: 8000 },
    { x: 0, y: 8000 },
  ];
  const bg = { center: { x: 5000, y: 4000 }, w: 12000, h: 10000, angle: 0, href: '', background: true, outline: R };

  it('cloison fine gardée, lit écarté, porte de l’IA posée, porte d’entrée typée', () => {
    const r = traceWalls(plan(), bg, {
      walls: [
        { a: { x: 4300, y: 400 }, b: { x: 4300, y: 7600 } },
        { a: { x: 400, y: 5000 }, b: { x: 4300, y: 5000 } },
      ],
      doors: [{ a: { x: 4350, y: 2000 }, b: { x: 4350, y: 2850 }, swing: { hinge: { x: 4350, y: 2850 }, into: { x: 3000, y: 2400 } } }],
      openings: [{ kind: 'door', a: { x: 4800, y: 7850 }, b: { x: 5900, y: 7850 } }],
    });
    const innerWalls = r.walls.filter((w) => w.thickness < 250);
    expect(innerWalls.some((w) => w.a.x === w.b.x && Math.abs(w.a.x - 4350) <= 30)).toBe(true);
    expect(innerWalls.some((w) => w.a.y === w.b.y && Math.abs(w.a.y - 3040) < 200)).toBe(false);
    expect(r.aiWalls).toBe(2);
    expect(r.openings.filter((o) => o.kind === 'door' && o.a.x === o.b.x)).toHaveLength(1);
    expect(r.openings.find((o) => o.kind === 'door' && o.a.y === o.b.y)).toMatchObject({ a: { x: 4800 }, b: { x: 5900 } });
    // Porte intérieure : charnière en bas (b), battant vers la gauche (-x)
    const inner = r.openings.find((o) => o.kind === 'door' && o.a.x === o.b.x)!;
    const geo = doorSide(inner.a, inner.b, { hinge: { x: 4350, y: 2850 }, into: { x: 3000, y: 2400 } });
    expect(inner).toMatchObject({ hinge: geo.hinge, mirrored: true });
    // Porte d'entrée sans sens lu : s'ouvre vers l'intérieur (-y pour la façade du bas)
    const entry = r.openings.find((o) => o.kind === 'door' && o.a.y === o.b.y)!;
    expect(doorSide(entry.a, entry.b, { hinge: entry.a, into: { x: 5000, y: 6000 } }).hinge).toBe(entry.hinge);
  });
});

describe('façade sur une photo inégalement éclairée', () => {
  // Façade horizontale de 600 px : bande du mur en y 10..19, papier en y 30..39. L'éclairage baisse de gauche à droite
  // (papier 230 → 110). Mur hachuré : 55 % du papier ; fenêtre (traits fins) : 85 %, en x 400..479, coupée en x 430 par
  // un trait de coupe de 4 px.
  function photo() {
    const w = 600;
    const h = 50;
    const d = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) {
      const paper = 230 - (120 * x) / w;
      const win = x >= 400 && x < 480 && !(x >= 430 && x < 434);
      for (let y = 0; y < h; y++) d[y * w + x] = Math.round(y >= 10 && y < 20 ? paper * (win ? 0.85 : 0.55) : paper);
    }
    return { w, h, d };
  }
  const band = { x0: 0, y0: 10, x1: 599, y1: 19 };

  it('seuil commun : le mur bien éclairé passe pour une ouverture', () => {
    expect(bandGaps(photo(), band, true, 30, 500).some(([a]) => a < 300)).toBe(true);
  });

  it('comparé au papier voisin : seule la fenêtre, d’un seul tenant malgré le trait de coupe', () => {
    const gaps = bandGaps(photo(), band, true, 30, 500, { paper: { x0: 0, y0: 30, x1: 599, y1: 39 }, reach: 20, dip: 8 });
    expect(gaps).toHaveLength(1);
    expect(gaps[0][0]).toBeGreaterThanOrEqual(396);
    expect(gaps[0][1]).toBeLessThanOrEqual(484);
    expect(gaps[0][1] - gaps[0][0]).toBeGreaterThan(70);
  });
});

describe('bout de cloison qui dépasse', () => {
  const env: Wall[] = [
    { a: { x: 0, y: 0 }, b: { x: 10000, y: 0 }, thickness: 300 },
    { a: { x: 0, y: 0 }, b: { x: 0, y: 8000 }, thickness: 300 },
  ];
  it('coupé au mur traversé s’il ne touche rien ; gardé s’il touche un mur ou dépasse beaucoup', () => {
    const wc = { a: { x: 6380, y: 4000 }, b: { x: 6380, y: 6000 }, thickness: 100 };
    const stub = { a: { x: 5700, y: 4000 }, b: { x: 8400, y: 4000 }, thickness: 100 };
    const right = { a: { x: 8400, y: 0 }, b: { x: 8400, y: 6000 }, thickness: 100 };
    expect(trimOvershoots([wc, stub, right], env)[1]).toEqual({ a: { x: 6380, y: 4000 }, b: { x: 8400, y: 4000 }, thickness: 100 });
    // Bout libre à 1,5 m du mur traversé : un vrai mur, gardé
    const long = { ...stub, a: { x: 4880, y: 4000 } };
    expect(trimOvershoots([wc, long, right], env)[1]).toEqual(long);
    // Bout qui rejoint la façade : gardé
    const toFacade = { ...stub, a: { x: 0, y: 4000 } };
    expect(trimOvershoots([wc, { ...toFacade, a: { x: 150, y: 4000 } }, right], env)[1].a.x).toBe(150);
  });
});

describe('sens d’ouverture des portes', () => {
  const a = { x: 1000, y: 0 };
  const b = { x: 1900, y: 0 };
  it('charnière et pièce lues : côté et extrémité de la charnière', () => {
    // Battant vers -y, charnière en a : réglage par défaut
    expect(doorSide(a, b, { hinge: { x: 1020, y: 30 }, into: { x: 1400, y: -600 } })).toEqual({ hinge: 'left', mirrored: false });
    // Battant vers +y, charnière en b
    expect(doorSide(a, b, { hinge: { x: 1880, y: -20 }, into: { x: 1500, y: 700 } })).toEqual({ hinge: 'right', mirrored: true });
  });

  it('sens gardé avec la porte posée sur son mur', () => {
    const walls = [{ a: { x: 4350, y: 300 }, b: { x: 4350, y: 7700 }, thickness: 100 }];
    const swing = { hinge: { x: 4400, y: 2880 }, into: { x: 5000, y: 2500 } };
    expect(aiDoors(walls, [{ a: { x: 4420, y: 2050 }, b: { x: 4400, y: 2880 }, swing }])[0].swing).toEqual(swing);
    expect(facadeOpenings([[4800, 5900]], [{ kind: 'door', lo: 4800, hi: 5900, swing }])[0].swing).toEqual(swing);
  });
});

describe('cas du plan réel (4 décembre)', () => {
  it('porte au bout d’un mur qui s’arrête avant elle : mur prolongé jusqu’au couloir, porte posée', () => {
    const corridor = { a: { x: 8480, y: 2170 }, b: { x: 8480, y: 6610 }, thickness: 100 };
    const room = { a: { x: 9430, y: 5870 }, b: { x: 11930, y: 5870 }, thickness: 100 };
    const door = { a: { x: 8500, y: 5900 }, b: { x: 9350, y: 5880 } };
    const walls = wallsForDoors([corridor, room], [door]);
    expect(walls[1]).toEqual({ a: { x: 8480, y: 5870 }, b: { x: 11930, y: 5870 }, thickness: 100 });
    expect(walls[0]).toEqual(corridor);
    expect(aiDoors(walls, [door])).toHaveLength(1);
    // Porte déjà sur un mur : rien ne change
    expect(wallsForDoors(walls, [door])).toEqual(walls);
  });

  it('deux fenêtres séparées par un trumeau : pas réunies par une fenêtre lue un peu large', () => {
    expect(
      facadeOpenings(
        [[11820, 12510], [13120, 14010]],
        [
          { kind: 'window', lo: 11700, hi: 12900 },
          { kind: 'window', lo: 13210, hi: 14450 },
        ],
      ),
    ).toEqual([
      { kind: 'window', lo: 11820, hi: 12510 },
      { kind: 'window', lo: 13120, hi: 14010 },
    ]);
  });
});
