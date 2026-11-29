/**
 * Corrections en un clic des constats du contrôle (bouton « corriger ») : seulement quand la correction est sans
 * ambiguïté et découle du constat lui-même (valeur maximale admise, propriété manquante, regroupement sous un 30 mA
 * existant). Chaque correction est décrite par des modifications (`changes`, données) et appliquée par
 * `applyChanges`, fonction pure du projet.
 *
 * En conception, la correction est appliquée directement par `applyProject` (« Annuler » la défait). Sur une partie
 * relevée, elle ne modifie jamais l'état relevé : elle devient une correction proposée (ADR-0010, décision 3 ;
 * src/assist/corrections.ts), appliquée seulement quand l'exécution des travaux est confirmée.
 */
import { CIRCUITS_PER_RCD30_MAX, RCD_HIGH_SENSITIVITY } from '../regulations/be/values';
import type { ElNode, Project, PropValue } from '../model/types';
import type { CorrectionChange } from '../assist/evidence';
import { createNode, walk } from '../model/tree';
import { maxProtectionFor } from './be/rgie';
import type { Finding } from './types';

export interface Fix {
  /** Clé de traduction du libellé du bouton (« fix.… »). */
  label: string;
  params?: Record<string, string | number>;
  /** Modifications de l'arbre (enregistrées telles quelles dans une correction proposée). */
  changes: CorrectionChange[];
  apply: (p: Project) => Project;
}

/** Nœud et ses ancêtres (du plus haut au parent), dans un projet. */
function locate(p: Project, id: string): { node: ElNode; chain: ElNode[] } | undefined {
  const rec = (nodes: ElNode[], chain: ElNode[]): { node: ElNode; chain: ElNode[] } | undefined => {
    for (const n of nodes) {
      if (n.id === id) return { node: n, chain };
      const r = rec(n.children, [...chain, n]);
      if (r) return r;
    }
    return undefined;
  };
  return rec(p.roots, []);
}

const isRcd30 = (n: ElNode) => n.kind === 'protection' && Number(n.props.residualCurrent) > 0 && Number(n.props.residualCurrent) <= RCD_HIGH_SENSITIVITY.value;
const OVERCURRENT = new Set(['mcb', 'rcbo', 'fuse']);
const isCircuitProt = (n: ElNode) => n.kind === 'protection' && OVERCURRENT.has(String(n.props.device ?? 'mcb'));

/** Circuits terminaux sous un différentiel (disjoncteurs qui alimentent un câble). */
const circuitsUnder = (rcd: ElNode) => [...walk(rcd.children)].filter(({ node }) => isCircuitProt(node) && node.children.some((c) => c.kind === 'cable')).length;

/** Endroit où ranger un circuit sous ce différentiel : son groupe (tableau « 30 mA ») s'il en a un, sinon lui-même. */
const groupOf = (rcd: ElNode) => rcd.children.find((c) => c.kind === 'board') ?? rcd;

/**
 * Valeurs d'un élément ajouté par une correction que la correction exige (revue du 29/11/2026, point 3) : pour le
 * nouveau différentiel, être un différentiel de 30 mA. Le reste (calibre, type, pôles, nom du groupe) est un choix de
 * l'outil, à vérifier sur le matériel posé.
 */
export function requiredOnNew(node: ElNode): string[] {
  return isRcd30(node) ? ['device', 'residualCurrent'] : [];
}

/**
 * Applique des modifications à une copie du projet (élément disparu : modification ignorée). Un circuit à ranger
 * sous un différentiel qui n'existe plus est rangé sous un nouveau 30 mA du tableau.
 */
export function applyChanges(p: Project, changes: CorrectionChange[]): Project {
  const q = structuredClone(p);
  for (const c of changes) {
    if (c.op === 'set') {
      const hit = locate(q, c.nodeId);
      if (hit) hit.node.props[c.prop] = c.value;
      continue;
    }
    const me = locate(q, c.nodeId);
    const b = locate(q, c.boardId)?.node;
    const parent = me?.chain.at(-1);
    if (!me || !b || !parent) continue;
    parent.children = parent.children.filter((x) => x.id !== c.nodeId);
    // Différentiel choisi disparu, plein ou qui n'est plus un 30 mA : un nouveau 30 mA du tableau
    let rcd = c.rcdId ? locate(q, c.rcdId)?.node : undefined;
    if (rcd && (!isRcd30(rcd) || circuitsUnder(rcd) >= CIRCUITS_PER_RCD30_MAX.value)) rcd = undefined;
    if (!rcd) {
      rcd = createNode('protection', { device: 'rcd', residualCurrent: 30, ratedCurrent: 40, poles: '2P', rcdType: 'A' });
      rcd.children.push(createNode('board', { name: '30 mA' }));
      // Avant la terre (barrette), qui reste en fin de tableau
      const earthAt = b.children.findIndex((x) => x.kind === 'earthBar');
      b.children.splice(earthAt < 0 ? b.children.length : earthAt, 0, rcd);
    }
    groupOf(rcd).children.push(me.node);
  }
  return q;
}

