import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { createNode, emptyProject, walk } from '../src/model/tree';
import type { ElNode, PlanPage, Project } from '../src/model/types';
import { equipRoomShape, type RoomInput } from '../src/plan/roomKit';
import { applyWiring, boardCircuits, itemInfo, planWiring, proposeWiring, realBoards, type Target } from '../src/plan/roomWiring';
import { rectPolygon } from '../src/plan/roomZone';

const t = (k: string, p?: Record<string, string | number>) => k + (p ? ' ' + JSON.stringify(p) : '');
const poly = rectPolygon({ x0: 100, y0: 100, x1: 3900, y1: 2900 });

function base(): Project {
  const p = emptyProject();
  p.meta.installationKind = 'new';
  const page: PlanPage = { ...p.plan.pages[0], walls: [], openings: [], symbols: [], furniture: [] };
  return { ...p, plan: { ...p.plan, pages: [page] } };
}
const mainBoard = (p: Project) => realBoards(p)[0];
const group30 = (p: Project) => [...walk(p.roots)].map((x) => x.node).find((x) => x.kind === 'board' && x.props.name === '30 mA')!;

/** Circuit (disjoncteur → câble → points) ajouté dans le groupe 30 mA du projet neuf. */
function addCircuit(p: Project, name: string, points: ElNode[], where: 'rcd30' | 'board' = 'rcd30'): ElNode {
  const cable = createNode('cable', { section: 2.5 });
  cable.children = points;
  const prot = createNode('protection', { device: 'mcb', ratedCurrent: 20, circuitName: name });
  prot.children = [cable];
  (where === 'rcd30' ? group30(p) : mainBoard(p)).children.push(prot);
  return prot;
}
const sockets = (k: number, room: string) => Array.from({ length: k }, () => Object.assign(createNode('socket', { count: 2 }), { location: room }));

function equip(p: Project, room: RoomInput) {
  const r = equipRoomShape(p, 0, room);
  return { project: r.project, items: r.added };
}

