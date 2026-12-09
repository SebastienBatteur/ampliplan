/**
 * Volumes de salle de bain sur le plan (RGIE 7.1.3.2) d'après la baignoire ou la douche dessinée, et constats qui en
 * découlent (volume indiqué, rien hors des volumes, arrivée d'eau et hauteur sous plafond supposées).
 */
import { describe, expect, it } from 'vitest';
import { emptyPage } from '../src/model/tree';
import type { Furniture, PlanPage, Pt, Room } from '../src/model/types';
import { placedZone, volumePaths, zoneAt } from '../src/plan/bathVolumes';
import { checkProject } from '../src/rules';
import { circuit, node, project } from './rule-cases/fixtures';

/** Salle de bain de 4 m × 3 m (origine en haut à gauche). */
const BATH_ROOM: Room = { id: 'sdb', name: 'Salle de bain', polygon: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }] };
const HALL: Room = { id: 'hall', name: 'Hall', polygon: [{ x: 4000, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 3000 }, { x: 4000, y: 3000 }] };

function page(furniture: Furniture[], extra: Partial<PlanPage> = {}): PlanPage {
  return { ...emptyPage('P'), rooms: [BATH_ROOM, HALL], furniture, ...extra };
}
/** Baignoire 1,70 × 0,75 m contre le mur du haut, à gauche. */
const tub: Furniture = { id: 'b', kind: 'bathtub', center: { x: 850, y: 375 }, w: 1700, h: 750, angle: 0 };
/** Douche 0,90 × 0,90 m dans le coin en bas à droite, dos contre le mur de droite (rotation 90°). */
const shower = (inlet?: Pt): Furniture => ({ id: 's', kind: 'shower', center: { x: 3550, y: 2550 }, w: 900, h: 900, angle: 90, ...(inlet ? { inlet } : {}) });

const at = (pg: PlanPage, x: number, y: number) => zoneAt(pg, { x, y })?.zone;

describe('volumes de salle de bain', () => {
  it('baignoire : 0/1 dans son contour, 2 jusqu’à 0,60 m, rien au-delà ; arrêtés aux murs de la pièce', () => {
    const pg = page([tub]);
    expect(at(pg, 800, 300)).toBe('0-1');
    expect(at(pg, 800, 1300)).toBe('2'); // 0,55 m sous la baignoire
    expect(at(pg, 800, 1400)).toBeUndefined(); // 0,65 m
    expect(at(pg, 2250, 300)).toBe('2'); // 0,55 m à droite
    expect(zoneAt(pg, { x: 4500, y: 300 })).toMatchObject({ room: { id: 'hall' }, hasFixtures: false }); // autre pièce
  });

  it('douche : 1,20 m autour de l’arrivée d’eau (supposée au milieu du dos), pas de volume 2', () => {
    const pg = page([shower()]);
    // Dos à droite (rotation 90°) : arrivée d'eau supposée en (4000, 2550)
    expect(zoneAt(pg, { x: 2900, y: 2550 })).toMatchObject({ zone: '0-1', assumed: true });
    expect(at(pg, 2700, 2550)).toBeUndefined(); // 1,30 m
    // Arrivée d'eau placée dans le coin bas droit : la zone suit
    const placed = page([shower({ x: 450, y: -450 })]);
    expect(zoneAt(placed, { x: 3000, y: 2900 })).toMatchObject({ zone: '0-1', assumed: false });
    expect(at(placed, 3000, 1600)).toBeUndefined();
  });

  it('paroi fixe de la cabine : le volume passe par l’ouverture et contourne la paroi', () => {
    // Paroi vitrée sur le côté gauche de la douche (x = 3100), du mur du bas jusqu'à y = 2100 : passage au-dessus
    const glass = { a: { x: 3100, y: 3000 }, b: { x: 3100, y: 2100 }, thickness: 30 };
    const open = page([shower()]);
    const walled = page([shower()], { walls: [glass] });
    // Juste derrière la paroi, en face de l'arrivée d'eau : dans le volume sans paroi, hors volume avec
    expect(at(open, 2950, 2700)).toBe('0-1');
    expect(at(walled, 2950, 2700)).toBeUndefined();
    // Par le passage (au-dessus de la paroi), à moins de 1,20 m en contournant : dans le volume
    expect(at(walled, 3050, 2000)).toBe('0-1');
  });

  it('dessin : cases des volumes dans la pièce seulement', () => {
    const d = volumePaths(page([tub]), BATH_ROOM);
    expect(d.v01).toMatch(/^M/);
    expect(d.v2).toMatch(/^M/);
    expect(volumePaths(page([tub]), HALL)).toEqual({ v01: '', v2: '' });
  });
});

