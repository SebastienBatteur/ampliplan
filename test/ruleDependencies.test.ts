/**
 * Contrôle de cohérence (CI) des dépendances déclarées des règles (src/regulations/be/dependencies.ts) :
 *  1. chaque règle du catalogue a ses dépendances, et réciproquement ;
 *  2. lecture du code : toute propriété d'élément lue par le moteur (règles, calculs, aides de l'arbre) est une propriété
 *     réglementaire (REGULATORY_PROPS, déduite des dépendances), un indice textuel déclaré, ou figure dans la courte liste
 *     des propriétés sans effet sur le contrôle (avec la raison) ;
 *  3. essai sur les cas fonctionnels (test/rule-cases) : retirer une propriété d'un élément ne peut changer un constat
 *     (présence ou statut) que si cette propriété est déclarée pour cette règle, à la place de l'élément par rapport au
 *     constat (élément, amont, aval, même circuit, tout l'arbre). Une dépendance oubliée fait échouer ce test.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BE_DEPENDENCIES, PART } from '../src/regulations/be/dependencies';
import { BE_RULES } from '../src/rules/be/catalog';
import { REGULATORY_PROPS } from '../src/assist/unconfirmed';
import { checkProject } from '../src/rules';
import { isSeries } from '../src/model/tree';
import type { ElNode, Project } from '../src/model/types';
import { CASES as G1 } from './rule-cases/g1';
import { CASES as G2 } from './rule-cases/g2';
import { CASES as G3 } from './rule-cases/g3';
import { CASES as G4 } from './rule-cases/g4';

const ALL_CASES = [...G1, ...G2, ...G3, ...G4];

/** Propriétés lues par du code du moteur sans effet sur un constat (raison). */
const NO_EFFECT: Record<string, string> = {
  fixedLetter: 'lettre imposée d’un circuit (numérotation du schéma, src/model/tree.ts)',
};

const HINTS = new Set(Object.values(BE_DEPENDENCIES).flatMap((x) => x.hints));

describe('dépendances des règles : registre', () => {
  it('chaque règle du catalogue a ses dépendances déclarées, et réciproquement', () => {
    expect(Object.keys(BE_DEPENDENCIES).sort()).toEqual(Object.keys(BE_RULES).sort());
  });

  it('les propriétés réglementaires viennent des dépendances (aucune liste à part)', () => {
    for (const x of Object.values(BE_DEPENDENCIES)) for (const k of [...x.node, ...x.upstream, ...x.downstream, ...x.circuit, ...x.tree]) expect(REGULATORY_PROPS.has(k), k).toBe(true);
    for (const k of PART) expect(REGULATORY_PROPS.has(k)).toBe(true);
  });
});

describe('dépendances des règles : lecture du code du moteur', () => {
  const files = [
    ...readdirSync('src/rules').filter((f) => f.endsWith('.ts')).map((f) => join('src/rules', f)),
    ...readdirSync('src/rules/be').filter((f) => f.endsWith('.ts')).map((f) => join('src/rules/be', f)),
    'src/calc/electrical.ts',
    'src/model/tree.ts',
  ];
  const read = new Map<string, string>();
  for (const f of files)
    for (const m of readFileSync(f, 'utf8').matchAll(/props\??\.([a-zA-Z][a-zA-Z0-9]*)/g)) if (!read.has(m[1])) read.set(m[1], f);

  it('trouve les propriétés lues (garde-fou du motif)', () => {
    expect(read.has('ratedCurrent')).toBe(true);
    expect(read.has('socketKind')).toBe(true);
  });

  it.each([...read].map(([k, f]) => [k, f]))('propriété « %s » (%s) : suivie ou sans effet déclaré', (k) => {
    expect(REGULATORY_PROPS.has(k) || HINTS.has(k) || k in NO_EFFECT, `${k} lue par le moteur mais absente des dépendances`).toBe(true);
  });
});

/** Place de `at` par rapport à l'élément d'un constat (même définition que src/assist/unconfirmed.ts). */
function relation(p: Project, at: string, nodeId: string | undefined): 'node' | 'upstream' | 'downstream' | 'circuit' | 'tree' {
  const parent = new Map<string, ElNode | undefined>();
  const byId = new Map<string, ElNode>();
  const rec = (l: ElNode[], up: ElNode | undefined) => l.forEach((n) => (parent.set(n.id, up), byId.set(n.id, n), rec(n.children, n)));
  rec(p.roots, undefined);
  const anc = (a: string, of: string) => {
    for (let x = parent.get(of); x; x = parent.get(x.id)) if (x.id === a) return true;
    return false;
  };
  if (!nodeId) return 'downstream';
  if (at === nodeId) return 'node';
  if (anc(at, nodeId)) return 'upstream';
  if (anc(nodeId, at)) return 'downstream';
  let c: ElNode | undefined = byId.get(nodeId);
  while (c && !(c.kind === 'protection' && !isSeries(c))) c = parent.get(c.id);
  return c && anc(c.id, at) ? 'circuit' : 'tree';
}

const key = (f: { ruleId: string; nodeId?: string }) => f.ruleId + '|' + (f.nodeId ?? '');
const statuses = (p: Project) => new Map(checkProject(p).map((f) => [key(f), String(f.status)]));

describe('dépendances des règles : essai sur les cas fonctionnels', () => {
  it('retirer une propriété ne change un constat que si elle est déclarée pour sa règle', () => {
    const missing = new Map<string, string>();
    for (const c of ALL_CASES) {
      if (c.notModelled) continue;
      const p = c.build();
      if (p.meta.ruleset && p.meta.ruleset !== 'BE-RGIE') continue;
      const base = statuses(p);
      const nodes: ElNode[] = [];
      const rec = (l: ElNode[]) => l.forEach((n) => (nodes.push(n), rec(n.children)));
      rec(p.roots);
      for (const x of nodes)
        for (const k of Object.keys(x.props)) {
          const q = structuredClone(p);
          const hit: ElNode[] = [];
          const find = (l: ElNode[]) => l.forEach((n) => (n.id === x.id ? hit.push(n) : find(n.children)));
          find(q.roots);
          delete hit[0].props[k];
          const after = statuses(q);
          for (const kk of new Set([...base.keys(), ...after.keys()])) {
            if (base.get(kk) === after.get(kk)) continue;
            const [ruleId, nodeId] = kk.split('|');
            const deps = BE_DEPENDENCIES[ruleId];
            if (!deps) continue; // signalements de l'assistant (aucun ici : pas de dossier de preuves)
            const r = relation(p, x.id, nodeId || undefined);
            const declared = new Set([...deps[r], ...deps.tree, ...deps.hints, ...(r === 'node' || r === 'upstream' ? PART : [])]);
            if (!declared.has(k)) missing.set(`${ruleId} ← ${r}.${k}`, c.title);
          }
        }
    }
    expect([...missing].map(([m, t]) => `${m}  (cas : ${t})`)).toEqual([]);
  }, 300_000);
});
