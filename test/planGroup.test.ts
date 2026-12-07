/** Sélection multiple sur le plan : cadre, déplacement, rotation, suppression, copie du groupe. */
import { describe, expect, it } from 'vitest';
import { emptyProject, findNode, walk } from '../src/model/tree';
import type { ElNode, PlanPage, Project } from '../src/model/types';
import { copyGroup, deleteGroup, groupWalls, pasteGroup, picksInFrame, rotateGroup, setGroupWallThickness, togglePick, translateGroup, unplaceGroup, validPicks, type PlanPick } from '../src/plan/planGroup';

function base(): Project {
  const p = emptyProject();
  const s1: ElNode = { id: 's1', kind: 'socket', props: { count: 1 }, children: [] };
  const s2: ElNode = { id: 's2', kind: 'socket', props: { count: 1 }, children: [] };
  const cable: ElNode = { id: 'c1', kind: 'cable', props: {}, children: [s1, s2] };
  const page: PlanPage = {
    ...p.plan.pages[0],
    walls: [
      { a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, thickness: 200 },
      { a: { x: 4000, y: 0 }, b: { x: 4000, y: 3000 }, thickness: 200 },
    ],
    openings: [{ kind: 'door', a: { x: 1000, y: 0 }, b: { x: 1900, y: 0 } }],
    labels: [{ id: 'l1', text: 'Salon', pos: { x: 2000, y: 1500 } }],
    furniture: [{ id: 'f1', kind: 'sofa', center: { x: 1000, y: 1000 }, w: 2000, h: 900, angle: 0 }],
    symbols: [
      { nodeId: 's1', pos: { x: 500, y: 100 }, rotation: 0 },
      { nodeId: 's2', pos: { x: 3000, y: 2500 }, rotation: 90 },
    ],
  } as PlanPage;
  return { ...p, loose: [cable], plan: { ...p.plan, pages: [page] } };
}
const pg = (p: Project) => p.plan.pages[0];

