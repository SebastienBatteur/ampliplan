/**
 * Ordre du câblage d'un va-et-vient, d'après la position des interrupteurs sur le plan (pas le chemin exact des
 * câbles) : 1er interrupteur → (interrupteurs permutateurs) → 2e interrupteur → lampe(s). L'unifilaire suit l'ordre
 * de l'arborescence, donc le même.
 *
 * Appelé quand un élément est posé sur le plan ou raccordé (« Raccorder sous… »), ou au clic droit « Ranger
 * automatiquement ». Vaut aussi pour un va-et-vient pas encore raccordé à un circuit. Rien n'est changé quand l'ordre
 * ne peut pas se déduire du plan : un interrupteur pas posé (ou sur une autre page), un groupe qui n'est pas un
 * va-et-vient (deux interrupteurs va-et-vient, des permutateurs entre eux), ou un autre type de commande dans le
 * groupe (télérupteur, bouton-poussoir…).
 *
 * Premier interrupteur : le plus proche de l'élément posé en amont (boîte, tableau…) ; si rien n'est posé en amont,
 * le premier actuel reste en tête. Ensuite, de proche en proche ; le second va-et-vient ferme la chaîne.
 */
import { ancestors, findNode, updateNode } from '../model/tree';
import type { ElNode, PlanPage, Project, Pt } from '../model/types';

const COMMAND_KINDS = new Set<string>(['switch', 'pushButton', 'relay', 'detector']);
const TWO_WAY = new Set(['twoWay', 'twoWayBipolar']);
const isTwoWay = (n: ElNode) => n.kind === 'switch' && TWO_WAY.has(String(n.props.switchType ?? ''));
const isIntermediate = (n: ElNode) => n.kind === 'switch' && n.props.switchType === 'intermediate';
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Projet avec le va-et-vient de `nodeId` rangé ; le même objet si rien ne change. */
export function orderCommandGroup(project: Project, nodeId: string): Project {
  // Installation raccordée, ou éléments pas encore raccordés à un circuit (« non raccordés »)
  const inLoose = !findNode(project.roots, nodeId);
  const roots = inLoose ? (project.loose ?? []) : project.roots;
  const node = findNode(roots, nodeId);
  if (!node) return project;
  const up = ancestors(roots, nodeId);
  // Première commande du groupe (on remonte tant que le parent est une commande)
  let top = node;
  let i = up.length - 1;
  for (; i >= 0 && COMMAND_KINDS.has(up[i].kind); i--) top = up[i];
  if (!COMMAND_KINDS.has(top.kind)) return project;
  const feed = i >= 0 ? up.slice(0, i + 1) : []; // amont du groupe, de l'origine au parent de la 1re commande

  // Commandes du groupe (atteintes par des commandes) et charges (le reste, sous une commande)
  const commands: ElNode[] = [];
  const loads: ElNode[] = [];
  const visit = (n: ElNode) => {
    commands.push(n);
    for (const c of n.children) (COMMAND_KINDS.has(c.kind) ? visit : (x: ElNode) => loads.push(x))(c);
  };
  visit(top);
  const ends = commands.filter(isTwoWay);
  const middles = commands.filter(isIntermediate);
  if (ends.length !== 2 || ends.length + middles.length !== commands.length) return project;

  // Tous posés sur une même page
  const page = project.plan.pages.find((pg) => commands.every((c) => pg.symbols.some((s) => s.nodeId === c.id)));
  if (!page) return project;
  const pos = (id: string, pg: PlanPage = page) => pg.symbols.find((s) => s.nodeId === id)?.pos;

  // Premier : le plus proche de l'amont posé, sinon le premier actuel (s'il est un va-et-vient)
  const placedFeed = [...feed].reverse().find((a) => pos(a.id));
  const feedAt = placedFeed ? pos(placedFeed.id)! : undefined;
  let first: ElNode;
  if (feedAt) first = [...ends].sort((a, b) => dist(pos(a.id)!, feedAt) - dist(pos(b.id)!, feedAt))[0];
  else if (isTwoWay(top)) first = top;
  else return project;
  const last = ends.find((e) => e !== first)!;
  // Permutateurs de proche en proche depuis le premier
  const order: ElNode[] = [first];
  const rest = [...middles];
  while (rest.length) {
    const at = pos(order[order.length - 1].id)!;
    rest.sort((a, b) => dist(pos(a.id)!, at) - dist(pos(b.id)!, at));
    order.push(rest.shift()!);
  }
  order.push(last);

  // Déjà dans cet ordre, charges sous le dernier : rien à faire
  const same = order.every((c, k) => (k < order.length - 1 ? c.children.length === 1 && c.children[0].id === order[k + 1].id : c.children.length === loads.length && loads.every((l) => c.children.includes(l))));
  if (same && top.id === first.id) return project;

  // Nouvelle chaîne, à la place de l'ancienne première commande
  let chain: ElNode = { ...order[order.length - 1], children: loads };
  for (let k = order.length - 2; k >= 0; k--) chain = { ...order[k], children: [chain] };
  const next = updateNode(roots, top.id, () => chain);
  return inLoose ? { ...project, loose: next } : { ...project, roots: next };
}
