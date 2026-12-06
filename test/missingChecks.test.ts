/**
 * Contrôles ajoutés après le relevé du 5/12 (projet « Dorothee-Xavier ») : erreurs qui n'étaient pas signalées.
 *  - éléments non raccordés (va-et-vient de la chambre) : ni numérotés ni contrôlés ;
 *  - « S.D BAINS » reconnu comme salle de bain ;
 *  - salle de bain : volume et degré IP à vérifier sur place (prise, point lumineux non étanche) ;
 *  - lave-linge et sèche-linge sous une prise simple.
 */
import { describe, expect, it } from 'vitest';
import { checkProject } from '../src/rules';
import { emptyPage } from '../src/model/tree';
import { WET_ROOM } from '../src/rules/be/rgie';
import { circuit, node, project } from './rule-cases/fixtures';

const ids = (p: ReturnType<typeof project>['p']) => checkProject(p).map((f) => f.ruleId);

describe('contrôles manquants', () => {
  it('noms de salle de bain abrégés reconnus, sans prendre d’autres pièces', () => {
    for (const s of ['S.D BAINS', 'S.D.B', 'SDB 1', 's.d.bain', 'S. de bain', 'S. de bains', 'Salle de bain']) expect(WET_ROOM.test(s), s).toBe(true);
    for (const s of ['Bureau', 'Salon', 'Chambre 2', 'Garage', 'Cuisine', 'Débarras', 'Sous-sol']) expect(WET_ROOM.test(s), s).toBe(false);
  });

  it('salle de bain « S.D BAINS » : prise et point lumineux non étanche à vérifier sur place, déduits du nom', () => {
    const socket = { ...node('socket'), location: 'S.D BAINS' };
    const lamp = { ...node('light'), location: 'S.D BAINS' };
    const sealed = { ...node('light', { splashProof: true }), location: 'S.D BAINS' };
    const f = checkProject(project(circuit('mcb', 16, 2.5, [socket, lamp, sealed])).p);
    const bath = f.filter((x) => x.ruleId === 'R-BATH-SOCKET' || x.ruleId === 'R-BATH-IP');
    expect(bath.map((x) => [x.ruleId, x.nodeId])).toEqual([
      ['R-BATH-SOCKET', socket.id],
      ['R-BATH-IP', lamp.id],
    ]);
    // À vérifier sur place (mesure), déduit du nom de la pièce
    for (const x of bath) expect([x.status, x.knowledge, x.inferred]).toEqual(['manualCheck', 'measureNeeded', true]);
  });

  it('éléments non raccordés : signalés une fois par groupe, avec le nombre d’éléments', () => {
    const b = project(circuit('mcb', 16, 2.5));
    const loose = node('switch', { switchType: 'twoWay' }, [node('switch', { switchType: 'twoWay' }, [node('light')])]);
    b.p.loose = [loose];
    const f = checkProject(b.p).filter((x) => x.ruleId === 'R-DOC-LOOSE');
    expect(f.map((x) => [x.nodeId, x.params?.n])).toEqual([[loose.id, 3]]);
  });

  it('lave-linge et sèche-linge sous une prise simple : signalé, jamais bloquant ; prise double : rien', () => {
    const two = () => [node('appliance', { applianceType: 'washer' }), node('appliance', { applianceType: 'dryer' })];
    const f = checkProject(project(circuit('mcb', 16, 2.5, [node('socket', {}, two())])).p).find((x) => x.ruleId === 'R-SOCKET-APPLIANCES');
    expect(f?.params).toMatchObject({ apps: 2, count: 1 });
    expect(f?.blocking).toBe(false);
    expect(ids(project(circuit('mcb', 16, 2.5, [node('socket', { count: 2 }, two())])).p)).not.toContain('R-SOCKET-APPLIANCES');
  });
  it('pièce tracée sur le plan : elle prime sur le nom (« S.D bain » posé dans le hall n’est pas signalé)', () => {
    const inHall = { ...node('switch'), location: 'S.D bain' };
    const inBath = node('light');
    const b = project(circuit('mcb', 10, 1.5, [inHall, inBath]));
    const square = (x: number) => [{ x, y: 0 }, { x: x + 1000, y: 0 }, { x: x + 1000, y: 1000 }, { x, y: 1000 }];
    b.p.plan.pages = [
      {
        ...emptyPage('P'),
        rooms: [
          { id: 'r1', name: 'Hall', polygon: square(0) },
          { id: 'r2', name: 'Salle de bain', polygon: square(2000) },
        ],
        symbols: [
          { nodeId: inHall.id, pos: { x: 500, y: 500 }, rotation: 0 },
          { nodeId: inBath.id, pos: { x: 2500, y: 500 }, rotation: 0 },
        ],
      },
    ];
    const bath = checkProject(b.p).filter((x) => x.ruleId === 'R-BATH-IP');
    expect(bath.map((x) => x.nodeId)).toEqual([inBath.id]);
  });
});
