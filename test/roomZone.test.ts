import { describe, expect, it } from 'vitest';
import { emptyProject } from '../src/model/tree';
import type { PlanPage, Pt } from '../src/model/types';
import { centroid, clockwise, detectRoom, nearestEdge, overlapRatio, pointInPolygon, polygonArea, rectPolygon } from '../src/plan/roomZone';

const T = 200;
const wall = (a: Pt, b: Pt) => ({ a, b, thickness: T });
const pageWith = (walls: PlanPage['walls'], openings: PlanPage['openings'] = []): PlanPage => ({ ...emptyProject().plan.pages[0], walls, openings });
/** Murs fermés suivant les sommets donnés (axes des murs). */
const loop = (pts: Pt[]) => pts.map((p, i) => wall(p, pts[(i + 1) % pts.length]));
const near = (poly: Pt[], p: Pt, tol = 30) => poly.some((q) => Math.abs(q.x - p.x) <= tol && Math.abs(q.y - p.y) <= tol);

describe('détection d’une pièce fermée par des murs', () => {
  it('rectangle : contour à la face intérieure des murs, porte comprise', () => {
    const page = pageWith(
      loop([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }]),
      [{ kind: 'door', a: { x: 300, y: 3000 }, b: { x: 1200, y: 3000 }, width: T }],
    );
    const poly = detectRoom(page, { x: 2000, y: 1500 })!;
    expect(poly).not.toBeNull();
    expect(poly).toHaveLength(4);
    for (const c of [{ x: 100, y: 100 }, { x: 3900, y: 100 }, { x: 3900, y: 2900 }, { x: 100, y: 2900 }]) expect(near(poly, c)).toBe(true);
    expect(polygonArea(poly)).toBeGreaterThan(0); // sens horaire à l'écran
    expect(polygonArea(poly) / 1e6).toBeCloseTo(3.8 * 2.8, 0);
  });

  it('pièce en L : six sommets', () => {
    const page = pageWith(loop([{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 2000 }, { x: 3000, y: 2000 }, { x: 3000, y: 5000 }, { x: 0, y: 5000 }]));
    const poly = detectRoom(page, { x: 1000, y: 4000 })!;
    expect(poly).toHaveLength(6);
    expect(near(poly, { x: 2900, y: 1900 }) || near(poly, { x: 2900, y: 2100 })).toBe(true);
    expect(pointInPolygon({ x: 5000, y: 1000 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 5000, y: 4000 }, poly)).toBe(false);
  });

  it('deux pièces séparées par une cloison : seule celle du clic', () => {
    const page = pageWith([...loop([{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 4000 }, { x: 0, y: 4000 }]), wall({ x: 4000, y: 0 }, { x: 4000, y: 4000 })]);
    const right = detectRoom(page, { x: 6000, y: 2000 })!;
    expect(near(right, { x: 4100, y: 100 })).toBe(true);
    expect(pointInPolygon({ x: 2000, y: 2000 }, right)).toBe(false);
  });

  it('petit jour à une jonction (80 mm) : pièce quand même fermée', () => {
    const page = pageWith([
      wall({ x: 0, y: 0 }, { x: 4000, y: 0 }),
      wall({ x: 4000, y: 0 }, { x: 4000, y: 3000 }),
      wall({ x: 4000, y: 3000 }, { x: 0, y: 3000 }),
      wall({ x: 0, y: 3000 }, { x: 0, y: 280 + T / 2 }), // 80 mm de jour avec le mur du haut
    ]);
    expect(detectRoom(page, { x: 2000, y: 1500 })).not.toBeNull();
  });

  it('zone ouverte, clic dans un mur, hors du dessin ou page sans mur : rien', () => {
    const open = pageWith([wall({ x: 0, y: 0 }, { x: 4000, y: 0 }), wall({ x: 4000, y: 0 }, { x: 4000, y: 3000 }), wall({ x: 0, y: 0 }, { x: 0, y: 3000 })]);
    expect(detectRoom(open, { x: 2000, y: 1500 })).toBeNull();
    const closed = pageWith(loop([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }]));
    expect(detectRoom(closed, { x: 0, y: 1500 })).toBeNull();
    expect(detectRoom(closed, { x: 9000, y: 9000 })).toBeNull();
    expect(detectRoom(pageWith([]), { x: 0, y: 0 })).toBeNull();
  });

  it('pièce déjà définie dans un espace ouvert : le reste de l’espace est trouvé à côté d’elle', () => {
    const page = { ...pageWith(loop([{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 4000 }, { x: 0, y: 4000 }])), rooms: [{ id: 's', name: 'Salon', polygon: rectPolygon({ x0: 100, y0: 100, x1: 4000, y1: 3900 }) }] };
    const poly = detectRoom(page, { x: 6000, y: 2000 })!;
    expect(poly).toHaveLength(4);
    for (const c of [{ x: 4000, y: 100 }, { x: 7900, y: 100 }, { x: 7900, y: 3900 }, { x: 4000, y: 3900 }]) expect(near(poly, c, 80), JSON.stringify(poly)).toBe(true);
    // Clic dans le salon lui-même : son contour ne gêne pas
    expect(polygonArea(detectRoom(page, { x: 2000, y: 2000 })!) / 1e6).toBeCloseTo(7.8 * 3.8, 0);
  });

  it('escalier : n’arrête pas le remplissage', () => {
    const page = pageWith(loop([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }]), [
      { kind: 'stairs', a: { x: 2000, y: 100 }, b: { x: 2000, y: 2900 }, width: 900 },
    ]);
    const poly = detectRoom(page, { x: 500, y: 1500 })!;
    expect(pointInPolygon({ x: 3500, y: 1500 }, poly)).toBe(true);
  });
});

