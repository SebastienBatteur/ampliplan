import { applyH, bandGaps, darkMask, doorsFromGaps, extractWalls, homography, opening, orderCorners, outlineQuad, parseSize, quadSize, rectify, rectifyMargins, toGray, type RGBA } from '../src/plan/trace';

function blank(w: number, h: number): RGBA {
  return { w, h, data: new Uint8ClampedArray(w * h * 4).fill(230) };
}
function fill(img: RGBA, x0: number, y0: number, x1: number, y1: number, v = 40) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const o = (y * img.w + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
    }
}

describe('reconnaissance d’un plan photographié', () => {
  it('homographie : envoie les 4 coins au bon endroit', () => {
    const src = [
      { x: 10, y: 20 },
      { x: 300, y: 5 },
      { x: 320, y: 250 },
      { x: 0, y: 230 },
    ];
    const dst = [
      { x: 0, y: 0 },
      { x: 1300, y: 0 },
      { x: 1300, y: 850 },
      { x: 0, y: 850 },
    ];
    const H = homography(src, dst);
    src.forEach((p, i) => {
      const q = applyH(H, p);
      expect(q.x).toBeCloseTo(dst[i].x, 6);
      expect(q.y).toBeCloseTo(dst[i].y, 6);
    });
  });

  it('trouve les murs épais et ignore les traits fins (cotes, meubles)', () => {
    const img = blank(400, 300);
    // Cadre de murs de 12 px
    fill(img, 20, 20, 380, 32);
    fill(img, 20, 268, 380, 280);
    fill(img, 20, 20, 32, 280);
    fill(img, 368, 20, 380, 280);
    // Cloison de 8 px
    fill(img, 200, 32, 208, 268);
    // Trait fin (cote) et petit carré (texte)
    fill(img, 40, 150, 190, 152);
    fill(img, 60, 60, 66, 66);
    const mask = opening(darkMask(toGray(img), 61), img.w, img.h, 2);
    const walls = extractWalls(mask, img.w, img.h, 40, 30);
    expect(walls.length).toBe(5);
    const thick = walls.map((w) => Math.round(w.thickness)).sort((a, b) => a - b);
    expect(thick).toEqual([8, 12, 12, 12, 12]);
    // La cloison rejoint les murs du cadre (axe à y = 26 et 274)
    const part = walls.find((w) => w.thickness === 8)!;
    expect([part.a.y, part.b.y].sort((a, b) => a - b)).toEqual([26, 274]);
  });

  it('redresse une image : le rectangle choisi devient droit et à la bonne taille', () => {
    const img = blank(200, 200);
    fill(img, 50, 50, 150, 150, 0);
    const corners = [
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 150, y: 150 },
      { x: 50, y: 150 },
    ];
    const { img: out, origin } = rectify(img, corners, { w: 50, h: 50 }, 10);
    expect(out.w).toBe(70);
    expect(origin).toEqual({ x: 10, y: 10 });
    const px = (x: number, y: number) => out.data[(y * out.w + x) * 4];
    expect(px(35, 35)).toBeLessThan(20); // intérieur noir
    expect(px(3, 3)).toBeGreaterThan(200); // marge claire
  });

  it('lit les dimensions saisies', () => {
    expect(parseSize('13 x 8,5')).toEqual({ w: 13000, h: 8500 });
    expect(parseSize('13,00 × 8,50 m')).toEqual({ w: 13000, h: 8500 });
    expect(parseSize('1300x850 cm')).toEqual({ w: 13000, h: 8500 });
    expect(parseSize('treize')).toBeNull();
  });

  it('lit les cotes d’un plan sans unité : centimètres, puis millimètres', () => {
    expect(parseSize('1000 x 840')).toEqual({ w: 10000, h: 8400 });
    expect(parseSize('10000 x 8400')).toEqual({ w: 10000, h: 8400 });
    expect(parseSize('10 x 8,4')).toEqual({ w: 10000, h: 8400 });
    // Unité écrite après le premier nombre seulement
    expect(parseSize('100 m x 80')).toEqual({ w: 100000, h: 80000 });
    expect(parseSize('1000 cm x 840')).toEqual({ w: 10000, h: 8400 });
  });

  it('coins cliqués dans n’importe quel ordre : remis dans l’ordre haut-gauche, haut-droit, bas-droit, bas-gauche', () => {
    const tl = { x: 12, y: 10 };
    const tr = { x: 110, y: 14 };
    const br = { x: 104, y: 90 };
    const bl = { x: 8, y: 86 };
    expect(orderCorners([br, tl, bl, tr])).toEqual([tl, tr, br, bl]);
    expect(orderCorners([bl, br, tr, tl])).toEqual([tl, tr, br, bl]);
  });

  it('sans dimensions : proportions du rectangle sur la photo', () => {
    expect(quadSize([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }])).toEqual({ w: 100, h: 50 });
  });

  it('redressement : toute la photo est gardée autour du rectangle, rien n’est rogné', () => {
    // Rectangle choisi = corps principal (moitié haute de la photo) ; le garage dessous reste dans l'image
    const corners = [
      { x: 20, y: 20 },
      { x: 120, y: 20 },
      { x: 120, y: 100 },
      { x: 20, y: 100 },
    ];
    const mg = rectifyMargins(corners, 140, 200, { w: 100, h: 80 });
    expect(mg.l).toBeCloseTo(20);
    expect(mg.t).toBeCloseTo(20);
    expect(mg.r).toBeCloseTo(20);
    expect(mg.b).toBeCloseTo(100);
    const img = blank(140, 200);
    fill(img, 40, 150, 60, 170, 0); // garage, hors du rectangle
    const { img: out, origin } = rectify(img, corners, { w: 100, h: 80 }, mg);
    expect([out.w, out.h]).toEqual([140, 200]);
    expect(origin.x).toBeCloseTo(20);
    expect(origin.y).toBeCloseTo(20);
    expect(out.data[(160 * out.w + 50) * 4]).toBeLessThan(20);
  });

  it('contour en L vu de biais : le coin hors tout absent du bâtiment est retrouvé', () => {
    // Maison 10 x 8 m et garage 4 x 6 m dessous à droite (le coin bas-gauche hors tout n'existe pas)
    const real = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 14 },
      { x: 6, y: 14 },
      { x: 6, y: 8 },
      { x: 0, y: 8 },
    ];
    // Photo prise de biais (perspective)
    const H = homography(
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 14 }, { x: 0, y: 14 }],
      [{ x: 130, y: 95 }, { x: 860, y: 120 }, { x: 900, y: 1010 }, { x: 95, y: 960 }],
    );
    const photo = real.map((p) => applyH(H, p));
    const q = outlineQuad(photo)!;
    const expected = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 14 }, { x: 0, y: 14 }].map((p) => applyH(H, p));
    q.forEach((p, i) => {
      expect(p.x).toBeCloseTo(expected[i].x, 6);
      expect(p.y).toBeCloseTo(expected[i].y, 6);
    });
    // Le tour peut commencer à n'importe quel coin, dans les deux sens
    const turned = [...photo.slice(3), ...photo.slice(0, 3)].reverse();
    outlineQuad(turned)!.forEach((p, i) => expect(p.x).toBeCloseTo(expected[i].x, 6));
  });

  it('contour : nombre impair de coins refusé', () => {
    expect(outlineQuad([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0.5, y: 1.5 }, { x: 0, y: 1 }])).toBeNull();
  });

  it('petit rectangle sur une grande photo : toutes les marges gardées', () => {
    const mg = rectifyMargins([{ x: 400, y: 400 }, { x: 600, y: 400 }, { x: 600, y: 600 }, { x: 400, y: 600 }], 1000, 1000, { w: 200, h: 200 });
    for (const v of [mg.l, mg.t, mg.r, mg.b]) expect(v).toBeCloseTo(400);
  });

  it('photo très de biais : marges bornées', () => {
    const mg = rectifyMargins([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 9, y: 2 }, { x: 1, y: 2 }], 1000, 1000, { w: 10, h: 10 });
    for (const v of [mg.l, mg.t, mg.r, mg.b]) expect(v).toBeLessThanOrEqual(15);
  });
});

