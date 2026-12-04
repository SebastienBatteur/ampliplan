/** Cotes d'un plan : unité, épaisseurs des murs, cloisons placées d'après les valeurs, meubles (non cotés) écartés. */
import { describe, expect, it } from 'vitest';
import { attachedOnly, cotesInMm, fitCotes, joinEnds, parseCoteValue, type Cote } from '../src/plan/cotes';
import { traceWalls } from '../src/plan/traceImage';
import type { PlanPage } from '../src/model/types';

type Wall = PlanPage['walls'][number];
// Maison 10 x 8 m, faces extérieures
const R = [
  { x: 0, y: 0 },
  { x: 10000, y: 0 },
  { x: 10000, y: 8000 },
  { x: 0, y: 8000 },
];
const hc = (mm: number, y: number, lo: number, hi: number): Cote => ({ mm, horiz: true, c: y, lo, hi });
const vc = (mm: number, x: number, lo: number, hi: number): Cote => ({ mm, horiz: false, c: x, lo, hi });
const vwall = (x: number, y0: number, y1: number, thickness = 200): Wall => ({ a: { x, y: y0 }, b: { x, y: y1 }, thickness });

describe('valeur et unité des cotes', () => {
  it('valeurs écrites', () => {
    expect(parseCoteValue('357')).toBe(357);
    expect(parseCoteValue('3,57')).toBe(3.57);
    expect(parseCoteValue('1 000')).toBe(1000);
    expect(parseCoteValue('3.57 m')).toBe(3.57);
    expect(parseCoteValue('h=1,40')).toBeNull();
    expect(parseCoteValue('A')).toBeNull();
  });

  it('plan coté en cm : unité trouvée d’après les longueurs mesurées ; cote incohérente écartée', () => {
    const k = cotesInMm([
      { text: '357', a: { x: 300, y: 4000 }, b: { x: 3900, y: 4020 } },
      { text: '1000', a: { x: 0, y: -500 }, b: { x: 10050, y: -500 } },
      { text: '232', a: { x: 4000, y: 4000 }, b: { x: 9000, y: 4000 } },
    ]);
    expect(k.map((x) => x.mm)).toEqual([3570, 10000]);
    expect(k[0]).toMatchObject({ horiz: true, lo: 300, hi: 3900 });
  });

  it('plan coté en mètres', () => {
    expect(cotesInMm([{ text: '3,57', a: { x: 0, y: 0 }, b: { x: 0, y: 3500 } }])[0]).toMatchObject({ mm: 3570, horiz: false });
  });
});

describe('murs d’après les cotes', () => {
  it('chaîne d’une façade à l’autre : cloison placée à la cote, épaisseurs extérieure et intérieure', () => {
    // Murs extérieurs 35 cm, cloison de 10 cm d'axe 4400 ; l'image la voit en 4520, épaisse de 20 cm
    const walls = [vwall(4520, 400, 7600)];
    const fit = fitCotes(R, walls, [
      hc(4000, 4000, 420, 4300), // 350 → 4350 (positions lues approximatives)
      hc(5200, 4000, 4500, 9600), // 4450 → 9650
      vc(7300, 2000, 300, 7700), // pièce de façade à façade : 8000 − 7300 = 2 × 35 cm
    ]);
    expect(fit.fromCotes).toBe(true);
    expect(fit.tExt).toBe(350);
    expect(fit.tInt).toBe(100);
    expect(fit.walls[0]).toMatchObject({ a: { x: 4400 }, b: { x: 4400 }, thickness: 100 });
    expect(fit.confirmed.has(0)).toBe(true);
  });

  it('une seule chaîne avec une cloison : extérieur 30 cm par défaut, cloison déduite', () => {
    const fit = fitCotes(R, [vwall(4350, 400, 7600)], [hc(4000, 4000, 300, 4300), hc(5300, 4000, 4400, 9700)]);
    expect(fit).toMatchObject({ tExt: 300, tInt: 100, fromCotes: true });
  });

  it('cotes sans chaîne complète : épaisseurs habituelles (30 / 10 cm), à vérifier', () => {
    const fit = fitCotes(R, [vwall(4350, 400, 7600), vwall(7000, 400, 7600)], [hc(2600, 4000, 4400, 7000)]);
    expect(fit).toMatchObject({ tExt: 300, tInt: 100, fromCotes: false, used: 1 });
    expect([...fit.confirmed].sort()).toEqual([0, 1]);
  });

  it('épaisseurs impossibles (cotes d’axe en axe, par exemple) : valeurs habituelles', () => {
    const fit = fitCotes(R, [vwall(4350, 400, 7600)], [hc(4500, 4000, 300, 4300), hc(5600, 4000, 4400, 9700)]);
    expect(fit.fromCotes).toBe(false);
  });

  it('meuble non coté et isolé écarté ; cloison non cotée qui touche un mur gardée', () => {
    const env: Wall[] = [
      { a: { x: 150, y: 150 }, b: { x: 9850, y: 150 }, thickness: 300 },
      { a: { x: 9850, y: 150 }, b: { x: 9850, y: 7850 }, thickness: 300 },
      { a: { x: 9850, y: 7850 }, b: { x: 150, y: 7850 }, thickness: 300 },
      { a: { x: 150, y: 7850 }, b: { x: 150, y: 150 }, thickness: 300 },
    ];
    const coted = vwall(4350, 300, 7700, 100);
    const wc = { a: { x: 4400, y: 2000 }, b: { x: 6000, y: 2000 }, thickness: 100 };
    const chairs = vwall(2000, 2500, 4000, 150);
    expect(attachedOnly([coted, wc, chairs], new Set([0]), env)).toEqual([coted, wc]);
  });

  it('bout de cloison recalé sur la cloison cotée déplacée', () => {
    const moved = vwall(4400, 300, 7700, 100);
    const wc = { a: { x: 4520, y: 2000 }, b: { x: 6000, y: 2000 }, thickness: 100 };
    expect(joinEnds([moved, wc])[1].a).toEqual({ x: 4400, y: 2000 });
  });
});