describe('raccordement des éléments d’une pièce', () => {
  it('classe les éléments : éclairage, prises, circuits dédiés (5.2.1.2), prises TV hors circuit', () => {
    const { items } = equip(base(), { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const info = Object.fromEntries(items.map((i) => [i.key, itemInfo(i)]));
    expect(info.lightSwitch).toMatchObject({ category: 'lighting', points: 1, needs30: true });
    expect(info.counter).toMatchObject({ category: 'sockets', points: 3 });
    expect(info['app.cooker']).toMatchObject({ category: 'dedicated', needs30: false, appliance: 'cooker' });
    expect(info['app.dishwasher']).toMatchObject({ category: 'dedicated', needs30: true });
    expect(info['app.hood']).toMatchObject({ category: 'sockets', points: 1 });
    const living = equip(base(), { name: 'Salon', type: 'living', polygon: poly }).items;
    expect(itemInfo(living.find((i) => i.key === 'other.tvOutlet')!).category).toBe('none');
  });

  it('cuisine d’un projet neuf : nouveaux circuits sous le 30 mA, cuisinière dans le tableau, sans constat RGIE sur ces points', () => {
    const { project, items } = equip(base(), { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    const targets = proposeWiring(project, board, items, { name: 'Cuisine', wet: false });
    expect(Object.values(targets).every((x) => x === 'new')).toBe(true);
    const plan = planWiring(project, board, items, targets, { name: 'Cuisine', wet: false }, t);
    const byCat = (c: string) => plan.newCircuits.filter((x) => x.category === c);
    expect(byCat('lighting')).toHaveLength(1);
    expect(byCat('sockets')).toHaveLength(1);
    expect(byCat('sockets')[0].points).toBe(5); // 3 prises doubles, frigo, hotte
    expect(byCat('dedicated').map((x) => x.nodes[0].kind)).toEqual(['appliance', 'socket']);
    // Valeurs : section minimale et calibre du tableau 4.11 ; rien pour un circuit dédié
    expect(byCat('lighting')[0]).toMatchObject({ section: 1.5, rated: 16 });
    expect(byCat('sockets')[0]).toMatchObject({ section: 2.5, rated: 20 });
    expect(byCat('dedicated')[0].section).toBeUndefined();
    expect(byCat('dedicated')[0].rated).toBeUndefined();
    expect(plan.newRcds).toBe(0);

    const out = applyWiring(project, plan);
    expect(out.loose).toHaveLength(0);
    const g = group30(out);
    expect(g.children.map((c) => c.props.circuitName)).toHaveLength(3); // éclairage, prises, lave-vaisselle
    const cooker = mainBoard(out).children.find((c) => c.kind === 'protection' && c.props.device === 'mcb')!;
    // Pôles selon le réseau (pas d'autre disjoncteur dans ce tableau), courbe et pouvoir de coupure par défaut ;
    // câble en cuivre, alternatif, 3 conducteurs ; calibre et section restent à choisir
    expect(cooker.props).toEqual({ device: 'mcb', circuitName: expect.stringContaining('cooker'), poles: '2P', curve: 'C', breakingCapacity: 3 });
    expect(cooker.children[0].props).toEqual({ material: 'Cu', current: 'ac', conductors: 3 });
    // Le projet neuf n'a pas d'autre circuit : aucun de ces constats ne doit apparaître
    const f = checkProject(out).filter((x) => ['R-SOCKET-MAX', 'R-DEDICATED-CIRCUIT', 'R-RCD30', 'R-RCD30-MAX'].includes(x.ruleId));
    expect(f).toEqual([]);
  });

  it('circuit de prises existant : de la pièce d’abord (8 points au plus), sinon un autre seulement si tout tient', () => {
    const p = base();
    const own = addCircuit(p, 'Prises cuisine', sockets(2, 'Cuisine'));
    const other = addCircuit(p, 'Prises salon', sockets(4, 'Salon'));
    const { project, items } = equip(p, { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    const tg = proposeWiring(project, board, items, { name: 'Cuisine', wet: false });
    // 2 + 3 (plan de travail) + 1 (hotte) + 1 (frigo) = 7 ≤ 8
    expect(tg.counter).toBe(`c:${own.id}`);
    expect(tg['app.hood']).toBe(`c:${own.id}`);
    expect(tg['app.fridge']).toBe(`c:${own.id}`);
    expect(tg['app.cooker']).toBe('new');
    expect(Object.values(tg)).not.toContain(`c:${other.id}`);
    const plan = planWiring(project, board, items, tg, { name: 'Cuisine', wet: false }, t);
    expect(plan.loads.find((l) => l.id === own.id)).toMatchObject({ before: 2, after: 7, max: 8 });
    const out = applyWiring(project, plan);
    const c = boardCircuits(out, board).find((x) => x.id === own.id)!;
    expect(c.points).toBe(7);
  });

  it('pas de place : nouveau circuit ; une autre pièce seulement si tout le reste y tient ; jamais pour un local humide', () => {
    const p = base();
    addCircuit(p, 'Prises salon', sockets(7, 'Salon'));
    const roomy = addCircuit(p, 'Prises hall', sockets(1, 'Hall'));
    const { project, items } = equip(p, { name: 'Chambre 1', type: 'bedroom', polygon: poly });
    const board = mainBoard(project).id;
    const tg = proposeWiring(project, board, items, { name: 'Chambre 1', wet: false });
    expect(tg.bedside).toBe(`c:${roomy.id}`);
    expect(tg.socket).toBe(`c:${roomy.id}`);
    const sdb = equip(p, { name: 'SDB', type: 'bathroom', polygon: poly });
    const tg2 = proposeWiring(sdb.project, board, sdb.items, { name: 'SDB', wet: true });
    expect(tg2.socketMirror).toBe('new');
  });

  it('éclairage : circuit d’éclairage existant sous 30 mA (aucune limite de points)', () => {
    const p = base();
    const sw = createNode('switch');
    sw.children = Array.from({ length: 12 }, () => createNode('light'));
    const lit = addCircuit(p, 'Éclairage', [sw]);
    const { project, items } = equip(p, { name: 'Chambre 2', type: 'bedroom', polygon: poly });
    const tg = proposeWiring(project, mainBoard(project).id, items, { name: 'Chambre 2', wet: false });
    expect(tg.lightSwitch).toBe(`c:${lit.id}`);
  });

  it('30 mA plein (8 circuits, 4.2.4.3 b) : nouveau différentiel 30 mA type A, intensité et pôles des autres 30 mA', () => {
    const p = base();
    for (let i = 0; i < 8; i++) addCircuit(p, 'C' + i, sockets(8, 'Ailleurs'));
    const { project, items } = equip(p, { name: 'Bureau', type: 'office', polygon: poly });
    const board = mainBoard(project).id;
    const plan = planWiring(project, board, items, proposeWiring(project, board, items, { name: 'Bureau', wet: false }), { name: 'Bureau', wet: false }, t);
    expect(plan.newRcds).toBe(1);
    expect(plan.warnings).toContainEqual({ code: 'newRcd', count: 1 });
    expect(plan.warnings).toContainEqual({ code: 'loose', count: 1 }); // prise de données
    const out = applyWiring(project, plan);
    const rcd = mainBoard(out).children.filter((c) => c.kind === 'protection' && c.props.device === 'rcd').at(-1)!;
    expect(rcd.props).toEqual({ device: 'rcd', residualCurrent: 30, rcdType: 'A', ratedCurrent: 40, poles: '2P' });
    expect(rcd.children[0].children.length).toBe(2); // éclairage, prises
  });

  it('choix de l’utilisateur : avertissements (circuit dédié partagé, 8 socles dépassés, pas de 30 mA)', () => {
    const p = base();
    const full = addCircuit(p, 'Prises', sockets(7, 'Cuisine'));
    const no30 = addCircuit(p, 'Sans 30 mA', sockets(1, 'Cave'), 'board');
    const { project, items } = equip(p, { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    const tg: Record<string, Target> = { ...proposeWiring(project, board, items, { name: 'Cuisine', wet: false }), 'app.dishwasher': `c:${full.id}`, counter: `c:${full.id}`, 'app.fridge': `c:${no30.id}` };
    const plan = planWiring(project, board, items, tg, { name: 'Cuisine', wet: false }, t);
    expect(plan.warnings).toContainEqual({ code: 'dedicated', item: 'app.dishwasher', circuit: full.id });
    expect(plan.warnings).toContainEqual({ code: 'socketMax', circuit: full.id, count: 12 });
    expect(plan.warnings).toContainEqual({ code: 'rcd30', item: 'app.fridge', circuit: no30.id });
    // Le contrôle RGIE relève les mêmes points une fois appliqué
    const rules = new Set(checkProject(applyWiring(project, plan)).map((f) => f.ruleId + '@' + f.nodeId));
    expect(rules.has('R-SOCKET-MAX@' + full.id)).toBe(true);
    expect(rules.has('R-RCD30@' + no30.id)).toBe(true);
    expect([...rules].some((r) => r.startsWith('R-DEDICATED-CIRCUIT@'))).toBe(true);
  });

  it('installation existante ou sans tableau : rien de raccordé par défaut', () => {
    const { project, items } = equip(base(), { name: 'Salon', type: 'living', polygon: poly });
    const tg = proposeWiring(project, mainBoard(project).id, items, { name: 'Salon', wet: false, existing: true });
    expect(Object.values(tg).every((x) => x === 'loose')).toBe(true);
    expect(Object.values(proposeWiring(project, null, items, { name: 'Salon', wet: false })).every((x) => x === 'loose')).toBe(true);
    const plan = planWiring(project, mainBoard(project).id, items, tg, { name: 'Salon', wet: false }, t);
    expect(applyWiring(project, plan)).toBe(project);
  });
});

describe('raccordement : points relevés à la revue', () => {
  it('un disjoncteur différentiel 30 mA (RCBO) ne reçoit jamais de nouveau circuit', () => {
    const p = base();
    // Le groupe 30 mA du projet neuf est plein ; seul un RCBO 30 mA reste dans le tableau
    for (let i = 0; i < 8; i++) addCircuit(p, 'C' + i, sockets(1, 'Ailleurs'));
    const rcbo = createNode('protection', { device: 'rcbo', residualCurrent: 30, ratedCurrent: 16 });
    rcbo.children = [createNode('cable')];
    mainBoard(p).children.push(rcbo);
    const { project, items } = equip(p, { name: 'Bureau', type: 'office', polygon: poly });
    const board = mainBoard(project).id;
    const plan = planWiring(project, board, items, proposeWiring(project, board, items, { name: 'Bureau', wet: false }), { name: 'Bureau', wet: false }, t);
    expect(plan.newCircuits.every((c) => !c.needs30 || c.parent === undefined || !('rcd' in c.parent) || c.parent.rcd !== rcbo.id)).toBe(true);
    expect(plan.newRcds).toBe(1);
  });

  it('sous-tableau alimenté sous un 30 mA : ses circuits comptent pour ce 30 mA (4.2.4.3 b)', () => {
    const p = base();
    // Sous-tableau dans le groupe 30 mA, avec 7 circuits au-dessus : un seul circuit de plus possible
    for (let i = 0; i < 7; i++) addCircuit(p, 'C' + i, sockets(1, 'Ailleurs'));
    const feed = createNode('protection', { device: 'mcb', ratedCurrent: 20 });
    const cable = createNode('cable');
    const sub = createNode('board', { name: 'Garage' });
    cable.children = [sub];
    feed.children = [cable];
    group30(p).children.push(feed);
    const boards = realBoards(p);
    expect(boards.map((b) => b.id)).toContain(sub.id);
    const { project, items } = equip(p, { name: 'Garage', type: 'garage', polygon: poly });
    const plan = planWiring(project, sub.id, items, proposeWiring(project, sub.id, items, { name: 'Garage', wet: false }), { name: 'Garage', wet: false }, t);
    expect(plan.newCircuits.length).toBeGreaterThan(1);
    expect(plan.warnings.some((w) => w.code === 'rcd30Max')).toBe(true);
  });

  it('local humide : un circuit d’une autre pièce du même nom n’est pas repris', () => {
    const p = base();
    const other = addCircuit(p, 'Prises SDB', sockets(1, 'SDB'));
    const { project, items } = equip(p, { name: 'SDB', type: 'bathroom', polygon: poly });
    const page = project.plan.pages[0];
    const tg = proposeWiring(project, mainBoard(project).id, items, { name: 'SDB', wet: true, page, polygon: poly });
    expect(Object.values(tg)).not.toContain(`c:${other.id}`);
    // Point posé dans le contour : même pièce, repris
    const sock = other.children[0].children[0];
    const page2: PlanPage = { ...page, symbols: [...page.symbols, { id: 's-x', nodeId: sock.id, pos: { x: 2000, y: 1500 }, rotation: 0 } as PlanPage['symbols'][number]] };
    const tg2 = proposeWiring(project, mainBoard(project).id, items, { name: 'SDB', wet: true, page: page2, polygon: poly });
    expect(Object.values(tg2)).toContain(`c:${other.id}`);
    // Un autre point du même circuit posé sur une autre page (autre « SDB ») : plus repris
    const sock2 = sockets(1, 'SDB')[0];
    other.children[0].children.push(sock2);
    const page3: PlanPage = { ...page, id: 'etage', symbols: [{ id: 's-y', nodeId: sock2.id, pos: { x: 2000, y: 1500 }, rotation: 0 } as PlanPage['symbols'][number]] };
    const two: Project = { ...project, plan: { ...project.plan, pages: [page2, page3] } };
    const tg3 = proposeWiring(two, mainBoard(two).id, items, { name: 'SDB', wet: true, page: page2, polygon: poly });
    expect(Object.values(tg3)).not.toContain(`c:${other.id}`);
  });

  it('élément placé sur un circuit dédié existant : avertissement', () => {
    const p = base();
    const ded = addCircuit(p, 'Lave-linge', [createNode('appliance', { applianceType: 'washingMachine' })]);
    const { project, items } = equip(p, { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    expect(boardCircuits(project, board).find((c) => c.id === ded.id)!.kind).toBe('dedicated');
    const tg: Record<string, Target> = { ...proposeWiring(project, board, items, { name: 'Cuisine', wet: false }), counter: `c:${ded.id}` };
    const plan = planWiring(project, board, items, tg, { name: 'Cuisine', wet: false }, t);
    expect(plan.warnings).toContainEqual({ code: 'intoDedicated', item: 'counter', circuit: ded.id });
  });

  it('nouveau circuit sans socle (hotte seule) : 1,5 mm² et pas de limite de 8', () => {
    const { project, items } = equip(base(), { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    const only = items.filter((i) => i.key === 'app.hood');
    const plan = planWiring(project, board, only, { 'app.hood': 'new' }, { name: 'Cuisine', wet: false }, t);
    expect(plan.newCircuits[0]).toMatchObject({ category: 'sockets', section: 1.5, rated: 16 });
    expect(plan.loads[0].max).toBeUndefined();
  });

  it('chute de tension : un circuit existant qui dépasserait sa limite n’est pas proposé, le dépassement est signalé', () => {
    const p = base();
    // Tableau posé loin de la pièce (≈ 60 m) : l'éclairage existant (1,5 mm², 16 A) dépasserait 3 %
    p.plan.pages[0].symbols.push({ nodeId: mainBoard(p).id, pos: { x: 60000, y: 1500 }, rotation: 0 });
    const sw = createNode('switch');
    sw.children = [createNode('light')];
    const lit = addCircuit(p, 'Éclairage', [sw]);
    lit.props.ratedCurrent = 16;
    lit.children[0].props.section = 1.5;
    const { project, items } = equip(p, { name: 'Chambre 2', type: 'bedroom', polygon: poly });
    const board = mainBoard(project).id;
    const ctx = { name: 'Chambre 2', wet: false };
    const tg = proposeWiring(project, board, items, ctx);
    expect(tg.lightSwitch).toBe('new');
    const plan = planWiring(project, board, items, tg, ctx, t);
    const light = plan.loads.find((l) => l.isNew && l.name.includes('lighting'))!;
    expect(light.drop).toBeGreaterThan(3);
    expect(light.dropLimit).toBe(3);
    expect(plan.warnings).toContainEqual(expect.objectContaining({ code: 'vdrop', id: light.id, limit: 3 }));
    // Tableau tout près : le circuit existant reste proposé
    const near = base();
    near.plan.pages[0].symbols.push({ nodeId: mainBoard(near).id, pos: { x: 200, y: 200 }, rotation: 0 });
    const lit2 = addCircuit(near, 'Éclairage', [createNode('switch')]);
    lit2.children[0].children[0].children = [createNode('light')];
    const r = equip(near, { name: 'Chambre 2', type: 'bedroom', polygon: poly });
    expect(proposeWiring(r.project, mainBoard(r.project).id, r.items, ctx).lightSwitch).toBe(`c:${lit2.id}`);
  });

  it('disjoncteur resté vide du même nom : réutilisé au lieu d’un doublon', () => {
    const p = base();
    const { project, items } = equip(p, { name: 'Cuisine', type: 'kitchen', polygon: poly });
    const board = mainBoard(project).id;
    const ctx = { name: 'Cuisine', wet: false };
    const first = planWiring(project, board, items, proposeWiring(project, board, items, ctx), ctx, t);
    const dish = first.newCircuits.find((c) => [...walk(c.nodes)].some((x) => x.node.props.applianceType === 'dishwasher'))!;
    // Le même nom sur un disjoncteur vide sous le 30 mA
    const empty = addCircuit(project, dish.name, []);
    const plan = planWiring(project, board, items, proposeWiring(project, board, items, ctx), ctx, t);
    expect(plan.newCircuits.some((c) => c.name === dish.name)).toBe(false);
    expect(plan.moves).toContainEqual(expect.objectContaining({ to: empty.id }));
    expect(plan.loads).toContainEqual(expect.objectContaining({ id: empty.id, reused: true }));
    const out = applyWiring(project, plan);
    const all = [...walk(out.roots)].map((x) => x.node);
    expect(all.filter((n) => n.props.circuitName === dish.name)).toHaveLength(1);
    expect(all.find((n) => n.id === empty.id)!.children[0].children.length).toBeGreaterThan(0);
  });
});
