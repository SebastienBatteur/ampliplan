import { describe, expect, it } from 'vitest';
import { emptyProject } from '../src/model/tree';
import type { ElNode, PlanPage, Project } from '../src/model/types';
import { alreadyPresent, equipRoom, equipRoomShape, kitFor, kitForRoom, pointsInRoom, roomBounds, roomTypeOf } from '../src/plan/roomKit';
import { centroid, detectRoom, interiorPoint, nearestEdge, pointInPolygon, polygonInside, rectPolygon } from '../src/plan/roomZone';

/** Pièce de 4 × 3 m (murs de 200 mm), porte en bas à gauche, nom au centre. */
function room(name: string): Project {
  const p = emptyProject();
  const W = 4000;
  const H = 3000;
  const T = 200;
  const page: PlanPage = {
    ...p.plan.pages[0],
    walls: [
      { a: { x: 0, y: 0 }, b: { x: W, y: 0 }, thickness: T },
      { a: { x: W, y: 0 }, b: { x: W, y: H }, thickness: T },
      { a: { x: W, y: H }, b: { x: 0, y: H }, thickness: T },
      { a: { x: 0, y: H }, b: { x: 0, y: 0 }, thickness: T },
    ],
    openings: [{ kind: 'door', a: { x: 300, y: H }, b: { x: 1200, y: H }, width: T, hinge: 'right' }],
    labels: [{ id: 'l1', text: name, pos: { x: 2000, y: 1500 }, size: 3 }],
    symbols: [],
    furniture: [],
  };
  return { ...p, plan: { ...p.plan, pages: [page] } };
}

const all = (xs: ElNode[]): ElNode[] => xs.flatMap((x) => [x, ...all(x.children)]);