describe('portes et fenêtres', () => {
  it('une cloison interrompue de 90 cm devient une porte', () => {
    const { walls, doors } = doorsFromGaps([
      { a: { x: 0, y: 3000 }, b: { x: 2000, y: 3000 }, thickness: 100 },
      { a: { x: 2900, y: 3000 }, b: { x: 5000, y: 3000 }, thickness: 100 },
    ]);
    expect(walls).toHaveLength(1);
    expect(walls[0]).toMatchObject({ a: { x: 0, y: 3000 }, b: { x: 5000, y: 3000 } });
    expect(doors).toEqual([{ a: { x: 2000, y: 3000 }, b: { x: 2900, y: 3000 }, width: 100 }]);
  });

  it('une cloison qui s’arrête à 85 cm d’un mur reçoit une porte et rejoint le mur', () => {
    const { walls, doors } = doorsFromGaps([
      { a: { x: 0, y: 0 }, b: { x: 0, y: 4000 }, thickness: 200 },
      { a: { x: 950, y: 2000 }, b: { x: 4000, y: 2000 }, thickness: 100 },
    ]);
    expect(doors).toHaveLength(1);
    expect(doors[0].b).toEqual({ x: 100, y: 2000 });
    expect(walls[1].a).toEqual({ x: 0, y: 2000 });
  });

  it('les parties claires d’une façade sont des ouvertures', () => {
    const img = blank(300, 40);
    fill(img, 0, 10, 300, 30, 110); // mur gris
    fill(img, 100, 10, 160, 30, 225); // fenêtre (claire)
    fill(img, 100, 19, 160, 21, 60); // trait du châssis
    const gaps = bandGaps(toGray(img), { x0: 0, y0: 10, x1: 299, y1: 29 }, true, 20, 200);
    expect(gaps).toHaveLength(1);
    expect(Math.abs(gaps[0][0] - 100)).toBeLessThanOrEqual(3);
    expect(Math.abs(gaps[0][1] - 160)).toBeLessThanOrEqual(3);
  });
});