describe('constats d’après les volumes du plan', () => {
  function placedProject(furniture: Furniture[], items: { n: ReturnType<typeof node>; at: Pt }[], room: Partial<Room> = {}) {
    const b = project(circuit('mcb', 16, 2.5, items.map((x) => x.n)));
    b.p.plan.pages = [{ ...page(furniture), rooms: [{ ...BATH_ROOM, ...room }, HALL], symbols: items.map((x) => ({ nodeId: x.n.id, pos: x.at, rotation: 0 })) }];
    return b.p;
  }

  it('prise en volume 2 de la baignoire : constat « volume 2 » ; prise loin de la baignoire : rien', () => {
    const near = node('socket');
    const far = node('socket');
    const p = placedProject([tub], [
      { n: near, at: { x: 800, y: 1300 } },
      { n: far, at: { x: 3800, y: 1500 } },
    ]);
    expect(placedZone(p.plan.pages, near.id)?.zone).toBe('2');
    const f = checkProject(p).filter((x) => x.ruleId === 'R-BATH-SOCKET');
    expect(f.map((x) => [x.nodeId, x.params?.variant, x.status, !!x.inferred])).toEqual([[near.id, 'v2', 'manualCheck', false]]);
  });

  it('point lumineux au plafond au-dessus de la douche : hauteur sous plafond de la pièce, supposée 2,40 m sinon', () => {
    const lamp = node('light');
    const assumed = checkProject(placedProject([shower({ x: 0, y: -450 })], [{ n: lamp, at: { x: 3550, y: 2550 } }])).find((x) => x.ruleId === 'R-BATH-IP');
    expect(assumed).toMatchObject({ params: { variant: 'ceiling01', h: 2.4 }, inferred: true });
    const measured = checkProject(placedProject([shower({ x: 0, y: -450 })], [{ n: lamp, at: { x: 3550, y: 2550 } }], { ceilingHeight: 2600 })).find((x) => x.ruleId === 'R-BATH-IP');
    expect(measured?.params).toMatchObject({ variant: 'ceiling01', h: 2.6 });
    expect(measured?.inferred).toBeUndefined();
  });

  it('hors des volumes d’une douche dont l’arrivée d’eau est supposée : constat « à confirmer » ; placée : rien', () => {
    const lamp = node('light', { lightType: 'wall' });
    const f = checkProject(placedProject([shower()], [{ n: lamp, at: { x: 1000, y: 1000 } }])).find((x) => x.ruleId === 'R-BATH-IP');
    expect(f).toMatchObject({ params: { variant: 'outAssumed' }, inferred: true });
    const ids = checkProject(placedProject([shower({ x: 0, y: -450 })], [{ n: lamp, at: { x: 1000, y: 1000 } }])).map((x) => x.ruleId);
    expect(ids).not.toContain('R-BATH-IP');
  });

  it('applique murale en volume 1 : constat « volume 0 ou 1 » ; arrivée d’eau supposée : à confirmer', () => {
    const wall = node('light', { lightType: 'wall' });
    const f = checkProject(placedProject([shower()], [{ n: wall, at: { x: 3550, y: 2000 } }])).find((x) => x.ruleId === 'R-BATH-IP');
    expect(f).toMatchObject({ params: { variant: 'v01' }, inferred: true });
  });

  it('matériel indiqué étanche en volume 0 ou 1 : l’indice IP ne suffit pas, à vérifier (7.1.5.2 a et c)', () => {
    const sw = node('switch', { splashProof: true });
    const f = checkProject(placedProject([shower({ x: 0, y: -450 })], [{ n: sw, at: { x: 3550, y: 2000 } }])).find((x) => x.ruleId === 'R-BATH-IP');
    expect(f).toMatchObject({ params: { variant: 'sp01' }, status: 'manualCheck', blocking: false });
    // En volume 2, l’étanchéité (IPX4) suffit : rien.
    const near = node('light', { lightType: 'wall', splashProof: true });
    const ids = checkProject(placedProject([tub], [{ n: near, at: { x: 800, y: 1300 } }])).map((x) => x.ruleId);
    expect(ids).not.toContain('R-BATH-IP');
  });

  it('partie existante d’avant le 1/3/2025 : les anciens volumes peuvent s’appliquer (7.1.1.2), mentionné ; neuf : non', () => {
    const wall = () => node('light', { lightType: 'wall' });
    const old = placedProject([shower({ x: 0, y: -450 })], [{ n: wall(), at: { x: 3550, y: 2000 } }]);
    old.meta.installationKind = 'existing';
    old.meta.installationDate = '2020-01-01';
    const f = checkProject(old).find((x) => x.ruleId === 'R-BATH-IP');
    expect(f).toMatchObject({ status: 'manualCheck', derogation: { reference: '7.1.1.2 ; 6.5.8.1, 3.2' } });
    const fresh = checkProject(placedProject([shower({ x: 0, y: -450 })], [{ n: wall(), at: { x: 3550, y: 2000 } }])).find((x) => x.ruleId === 'R-BATH-IP');
    expect(fresh?.derogation).toBeUndefined();
  });
});