describe('polygones', () => {
  it('surface, centre, sens, bord le plus proche', () => {
    const r = rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 2000 });
    expect(polygonArea(r)).toBe(8e6);
    expect(centroid(r)).toEqual({ x: 2000, y: 1000 });
    expect(clockwise([...r].reverse())).toEqual(r);
    const e = nearestEdge({ x: 3900, y: 1000 }, r);
    expect(e.index).toBe(1);
    expect(e.d).toBeCloseTo(100);
  });
});

describe('pièces dans le fichier', () => {
  it('relues et mises à l’échelle avec la page', async () => {
    const { migrateProject } = await import('../src/model/migrate');
    const { scalePage } = await import('../src/plan/geometry');
    const p = emptyProject();
    const room = { id: 'r1', name: 'Chambre 1', type: 'bedroom' as const, polygon: rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 3000 }), wetRoom: 'no' as const };
    p.plan.pages[0] = { ...p.plan.pages[0], rooms: [room] };
    const back = migrateProject(JSON.parse(JSON.stringify(p))).project;
    expect(back.plan.pages[0].rooms).toEqual([room]);
    // Fichier sans pièces : champ absent, inchangé
    expect(migrateProject(JSON.parse(JSON.stringify(emptyProject()))).project.plan.pages[0].rooms).toBeUndefined();
    const scaled = scalePage(p.plan.pages[0], { x: 0, y: 0 }, { x: 1000, y: 0 }, 2000);
    expect(scaled.rooms![0].polygon[2]).toEqual({ x: 8000, y: 6000 });
  });

  it('type ou local humide inconnus : oubliés à la lecture, la pièce reste', async () => {
    const { migrateProject } = await import('../src/model/migrate');
    const p = emptyProject();
    const polygon = rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 3000 });
    const raw = JSON.parse(JSON.stringify({ ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], rooms: [{ id: 'r1', name: 'Atelier', type: 'sauna', polygon, wetRoom: 'peut-être' }] }] } }));
    const room = migrateProject(raw).project.plan.pages[0].rooms![0];
    expect(room.type).toBeUndefined();
    expect(room.wetRoom).toBeUndefined();
    expect(room).toMatchObject({ id: 'r1', name: 'Atelier', polygon });
  });
});

describe('contour redressé', () => {
  it('pièce en L : côtés parfaitement horizontaux ou verticaux', () => {
    const pts = [{ x: 0, y: 0 }, { x: 7000, y: 0 }, { x: 7000, y: 3000 }, { x: 3500, y: 3000 }, { x: 3500, y: 6000 }, { x: 0, y: 6000 }];
    const page = pageWith(pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], thickness: T })));
    const poly = detectRoom(page, { x: 1500, y: 1500 })!;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      expect(a.x === b.x || a.y === b.y, JSON.stringify([a, b])).toBe(true);
    }
  });
});

describe('recouvrement de deux contours (même pièce tracée deux fois)', () => {
  it('même contour : 1 ; décalé de 1,9 m sur 4 m : nettement moins ; petite pièce au centre d’une grande : peu', () => {
    const a = rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 4000 });
    expect(overlapRatio(a, a)).toBeCloseTo(1, 5);
    expect(overlapRatio(a, rectPolygon({ x0: 20, y0: 10, x1: 4010, y1: 3990 }))).toBeGreaterThan(0.85);
    expect(overlapRatio(a, rectPolygon({ x0: 1900, y0: 0, x1: 5900, y1: 4000 }))).toBeLessThan(0.6);
    expect(overlapRatio(a, rectPolygon({ x0: 1500, y0: 1500, x1: 2500, y1: 2500 }))).toBeLessThan(0.1);
  });
});
