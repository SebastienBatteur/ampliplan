/** Contour du bâtiment (redressement par les coins extérieurs) et murs hachurés : tracé des murs d'après le contour. */
import { describe, expect, it } from 'vitest';
import { clipToPolygon, density, insetOutline, outlineEdges, squareOutline, type RGBA } from '../src/plan/trace';
import { facadeOutline, interiorOnly, traceWalls } from '../src/plan/traceImage';
import { alignBackground, scaleBackground } from '../src/plan/geometry';
import { emptyPage } from '../src/model/tree';
import type { PlanPage } from '../src/model/types';

// Maison 10 x 8 m et garage 4 x 6 m dessous à droite (contour en L, sens des aiguilles d'une montre à l'écran)
const L = [
  { x: 0, y: 0 },
  { x: 10000, y: 0 },
  { x: 10000, y: 14000 },
  { x: 6000, y: 14000 },
  { x: 6000, y: 8000 },
  { x: 0, y: 8000 },
];

describe('contour d’équerre', () => {
  it('coins cliqués à la main : côtés remis horizontaux et verticaux', () => {
    const clicked = [
      { x: 3, y: -4 },
      { x: 10005, y: 6 },
      { x: 9996, y: 14002 },
      { x: 6004, y: 13995 },
      { x: 5995, y: 8003 },
      { x: -2, y: 7998 },
    ];
    const sq = squareOutline(clicked)!;
    for (let i = 0; i < sq.length; i++) {
      const a = sq[i];
      const b = sq[(i + 1) % sq.length];
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
    expect(sq[0].x).toBeCloseTo(0.5);
    expect(sq[2].y).toBeCloseTo(13998.5);
  });

  it('deux côtés voisins dans le même sens : refusé', () => {
    expect(squareOutline([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 5 }])).toBeNull();
  });

  it('intérieur trouvé dans les deux sens du tour ; décalage vers l’intérieur', () => {
    for (const poly of [L, [...L].reverse()]) {
      const top = outlineEdges(poly).find((e) => e.horiz && e.c === 0)!;
      expect(top.inward).toBe(1);
      const right = outlineEdges(poly).find((e) => !e.horiz && e.c === 10000)!;
      expect(right.inward).toBe(-1);
    }
    expect(insetOutline(L, 150)).toEqual([
      { x: 150, y: 150 },
      { x: 9850, y: 150 },
      { x: 9850, y: 13850 },
      { x: 6150, y: 13850 },
      { x: 6150, y: 7850 },
      { x: 150, y: 7850 },
    ]);
  });

  it('masque limité au contour en L', () => {
    const w = 100;
    const h = 140;
    const m = new Uint8Array(w * h).fill(1);
    clipToPolygon(m, w, h, L.map((p) => ({ x: p.x / 100, y: p.y / 100 })));
    expect(m[10 * w + 10]).toBe(1); // maison
    expect(m[120 * w + 80]).toBe(1); // garage
    expect(m[120 * w + 20]).toBe(0); // dehors, à gauche du garage
  });
});

describe('murs hachurés', () => {
  it('une bande hachurée est dense, un trait isolé ne l’est pas', () => {
    const w = 60;
    const h = 40;
    const m = new Uint8Array(w * h);
    for (let y = 5; y < 15; y++) for (let x = 0; x < w; x++) if (y === 5 || y === 14 || (x + y) % 2 === 0) m[y * w + x] = 1; // mur hachuré
    for (let x = 0; x < w; x++) m[30 * w + x] = 1; // trait de cote
    const d = density(m, w, h, 3, 0.4);
    expect(d[10 * w + 30]).toBe(1);
    expect(d[30 * w + 30]).toBe(0);
  });

  it('cloisons : meubles épais et morceaux isolés écartés', () => {
    const env: PlanPage['walls'] = [{ a: { x: 0, y: 0 }, b: { x: 10000, y: 0 }, thickness: 300 }];
    const kept = interiorOnly(
      [
        { a: { x: 4000, y: 150 }, b: { x: 4000, y: 3000 }, thickness: 100 }, // cloison contre la façade
        { a: { x: 2000, y: 4000 }, b: { x: 2600, y: 4000 }, thickness: 100 }, // morceau isolé (chaise, texte)
        { a: { x: 6000, y: 4000 }, b: { x: 9000, y: 4000 }, thickness: 600 }, // canapé noirci
      ],
      env,
    );
    expect(kept).toHaveLength(1);
    expect(kept[0].a.x).toBe(4000);
  });
});

/** Image d'un plan en L aux murs hachurés de 30 cm, 1 px = 20 mm. */
function hatchedL(): RGBA {
  const k = 1 / 20;
  const W = Math.round(12000 * k);
  const H = Math.round(16000 * k);
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const off = 1000; // marge de 1 m autour
  const inside = (x: number, y: number, poly: { x: number; y: number }[]) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) r = !r;
    }
    return r;
  };
  const inner = insetOutline(L, 300);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const x = px / k - off;
      const y = py / k - off;
      if (inside(x, y, L) && !inside(x, y, inner) && (px + py) % 3 === 0) data.set([0, 0, 0], (py * W + px) * 4);
    }
  return { w: W, h: H, data };
}

describe('tracé des murs d’après le contour', () => {
  it('maison en L hachurée : six façades posées sur le contour, rien dehors', () => {
    const src = hatchedL();
    const bg = { center: { x: 5000, y: 7000 }, w: 12000, h: 16000, angle: 0, href: '', background: true, outline: L };
    const r = traceWalls(src, bg);
    const facades = r.walls.filter((w) => w.thickness >= 250);
    expect(facades).toHaveLength(6);
    // Axe des façades à mi-épaisseur, à l'intérieur du contour (épaisseur entre 25 et 50 cm)
    const t = facades[0].thickness;
    expect(facades.some((w) => w.a.y === Math.round(t / 2 / 10) * 10 && w.b.y === w.a.y)).toBe(true);
    expect(r.walls.every((w) => w.a.x >= 0 && w.a.x <= 10000 && w.a.y >= 0 && w.a.y <= 14000)).toBe(true);
  });

  it('fond penché (calé avec rotation) : contour ignoré', () => {
    expect(facadeOutline({ center: { x: 0, y: 0 }, w: 1, h: 1, angle: 12, href: '', outline: L })).toBeNull();
  });
});

describe('contour suivi par la mise à l’échelle et le calage', () => {
  const page = (): PlanPage => ({ ...emptyPage('p'), images: [{ center: { x: 50, y: 70 }, w: 100, h: 140, angle: 0, href: 'x', background: true, outline: L.map((p) => ({ x: p.x / 100, y: p.y / 100 })) }] });

  it('mise à l’échelle : contour agrandi avec le fond', () => {
    const im = scaleBackground(page(), { x: 0, y: 0 }, { x: 100, y: 0 }, 10000).images[0];
    expect(im.outline).toEqual(L);
  });

  it('calage avec rotation : le contour tourne avec le fond', () => {
    const im = alignBackground(page(), { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }).images[0];
    expect(im.outline![1].x).toBeCloseTo(0);
    expect(im.outline![1].y).toBeCloseTo(100);
  });
});
