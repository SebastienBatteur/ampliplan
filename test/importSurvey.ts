/**
 * Aide des tests d'import (ADR-0010, décision 9 : un test par chemin) : un fichier dont les caractéristiques
 * électriques sont absentes donne un relevé sans valeur inventée. Pas de test ici (utilisé par test/import*.test.ts).
 */
import { expect } from 'vitest';
import { walk } from '../src/model/tree';
import type { Project } from '../src/model/types';

/** Copie profonde d'un objet JSON sans les clés données, à toutes les profondeurs. */
export function stripKeys<T>(value: T, keys: readonly string[]): T {
  const drop = new Set(keys);
  const rec = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(rec);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !drop.has(k)).map(([k, x]) => [k, rec(x)]));
    return v;
  };
  return rec(value) as T;
}

/** Propriétés qui décident d'un résultat de conformité, jamais posées par défaut dans un relevé importé. */
const PROTECTION = ['ratedCurrent', 'poles', 'curve', 'breakingCapacity', 'residualCurrent'] as const;
const CABLE = ['section', 'conductors', 'cableType'] as const;
const SOCKET = ['earth', 'childSafety'] as const;

/**
 * Relevé importé : installation existante, et aucune des propriétés ci-dessus sur les protections et les câbles (et
 * les prises si `sockets`), puisque le fichier ne les donne pas. Renvoie le nombre d'éléments vérifiés.
 */
export function expectNothingInvented(project: Project, opts: { sockets?: boolean } = {}): { protections: number; cables: number; sockets: number } {
  expect(project.meta.installationKind).toBe('existing');
  const count = { protections: 0, cables: 0, sockets: 0 };
  for (const { node } of walk(project.roots)) {
    const keys = node.kind === 'protection' ? PROTECTION : node.kind === 'cable' ? CABLE : node.kind === 'socket' && opts.sockets ? SOCKET : [];
    if (!keys.length) continue;
    count[node.kind === 'protection' ? 'protections' : node.kind === 'cable' ? 'cables' : 'sockets']++;
    for (const k of keys) expect(node.props[k], `${node.kind}.${k}`).toBeUndefined();
  }
  return count;
}
