/**
 * Liaisons à tracer sur le plan quand un élément est sélectionné : entre chaque élément posé de sa chaîne (amont et
 * aval, voir chainIds) et le plus proche de ses parents posé sur la même page. Ex. va-et-vient : 1er interrupteur →
 * 2e interrupteur → lampe. Les éléments sans symbole (circuit, câble) sont sautés. Pas de trait depuis le tableau
 * (ni le compteur) : tous les circuits en partent, les traits couvriraient le plan.
 */
import { ancestors } from '../model/tree';
import type { ElNode, PlanPage } from '../model/types';

/** Départ des circuits : pas de trait vers ce qu'ils alimentent. */
const SOURCES = new Set<string>(['board', 'meter', 'origin']);

export function chainLinks(nodes: ElNode[], page: PlanPage, chain: Set<string>): { from: string; to: string }[] {
  if (chain.size < 2) return [];
  const placed = new Set(page.symbols.map((s) => s.nodeId));
  const out: { from: string; to: string }[] = [];
  for (const id of chain) {
    if (!placed.has(id)) continue;
    const up = [...ancestors(nodes, id)].reverse().find((a) => placed.has(a.id));
    if (up && chain.has(up.id) && !SOURCES.has(up.kind)) out.push({ from: up.id, to: id });
  }
  return out;
}