describe('équiper la pièce', () => {
  it('reconnaît le type de pièce dans les trois langues', () => {
    expect(roomTypeOf('Chambre 2')).toBe('bedroom');
    expect(roomTypeOf('Keuken')).toBe('kitchen');
    expect(roomTypeOf('SDB')).toBe('bathroom');
    expect(roomTypeOf('Living room')).toBe('living');
    expect(roomTypeOf('Toto')).toBeNull();
    expect(kitFor('Toto')).toEqual([]);
  });

  it('trouve le rectangle intérieur de la pièce', () => {
    const b = roomBounds(room('Chambre').plan.pages[0], { x: 2000, y: 1500 });
    expect(b.x0).toBeCloseTo(100, 0);
    expect(b.x1).toBeCloseTo(3900, 0);
    expect(b.y0).toBeCloseTo(100, 0);
    expect(b.y1).toBeCloseTo(2900, 0);
  });

  it('chambre : luminaire au centre, interrupteur côté poignée, prises de chevet, lit contre le mur du fond', () => {
    const r = equipRoom(room('Chambre 1'), 0, 0, { furniture: true });
    const pg = r.project.plan.pages[0];
    const nodes = all(r.project.loose);
    expect(nodes.every((n) => n.location === 'Chambre 1')).toBe(true);
    const pos = (n: ElNode) => pg.symbols.find((s) => s.nodeId === n.id)!.pos;
    const sw = nodes.find((n) => n.kind === 'switch')!;
    const lt = nodes.find((n) => n.kind === 'light')!;
    // Luminaire commandé par l'interrupteur (enfant), au centre
    expect(sw.children[0]).toBe(lt);
    expect(pos(lt)).toEqual({ x: 2000, y: 1500 });
    // Charnière en a (x = 300) : interrupteur au-delà de b (x = 1200), dans la pièce, près du mur du bas
    expect(pos(sw).x).toBeGreaterThan(1200);
    expect(pos(sw).y).toBeGreaterThan(2500);
    // Lit contre le mur opposé à la porte (en haut), dos au mur
    const bed = pg.furniture!.find((f) => f.kind === 'bedDouble')!;
    expect(bed.angle).toBe(0);
    expect(bed.center.y).toBeLessThan(1500);
    // Deux prises de chevet de part et d'autre de la tête du lit
    const socks = nodes.filter((n) => n.kind === 'socket');
    expect(socks).toHaveLength(3);
    const bs = socks.filter((n) => n.props.count === 2).map(pos);
    expect(bs).toHaveLength(2);
    expect(bs.every((p) => p.y < bed.center.y)).toBe(true);
    expect(Math.min(...bs.map((p) => p.x))).toBeLessThan(bed.center.x - bed.w / 2);
    expect(Math.max(...bs.map((p) => p.x))).toBeGreaterThan(bed.center.x + bed.w / 2);
    expect(r.points).toBe(nodes.length);
  });

  it('tous les points restent dans la pièce, sans doublon de position, prises tournées vers le mur', () => {
    for (const name of ['Salon', 'Cuisine', 'Salle de bain', 'Hall', 'Buanderie', 'Bureau', 'Garage', 'WC', 'Extérieur']) {
      const r = equipRoom(room(name), 0, 0, { furniture: true });
      const syms = r.project.plan.pages[0].symbols;
      expect(syms.length, name).toBeGreaterThan(0);
      for (const s of syms) {
        expect(s.pos.x, name).toBeGreaterThanOrEqual(100);
        expect(s.pos.x, name).toBeLessThanOrEqual(3900);
        expect(s.pos.y, name).toBeGreaterThanOrEqual(100);
        expect(s.pos.y, name).toBeLessThanOrEqual(2900);
      }
      const keys = new Set(syms.map((s) => `${s.pos.x},${s.pos.y}`));
      expect(keys.size, name).toBe(syms.length);
      for (const f of r.project.plan.pages[0].furniture ?? []) {
        expect(f.center.x - f.w / 2, name + ' ' + f.kind).toBeGreaterThan(50);
      }
    }
  });

  it('hall à une seule porte : un interrupteur simple ; sans porte dessinée : va-et-vient', () => {
    const r = equipRoom(room('Hall'), 0, 0);
    const sw = r.project.loose.find((n) => n.kind === 'switch')!;
    expect(sw.props.switchType).toBe('single');
    expect(sw.children.map((c) => c.kind)).toEqual(['light']);
    const p = room('Hall');
    const none = equipRoom({ ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], openings: [] }] } }, 0, 0);
    const sw2 = none.project.loose.find((n) => n.kind === 'switch')!;
    expect(sw2.props.switchType).toBe('twoWay');
    expect(sw2.children[0].kind).toBe('switch');
    expect(sw2.children[0].children[0].kind).toBe('light');
  });

  it('baie coulissante : interrupteur du côté où l’on passe, pas du côté où les vantaux s’empilent', () => {
    const p = room('Salle à manger');
    const pg = p.plan.pages[0];
    const sw = (mirrored: boolean) => {
      const q: Project = { ...p, plan: { ...p.plan, pages: [{ ...pg, openings: [{ kind: 'slidingDoor', a: { x: 1000, y: 3000 }, b: { x: 3000, y: 3000 }, width: 200, mirrored }] }] } };
      const r = equipRoom(q, 0, 0);
      const n = all(r.project.loose).find((x) => x.kind === 'switch')!;
      return r.project.plan.pages[0].symbols.find((s) => s.nodeId === n.id)!.pos.x;
    };
    expect(sw(false)).toBeLessThan(1000);
    expect(sw(true)).toBeGreaterThan(3000);
  });

  it('petite salle de bain : baignoire, lavabo et WC chacun contre un mur, sans se chevaucher ni gêner la porte', () => {
    const p = emptyProject();
    const W = 2400;
    const H = 2300;
    const poly = rectPolygon({ x0: 0, y0: 0, x1: W, y1: H });
    const page: PlanPage = {
      ...p.plan.pages[0],
      walls: [{ a: { x: 0, y: 0 }, b: { x: W, y: 0 }, thickness: 200 }, { a: { x: W, y: 0 }, b: { x: W, y: H }, thickness: 200 }, { a: { x: W, y: H }, b: { x: 0, y: H }, thickness: 200 }, { a: { x: 0, y: H }, b: { x: 0, y: 0 }, thickness: 200 }],
      openings: [{ kind: 'door', a: { x: 1400, y: H }, b: { x: 2200, y: H }, width: 200 }],
      symbols: [],
      furniture: [],
    };
    const r = equipRoomShape({ ...p, plan: { ...p.plan, pages: [page] } }, 0, { name: 'Salle de bain', type: 'bathroom', polygon: poly }, { furniture: true });
    const f = r.project.plan.pages[0].furniture!;
    expect(f.map((x) => x.kind).sort()).toEqual(['bathtub', 'washbasin', 'wc']);
    // Débattement de la porte (800 × 800 à l'intérieur) laissé libre
    for (const x of f) expect(x.center.x + x.w / 2 > 1400 && x.center.y + x.h / 2 > H - 800, x.kind).toBe(false);
    // Choix des meubles : seulement le lavabo
    const only = equipRoomShape({ ...p, plan: { ...p.plan, pages: [page] } }, 0, { name: 'Salle de bain', type: 'bathroom', polygon: poly }, { furniture: true, furnitureKinds: ['washbasin'] });
    expect(only.project.plan.pages[0].furniture!.map((x) => x.kind)).toEqual(['washbasin']);
  });

  it('appareils uniques déjà présents ailleurs : décochés d’office', () => {
    const p = room('Buanderie');
    const kit = kitForRoom('laundry', rectPolygon({ x0: 0, y0: 0, x1: 3000, y1: 2000 }));
    expect(alreadyPresent(p, kit).items.size).toBe(0);
    const withDryer: Project = { ...p, loose: [{ id: 'd', kind: 'appliance', props: { applianceType: 'dryer' }, children: [] }], plan: { ...p.plan, pages: [{ ...p.plan.pages[0], furniture: [{ id: 'w', kind: 'washer', center: { x: 0, y: 0 }, w: 600, h: 600, angle: 0 }] }] } };
    const a = alreadyPresent(withDryer, kit);
    expect([...a.items]).toEqual(['app.dryer']);
    expect([...a.furniture]).toEqual(['washer']);
  });

  /** Hall de 8 × 1,2 m, portes données par leur abscisse sur le mur du bas. */
  function longHall(doorsAt: number[]) {
    const p = emptyProject();
    const poly = rectPolygon({ x0: 0, y0: 0, x1: 8000, y1: 1200 });
    const page: PlanPage = {
      ...p.plan.pages[0],
      walls: [{ a: { x: 0, y: 0 }, b: { x: 8000, y: 0 }, thickness: 200 }, { a: { x: 8000, y: 0 }, b: { x: 8000, y: 1200 }, thickness: 200 }, { a: { x: 8000, y: 1200 }, b: { x: 0, y: 1200 }, thickness: 200 }, { a: { x: 0, y: 1200 }, b: { x: 0, y: 0 }, thickness: 200 }],
      openings: doorsAt.map((x) => ({ kind: 'door', a: { x, y: 1200 }, b: { x: x + 900, y: 1200 }, width: 200 })),
      symbols: [],
      furniture: [],
    };
    const proj: Project = { ...p, plan: { ...p.plan, pages: [page] } };
    const r = equipRoomShape(proj, 0, { name: 'Hall de nuit', type: 'hall', polygon: poly });
    return { r, page, poly, nodes: all(r.project.loose) };
  }

  it('hall : deux portes proches comptent pour un seul point de commande', () => {
    const { nodes } = longHall([300, 1500]);
    expect(nodes.filter((n) => n.kind === 'switch').map((n) => n.props.switchType)).toEqual(['single']);
  });

  it('hall long : va-et-vient entre portes éloignées, permutateur au-delà, deux points lumineux', () => {
    const two = longHall([300, 6500]);
    expect(two.nodes.filter((n) => n.kind === 'switch').map((n) => n.props.switchType)).toEqual(['twoWay', 'twoWay']);
    const lights = two.nodes.filter((n) => n.kind === 'light');
    expect(lights).toHaveLength(2);
    // Répartis sur la longueur
    const pos = lights.map((l) => two.r.project.plan.pages[0].symbols.find((s) => s.nodeId === l.id)!.pos.x).sort((a, b) => a - b);
    expect(pos[0]).toBeLessThan(4000);
    expect(pos[1]).toBeGreaterThan(4000);
    expect(kitForRoom('hall', two.poly, two.page).find((k) => k.key === 'twoWay')?.label).toEqual({ key: 'kit.item.lightsTwoWay', params: { lights: 2 } });
    const three = longHall([300, 3500, 6800]);
    expect(three.nodes.filter((n) => n.kind === 'switch').map((n) => n.props.switchType)).toEqual(['twoWay', 'intermediate', 'twoWay']);
  });

  it('cuisine : prises au plan de travail, appareils ; salle de bain : points en local humide', () => {
    const k = all(equipRoom(room('Cuisine'), 0, 0, { furniture: true }).project.loose);
    expect(k.filter((n) => n.kind === 'appliance').map((n) => n.props.applianceType).sort()).toEqual(['cooker', 'dishwasher', 'fridge', 'hood']);
    // Cuisinière et hotte posées contre la taque
    const kr = equipRoom(room('Cuisine'), 0, 0, { furniture: true });
    const hob = kr.project.plan.pages[0].furniture!.find((f) => f.kind === 'hob')!;
    for (const t of ['cooker', 'hood']) {
      const n = all(kr.project.loose).find((x) => x.props.applianceType === t)!;
      const pos = kr.project.plan.pages[0].symbols.find((s) => s.nodeId === n.id)!.pos;
      expect(Math.hypot(pos.x - hob.center.x, pos.y - hob.center.y), t).toBeLessThan(600);
    }
    const b = all(equipRoom(room('Salle de bain'), 0, 0).project.loose);
    expect(b.filter((n) => n.kind !== 'switch').every((n) => n.props.wetRoom === 'yes')).toBe(true);
  });

  it('ne garde que les éléments cochés ; sans mobilier par défaut ; compte les points déjà présents', () => {
    const p = room('Chambre');
    const r = equipRoom(p, 0, 0, { items: ['lightSwitch'] });
    expect(all(r.project.loose).map((n) => n.kind).sort()).toEqual(['light', 'switch']);
    expect(r.furniture).toBe(0);
    expect(pointsInRoom(r.project, 'chambre ')).toBe(2);
    expect(pointsInRoom(p, 'Chambre')).toBe(0);
    // Pièce non reconnue : rien ne change
    expect(equipRoom(room('Toto'), 0, 0).points).toBe(0);
  });

  it('pièce en L détectée : tous les points et meubles dans le contour, salon équipé selon le périmètre', () => {
    const p = emptyProject();
    const T = 200;
    const pts = [{ x: 0, y: 0 }, { x: 7000, y: 0 }, { x: 7000, y: 3000 }, { x: 3500, y: 3000 }, { x: 3500, y: 6000 }, { x: 0, y: 6000 }];
    const page: PlanPage = {
      ...p.plan.pages[0],
      walls: pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], thickness: T })),
      openings: [{ kind: 'door', a: { x: 800, y: 6000 }, b: { x: 1700, y: 6000 }, width: T }],
    };
    const proj: Project = { ...p, plan: { ...p.plan, pages: [page] } };
    const poly = detectRoom(page, { x: 1500, y: 1500 })!;
    expect(poly).toHaveLength(6);
    const kit = kitForRoom('living', poly);
    expect(kit.find((k) => k.key === 'socketDouble')!.qty).toBe(8); // 25 m de murs : 8 (plafond)
    expect(kitForRoom('living', rectPolygon({ x0: 0, y0: 0, x1: 3000, y1: 3000 })).find((k) => k.key === 'socketDouble')!.qty).toBe(4);
    const r = equipRoomShape(proj, 0, { name: 'Séjour', type: 'living', polygon: poly }, { furniture: true });
    const pg = r.project.plan.pages[0];
    for (const s of pg.symbols) expect(pointInPolygon(s.pos, poly), JSON.stringify(s.pos)).toBe(true);
    for (const f of pg.furniture ?? []) expect(pointInPolygon(f.center, poly), f.kind).toBe(true);
    // Le luminaire n'est pas dans le coin rentrant (centre de gravité ramené dans la pièce)
    const light = all(r.project.loose).find((n) => n.kind === 'light')!;
    expect(pointInPolygon(pg.symbols.find((s) => s.nodeId === light.id)!.pos, poly)).toBe(true);
    expect(r.added.map((a) => a.key)).toEqual(['lightSwitch', 'socketDouble', 'other.tvOutlet', 'other.dataOutlet']);
    expect(r.added[1].nodes).toHaveLength(8);
  });

  it('espace ouvert partagé par une limite tracée : prises, interrupteurs et meubles sur les vrais murs seulement', () => {
    const p = emptyProject();
    const T = 200;
    const pts = [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 4000 }, { x: 0, y: 4000 }];
    const page: PlanPage = {
      ...p.plan.pages[0],
      walls: pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], thickness: T })),
      openings: [{ kind: 'door', a: { x: 600, y: 4000 }, b: { x: 1500, y: 4000 }, width: T }],
      symbols: [],
      furniture: [],
    };
    const proj: Project = { ...p, plan: { ...p.plan, pages: [page] } };
    // Salon : moitié gauche ; son côté droit (x = 4000) est une limite tracée, sans mur
    const salon = rectPolygon({ x0: 100, y0: 100, x1: 4000, y1: 3900 });
    const r = equipRoomShape(proj, 0, { name: 'Salon', type: 'living', polygon: salon }, { furniture: true });
    const pg = r.project.plan.pages[0];
    const kinds = new Map(all(r.project.loose).map((n) => [n.id, n.kind]));
    for (const sym of pg.symbols) {
      if (kinds.get(sym.nodeId) === 'light') continue; // au plafond
      expect(sym.pos.x, kinds.get(sym.nodeId) + JSON.stringify(sym.pos)).toBeLessThan(3600);
    }
    // Aucun meuble dos à la limite tracée (dos vers +x : angle 270)
    for (const f of pg.furniture ?? []) expect(f.center.x + f.w / 2, f.kind).toBeLessThan(3900);
  });

  it('mur réel sur une partie du côté seulement : prises et interrupteur là où le mur existe', () => {
    const p = emptyProject();
    const page: PlanPage = { ...p.plan.pages[0], walls: [{ a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, thickness: 200 }], openings: [], symbols: [], furniture: [] };
    const proj: Project = { ...p, plan: { ...p.plan, pages: [page] } };
    const poly = rectPolygon({ x0: 0, y0: 100, x1: 6000, y1: 4000 });
    const r = equipRoomShape(proj, 0, { name: 'Bureau', type: 'office', polygon: poly }, { furniture: true });
    const pg = r.project.plan.pages[0];
    const kinds = new Map(all(r.project.loose).map((n) => [n.id, n.kind]));
    for (const sym of pg.symbols) {
      const k = kinds.get(sym.nodeId);
      if (k === 'light') continue;
      // Près du seul mur (en haut), jamais au-delà de sa fin (x = 4000)
      if (sym.pos.y < 500) expect(sym.pos.x, k + JSON.stringify(sym.pos)).toBeLessThan(4100);
    }
    for (const f of pg.furniture ?? []) expect(f.center.x + f.w / 2, f.kind).toBeLessThan(4200);
  });

  it('pièce tracée sans aucun mur autour, sur une page qui en a : pas de meuble contre une limite, points dedans', () => {
    const p = emptyProject();
    const page: PlanPage = { ...p.plan.pages[0], walls: [{ a: { x: 0, y: 0 }, b: { x: 10000, y: 0 }, thickness: 200 }], openings: [], symbols: [], furniture: [] };
    const proj: Project = { ...p, plan: { ...p.plan, pages: [page] } };
    const poly = rectPolygon({ x0: 2000, y0: 3000, x1: 6000, y1: 6000 });
    const r = equipRoomShape(proj, 0, { name: 'Coin bureau', type: 'office', polygon: poly }, { furniture: true });
    expect(r.project.plan.pages[0].furniture).toEqual([]);
    for (const sym of r.project.plan.pages[0].symbols) expect(pointInPolygon(sym.pos, poly)).toBe(true);
  });

  it('petite chambre (moins de 9 m²) : lit simple ; chambre plus grande : lit double', () => {
    const p = emptyProject();
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] }] } };
    const bedOf = (w: number, h: number) => equipRoomShape(proj, 0, { name: 'Chambre', type: 'bedroom', polygon: rectPolygon({ x0: 0, y0: 0, x1: w, y1: h }) }, { furniture: true }).project.plan.pages[0].furniture!.find((f) => f.kind.startsWith('bed'))!.kind;
    expect(bedOf(2800, 2600)).toBe('bedSingle'); // 7,3 m²
    expect(bedOf(3800, 2800)).toBe('bedDouble'); // 10,6 m²
  });

  it('local humide déclaré sur la pièce : repris sur les éléments ajoutés', () => {
    const p = room('Buanderie');
    const poly = rectPolygon({ x0: 100, y0: 100, x1: 3900, y1: 2900 });
    const r = equipRoomShape(p, 0, { name: 'Buanderie', type: 'laundry', polygon: poly, wetRoom: 'yes' });
    expect(all(r.project.loose).every((n) => n.props.wetRoom === 'yes')).toBe(true);
    const sdb = equipRoomShape(p, 0, { name: 'SDB', type: 'bathroom', polygon: poly, wetRoom: 'no' });
    expect(all(sdb.project.loose).some((n) => n.props.wetRoom === 'yes')).toBe(false);
  });
});