const fix = (label: string, changes: CorrectionChange[], params?: Fix['params']): Fix => ({ label, ...(params ? { params } : {}), changes, apply: (p) => applyChanges(p, changes) });
const set = (nodeId: string, prop: string, value: PropValue): CorrectionChange => ({ op: 'set', nodeId, prop, value });

export function fixesFor(f: Finding, project: Project): Fix[] {
  const id = f.nodeId;
  if (!id) return [];
  // Une correction ne règle qu'un défaut établi : une donnée inconnue, contradictoire ou une mesure à faire se
  // renseigne (sinon « Travaux réalisés » confirmerait une valeur que personne n'a vérifiée).
  if (f.knowledge === 'unknown' || f.knowledge === 'contradictory' || f.knowledge === 'measureNeeded') return [];
  const hit = locate(project, id);
  if (!hit) return [];
  const { node, chain } = hit;
  switch (f.ruleId) {
    case 'R-CABLE-PROT': {
      // Calibre trop grand pour la section : choisir le calibre maximal admis pour ce câble
      const max = Number(f.params?.max);
      const prot = [...chain].reverse().find(isCircuitProt);
      if (!prot || !Number.isFinite(max)) return [];
      return [fix('fix.rating', [set(prot.id, 'ratedCurrent', max)], { value: max })];
    }
    case 'R-CABLE-MIN': {
      // 1,5 mm² seulement si la protection du circuit l'admet (tableau 4.11) : sinon la correction créerait un défaut
      // (R-CABLE-PROT) ; pas de correction en un clic (section ou calibre : choix de l'installateur).
      const prot = [...chain].reverse().find(isCircuitProt);
      const max = prot ? maxProtectionFor(1.5, String(prot.props.device ?? 'mcb')) : undefined;
      const rating = prot ? Number(prot.props.ratedCurrent) : NaN;
      if (prot && (!Number.isFinite(rating) || max === undefined || rating > max)) return [];
      return [fix('fix.section', [set(id, 'section', 1.5)], { value: '1,5' })];
    }
    case 'R-SOCKET-SECTION': {
      const cables = [...walk(node.children)].filter(({ node: c }) => c.kind === 'cable' && Number(c.props.section) < 2.5);
      if (!cables.length) return [];
      return [fix('fix.section', cables.map(({ node: c }) => set(c.id, 'section', 2.5)), { value: '2,5' })];
    }
    case 'R-SOCKET-CHILD':
    case 'R-SOCKET-IPXXD':
      return [fix('fix.childSafety', [set(id, 'childSafety', true)])];
    case 'R-SOCKET-EARTH':
      return [fix('fix.earth', [set(id, 'earth', true)])];
    case 'R-POLES-NO-NEUTRAL':
      return [fix('fix.poles2P', [set(id, 'poles', '2P')])];
    case 'R-RCD-TYPE-A':
      return [fix('fix.rcdTypeA', [set(id, 'rcdType', 'A')])];
    case 'R-RCD30': {
      // Circuit qui doit être derrière un 30 mA : le ranger sous un 30 mA du même tableau qui a encore de la place
      // (8 circuits au plus, RGIE 4.2.4.3 b), sinon en créer un nouveau dans ce tableau.
      if (chain.some(isRcd30) || !chain.length) return [];
      const board = [...chain].reverse().find((a) => a.kind === 'board');
      if (!board) return [];
      // Places déjà promises par des corrections proposées (relevé : le déplacement n'est pas encore fait)
      const promised = (rcd: ElNode) =>
        (project.evidence?.corrections ?? []).filter((c) => c.status === 'proposed' && c.nodeId !== id && c.changes.some((x) => x.op === 'moveUnder30' && x.rcdId === rcd.id)).length;
      const used = (rcd: ElNode) => circuitsUnder(rcd) + promised(rcd);
      const candidates = board.children.filter((c) => isRcd30(c) && used(c) < CIRCUITS_PER_RCD30_MAX.value);
      if (candidates.length) {
        const best = candidates[0];
        return [fix('fix.moveUnder30', [{ op: 'moveUnder30', nodeId: id, boardId: board.id, rcdId: best.id }], { count: used(best) + 1 })];
      }
      return [fix('fix.new30', [{ op: 'moveUnder30', nodeId: id, boardId: board.id }])];
    }
    default:
      return [];
  }
}

/** Constats qui se règlent dans l'onglet Projet (mentions du dossier) : bouton qui y mène. */
export const PROJECT_FIELDS = new Set(['R-DOC-INSTALLER', 'R-DOC-ADDRESS', 'R-DOC-SUPPLY', 'R-DOC-NUMBER', 'R-DOC-QUALITY', 'R-EARTHING-UNKNOWN', 'R-KIND-UNKNOWN']);