describe('tracé avec cotes lues', () => {
  // Maison 10 x 8 m hachurée (murs de 30 cm), cloison pleine d'axe 4350, « rangée de chaises » isolée en x = 2000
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
        const partition = x >= 4300 && x <= 4400 && y >= 300 && y <= 7700;
        const chairs = x >= 1900 && x <= 2100 && y >= 2500 && y <= 4500;
        if ((shell && (px + py) % 2 === 0) || partition || chairs) data.set([0, 0, 0], (py * W + px) * 4);
      }
    return { w: W, h: H, data };
  }
  const bg = { center: { x: 5000, y: 4000 }, w: 12000, h: 10000, angle: 0, href: '', background: true, outline: R };

  it('sans cotes : la rangée de chaises passe pour un mur ; avec cotes : écartée, cloison à la cote', () => {
    const src = plan();
    const without = traceWalls(src, bg);
    const at = (r: { walls: Wall[] }, x: number) => r.walls.filter((w) => w.a.x === w.b.x && Math.abs(w.a.x - x) < 250);
    expect(at(without, 2000)).toHaveLength(1);
    expect(without.cotes).toBeUndefined();

    const withCotes = traceWalls(src, bg, {
      cotes: [
        { text: '400', a: { x: 300, y: 6000 }, b: { x: 4250, y: 6000 } },
        { text: '530', a: { x: 4450, y: 6000 }, b: { x: 9700, y: 6000 } },
      ],
    });
    expect(at(withCotes, 2000)).toHaveLength(0);
    expect(at(withCotes, 4350)).toEqual([expect.objectContaining({ thickness: 100 })]);
    expect(at(withCotes, 4350)[0].a.x).toBe(4350);
    expect(withCotes.cotes).toMatchObject({ used: 2, tExt: 300, tInt: 100, fromCotes: true });
    expect(withCotes.walls.filter((w) => w.thickness === 300)).toHaveLength(4);
  });

  it('cote qui déplacerait la cloison sur du papier blanc : cloison gardée où l’image la montre', () => {
    // 430 + 500 : la chaîne tient (murs de 30 cm, cloison de 10 cm) mais met la cloison en x = 4650, où rien n'est dessiné
    const r = traceWalls(plan(), bg, {
      cotes: [
        { text: '430', a: { x: 300, y: 6000 }, b: { x: 4600, y: 6000 } },
        { text: '500', a: { x: 4700, y: 6000 }, b: { x: 9700, y: 6000 } },
      ],
    });
    const v = r.walls.filter((w) => w.a.x === w.b.x && w.thickness < 250);
    expect(v).toHaveLength(1);
    expect(Math.abs(v[0].a.x - 4350)).toBeLessThanOrEqual(30);
  });
});