describe('géométrie de l’équipement : pièces irrégulières', () => {
  // Pièce en U : le centre de gravité tombe dans l'encoche, hors de la pièce
  const U = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 5000 }, { x: 4500, y: 5000 }, { x: 4500, y: 1500 }, { x: 1500, y: 1500 }, { x: 1500, y: 5000 }, { x: 0, y: 5000 }];
  const furnCorners = (f: { center: { x: number; y: number }; w: number; h: number; angle: number }) => {
    const r = (f.angle * Math.PI) / 180;
    const u = { x: Math.cos(r), y: Math.sin(r) };
    const v = { x: -u.y, y: u.x };
    return [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: f.center.x + (u.x * a * f.w + v.x * b * f.h) / 2, y: f.center.y + (u.y * a * f.w + v.y * b * f.h) / 2 })));
  };
  const inOrOn = (q: { x: number; y: number }, poly: { x: number; y: number }[]) => pointInPolygon(q, poly) || nearestEdge(q, poly).d <= 1;

  it('point intérieur : centre de gravité s’il est dans la pièce, sinon un point bien dedans', () => {
    expect(pointInPolygon(centroid(U), U)).toBe(false);
    const q = interiorPoint(U);
    expect(pointInPolygon(q, U)).toBe(true);
    expect(nearestEdge(q, U).d).toBeGreaterThan(500);
    const r = rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 3000 });
    expect(interiorPoint(r)).toEqual(centroid(r));
  });

  it('buanderie : chaque prise d’appareil contre son meuble, l’appareil sur le meuble (lave-linge et sa prise côte à côte)', () => {
    const p = room('Buanderie');
    const poly = rectPolygon({ x0: 100, y0: 100, x1: 3900, y1: 2900 });
    const r = equipRoomShape(p, 0, { name: 'Buanderie', type: 'laundry', polygon: poly }, { furniture: true });
    const page = r.project.plan.pages[0];
    const washers = page.furniture!.filter((f) => f.kind === 'washer');
    expect(washers).toHaveLength(2);
    const pos = (id: string) => page.symbols.find((x) => x.nodeId === id)!.pos;
    const near = (q: { x: number; y: number }, c: { x: number; y: number }, d: number) => Math.hypot(q.x - c.x, q.y - c.y) <= d;
    const used = new Set<string>();
    for (const key of ['app.washingMachine', 'app.dryer']) {
      const socket = r.added.find((a) => a.key === key)!.nodes[0];
      const app = socket.children[0];
      const f = washers.find((w) => near(pos(app.id), w.center, 1))!;
      expect(f).toBeDefined();
      used.add(f.id);
      // Prise à moins d'un mètre du centre de son meuble
      expect(near(pos(socket.id), f.center, 1000)).toBe(true);
    }
    expect(used.size).toBe(2);
  });

  it('sans meuble : l’appareil reste à côté de sa prise', () => {
    const p = room('Buanderie');
    const poly = rectPolygon({ x0: 100, y0: 100, x1: 3900, y1: 2900 });
    const r = equipRoomShape(p, 0, { name: 'Buanderie', type: 'laundry', polygon: poly });
    const page = r.project.plan.pages[0];
    const pos = (id: string) => page.symbols.find((x) => x.nodeId === id)!.pos;
    const socket = r.added.find((a) => a.key === 'app.washingMachine')!.nodes[0];
    const d = Math.hypot(pos(socket.id).x - pos(socket.children[0].id).x, pos(socket.id).y - pos(socket.children[0].id).y);
    expect(d).toBeLessThan(600);
  });

  it('pièce en U : points dans le contour, meubles entièrement dedans', () => {
    const p = emptyProject();
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] }] } };
    for (const type of ['living', 'bedroom', 'kitchen', 'dining'] as const) {
      const r = equipRoomShape(proj, 0, { name: 'U', type, polygon: U }, { furniture: true });
      const pg = r.project.plan.pages[0];
      for (const s of pg.symbols) expect(pointInPolygon(s.pos, U), type + JSON.stringify(s.pos)).toBe(true);
      for (const f of pg.furniture ?? []) for (const c of furnCorners(f)) expect(inOrOn(c, U), type + ' ' + f.kind).toBe(true);
    }
  });

  it('beaucoup de prises dans une petite pièce : toutes dans la pièce, prises sans doublon', () => {
    const p = emptyProject();
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] }] } };
    const small = rectPolygon({ x0: 0, y0: 0, x1: 2000, y1: 1500 });
    let cur = proj;
    for (let k = 0; k < 3; k++) cur = equipRoomShape(cur, 0, { name: 'Bureau', type: 'living', polygon: small }).project;
    const syms = cur.plan.pages[0].symbols;
    for (const s of syms) expect(pointInPolygon(s.pos, small)).toBe(true);
    // Les prises le long des murs ne se superposent jamais (une place libre est cherchée plus serrée, puis ailleurs)
    const socketIds = new Set(all(cur.loose).filter((n) => n.kind === 'socket').map((n) => n.id));
    const pos = syms.filter((s) => socketIds.has(s.nodeId)).map((s) => s.pos.x + ',' + s.pos.y);
    expect(pos.length).toBe(12);
    expect(new Set(pos).size).toBe(pos.length);
  });

  it('murs déjà occupés : les prises vont à une place libre dans la pièce, jamais sur un point existant', () => {
    const p = emptyProject();
    const room = rectPolygon({ x0: 0, y0: 0, x1: 3000, y1: 2000 });
    // Points existants tous les 200 mm le long des murs, à 120 mm du contour
    const wall: { x: number; y: number }[] = [];
    for (let x = 120; x <= 2880; x += 200) wall.push({ x, y: 120 }, { x, y: 1880 });
    for (let y = 320; y <= 1680; y += 200) wall.push({ x: 120, y }, { x: 2880, y });
    const symbols = wall.map((pos, i) => ({ id: 'e' + i, nodeId: 'n' + i, pos, rotation: 0 }));
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols, furniture: [] }] } };
    const r = equipRoomShape(proj, 0, { name: 'Salon', type: 'living', polygon: room });
    const socketIds = new Set(all(r.project.loose).filter((n) => n.kind === 'socket').map((n) => n.id));
    const pg = r.project.plan.pages[0];
    const placed = pg.symbols.filter((s) => socketIds.has(s.nodeId));
    expect(placed.length).toBe(4);
    for (const s of placed) {
      expect(pointInPolygon(s.pos, room)).toBe(true);
      for (const o of pg.symbols) if (o !== s) expect(Math.hypot(o.pos.x - s.pos.x, o.pos.y - s.pos.y), JSON.stringify(s.pos)).toBeGreaterThan(250);
    }
  });

  it('pièce très étroite (branches de 10 à 11 cm) : point intérieur et points posés dans le contour', () => {
    const thin = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 5000 }, { x: 5900, y: 5000 }, { x: 5900, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 5000 }, { x: 0, y: 5000 }];
    expect(pointInPolygon(centroid(thin), thin)).toBe(false);
    expect(pointInPolygon(interiorPoint(thin), thin)).toBe(true);
    // U de 6 × 6 m aux branches de 110 mm : la grille ne tombe pas dedans, le centre de gravité est dehors
    const a = 110;
    const U = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 6000 }, { x: 6000 - a, y: 6000 }, { x: 6000 - a, y: a }, { x: a, y: a }, { x: a, y: 6000 }, { x: 0, y: 6000 }];
    expect(pointInPolygon(centroid(U), U)).toBe(false);
    expect(pointInPolygon(interiorPoint(U), U)).toBe(true);
    // Équipée quand même : la marge ne peut être tenue, mais aucun point n'est posé hors de la pièce
    const p = emptyProject();
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] }] } };
    const r = equipRoomShape(proj, 0, { name: 'Couloir', type: 'hall', polygon: U });
    for (const sym of r.project.plan.pages[0].symbols) expect(pointInPolygon(sym.pos, U), JSON.stringify(sym.pos)).toBe(true);
  });

  it('meuble à cheval sur une encoche : refusé même si ses quatre coins sont dans la pièce', () => {
    const notch = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 1400 }, { x: 2800, y: 1400 }, { x: 2800, y: 1600 }, { x: 4000, y: 1600 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    const table = rectPolygon({ x0: 1071, y0: 1050, x1: 2871, y1: 1950 });
    expect(table.every((q) => pointInPolygon(q, notch))).toBe(true);
    expect(polygonInside(table, notch)).toBe(false);
    expect(polygonInside(rectPolygon({ x0: 500, y0: 500, x1: 2300, y1: 1400 }), notch)).toBe(true);
    const p = emptyProject();
    const proj: Project = { ...p, plan: { ...p.plan, pages: [{ ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] }] } };
    const slit = [{ x: 0, y: 0 }, { x: 7000, y: 0 }, { x: 7000, y: 4000 }, { x: 3000, y: 4000 }, { x: 3000, y: 400 }, { x: 2800, y: 400 }, { x: 2800, y: 4000 }, { x: 0, y: 4000 }];
    for (const [type, poly] of [['dining', notch], ['living', slit]] as const) {
      const r = equipRoomShape(proj, 0, { name: 'X', type, polygon: poly }, { furniture: true });
      for (const f of r.project.plan.pages[0].furniture ?? []) {
        const rad = (f.angle * Math.PI) / 180;
        const u = { x: Math.cos(rad), y: Math.sin(rad) };
        const v = { x: -u.y, y: u.x };
        const fp = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: f.center.x + (u.x * a * f.w + v.x * b * f.h) / 2, y: f.center.y + (u.y * a * f.w + v.y * b * f.h) / 2 }));
        expect(polygonInside(fp, poly), type + ' ' + f.kind).toBe(true);
      }
    }
    // Pièce rectangulaire : la table reste
    const rect = equipRoomShape(proj, 0, { name: 'Salle à manger', type: 'dining', polygon: rectPolygon({ x0: 0, y0: 0, x1: 4000, y1: 3000 }) }, { furniture: true });
    expect((rect.project.plan.pages[0].furniture ?? []).some((f) => f.kind === 'diningTable')).toBe(true);
  });
});