describe('sélection multiple du plan', () => {
  it('Ctrl + clic ajoute puis retire', () => {
    let l: PlanPick[] = [];
    l = togglePick(l, { node: 's1' });
    l = togglePick(l, { type: 'wall', index: 0 });
    expect(l).toHaveLength(2);
    l = togglePick(l, { node: 's1' });
    expect(l).toEqual([{ type: 'wall', index: 0 }]);
  });

  it('cadre : seuls les éléments entièrement dedans, sans pièce ni fond de plan', () => {
    const picks = picksInFrame(pg(base()), { x: -100, y: -100 }, { x: 2500, y: 1600 });
    expect(picks).toContainEqual({ node: 's1' });
    expect(picks).toContainEqual({ type: 'opening', index: 0 });
    expect(picks).toContainEqual({ type: 'label', index: 0 });
    expect(picks).toContainEqual({ type: 'furniture', index: 0 });
    expect(picks).not.toContainEqual({ node: 's2' });
    expect(picks).not.toContainEqual({ type: 'wall', index: 0 }); // extrémité b hors du cadre
  });

  it('déplacer : tout le groupe suit, un mur raccordé garde son raccord, la porte suit son mur', () => {
    const page = pg(base());
    const next = translateGroup(page, [{ node: 's1' }, { type: 'wall', index: 0 }, { type: 'furniture', index: 0 }], { x: 0, y: 500 });
    expect(next.symbols[0].pos).toEqual({ x: 500, y: 600 });
    expect(next.symbols[1].pos).toEqual({ x: 3000, y: 2500 });
    expect(next.walls[0]).toMatchObject({ a: { x: 0, y: 500 }, b: { x: 4000, y: 500 } });
    expect(next.walls[1].a).toEqual({ x: 4000, y: 500 });
    expect(next.walls[1].b).toEqual({ x: 4000, y: 3000 });
    expect(next.openings[0]).toMatchObject({ a: { x: 1000, y: 500 }, b: { x: 1900, y: 500 } });
    expect(next.furniture![0].center).toEqual({ x: 1000, y: 1500 });
  });

  it('une porte du groupe dont le mur reste en place glisse le long du mur', () => {
    const next = translateGroup(pg(base()), [{ type: 'opening', index: 0 }, { node: 's1' }], { x: 1000, y: 700 });
    expect(next.openings[0].a.y).toBe(0);
    expect(next.openings[0].b.y).toBe(0);
    expect((next.openings[0].a.x + next.openings[0].b.x) / 2).toBe(2450);
  });

  it('tourner de 90° autour du centre du groupe : positions, orientation des symboles et des meubles', () => {
    const page = pg(base());
    const picks: PlanPick[] = [{ node: 's1' }, { node: 's2' }, { type: 'furniture', index: 0 }];
    const next = rotateGroup(page, picks, 90);
    // Centre : (1750, 1300) ; (500,100) → (2950, 50)
    expect(next.symbols[0].pos).toEqual({ x: 2950, y: 50 });
    expect(next.symbols[0].rotation).toBe(90);
    expect(next.symbols[1].rotation).toBe(180);
    expect(next.furniture![0].angle).toBe(90);
    // Quatre quarts de tour : retour au départ
    let back = next;
    for (let i = 0; i < 3; i++) back = rotateGroup(back, picks, 90);
    expect(back.symbols.map((s) => s.pos)).toEqual(page.symbols.map((s) => s.pos));
  });

  it('supprimer : éléments de dessin effacés et éléments de l’installation retirés, en une fois', () => {
    const p = base();
    const next = deleteGroup(p, 0, [{ node: 's1' }, { type: 'wall', index: 1 }, { type: 'label', index: 0 }]);
    expect(findNode(next.loose, 's1')).toBeFalsy();
    expect(findNode(next.loose, 's2')).toBeTruthy();
    expect(pg(next).walls).toHaveLength(1);
    expect(pg(next).labels).toHaveLength(0);
    expect(pg(next).symbols.map((s) => s.nodeId)).toEqual(['s2']);
  });

  it('retirer du plan : symboles enlevés, éléments gardés dans l’installation', () => {
    const page = unplaceGroup(pg(base()), [{ node: 's1' }, { type: 'wall', index: 0 }]);
    expect(page.symbols.map((s) => s.nodeId)).toEqual(['s2']);
    expect(page.walls).toHaveLength(2);
  });

  it('copier puis coller : nouvelles copies autour du point choisi, sélectionnées', () => {
    const p = base();
    const c = copyGroup(p, 0, [{ node: 's1' }, { node: 's2' }, { type: 'label', index: 0 }])!;
    expect(c.parts).toHaveLength(3);
    const r = pasteGroup(p, 0, c, { x: c.anchor.x + 10000, y: c.anchor.y });
    expect(r.picks).toHaveLength(3);
    const ids = [...walk(r.project.loose)].map((x) => x.node.id);
    expect(ids.filter((id) => id !== 's1' && id !== 's2' && id !== 'c1')).toHaveLength(2);
    expect(pg(r.project).labels[1].pos).toEqual({ x: 12000, y: 1500 });
    expect(validPicks(pg(r.project), r.picks)).toHaveLength(3);
  });

  it('un élément copié avec son parent n’est pas copié deux fois', () => {
    const p = base();
    const sw: ElNode = { id: 'k1', kind: 'switch', props: {}, children: [{ id: 'L1', kind: 'light', props: {}, children: [] }] };
    p.loose.push(sw);
    pg(p).symbols.push({ nodeId: 'k1', pos: { x: 100, y: 100 }, rotation: 0 }, { nodeId: 'L1', pos: { x: 900, y: 900 }, rotation: 0 });
    const c = copyGroup(p, 0, [{ node: 'L1' }, { node: 'k1' }])!;
    expect(c.parts).toHaveLength(1);
  });
});

describe('épaisseur des murs sélectionnés', () => {
  it('une valeur pour tous les murs du groupe ; les autres murs et éléments ne changent pas', () => {
    const page: PlanPage = {
      ...emptyProject().plan.pages[0],
      walls: [
        { a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, thickness: 200 },
        { a: { x: 4000, y: 0 }, b: { x: 4000, y: 3000 }, thickness: 100 },
        { a: { x: 0, y: 3000 }, b: { x: 4000, y: 3000 }, thickness: 300 },
      ],
    } as PlanPage;
    const picks: PlanPick[] = [{ type: 'wall', index: 0 }, { node: 's1' }, { type: 'wall', index: 1 }];
    expect(groupWalls(picks)).toEqual([0, 1]);
    const next = setGroupWallThickness(page, picks, 150);
    expect(next.walls.map((w) => w.thickness)).toEqual([150, 150, 300]);
    expect(setGroupWallThickness(page, [{ node: 's1' }], 150)).toBe(page);
  });
});
