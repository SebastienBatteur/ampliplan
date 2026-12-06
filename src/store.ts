import { STORAGE_PREFIX } from './brand';
import { create } from 'zustand';
import type { BoardLayout, ElNode, NodeKind, Project, ProjectMeta, Measurements, PlanPage, Pt, PropValue } from './model/types';
import { ancestors, cloneWithNewIds, createNode, dropCheck, emptyPage, emptyProject, findNode, findParent, insertAt, insertChild, insertInSeries, moveNodes, moveSibling, topLevelIds, updateNode, walk, autoDocNumber, type DropRefusal, type DropWhere } from './model/tree';
import { enclosures } from './board/model';
import { detectLang, translate, type Lang } from './i18n';
import { removeWithEmptyCircuit } from './model/cleanup';
import { orientSymbols } from './plan/geometry';
import { orderCommandGroup } from './plan/commandOrder';
import { isWallMounted } from './unifilar/symbols';
import { isSurveyPart } from './rules';
import { copyProvenance, noteManualEdit } from './assist/apply';
import { clearProjectFields } from './assist/evidence';
import { cablesFollow, contextProps } from './model/contextProps';
import { ALLOWED_CHILDREN } from './model/schema';
import { attachUnder } from './model/attach';

/** « Raccorder sous… » : sous une protection, câble créé au besoin avec les valeurs du contexte (pas dans un relevé). */
function attachWithCable(project: Project, id: string, targetId: string) {
  const target = findNode(project.roots, targetId) ?? findNode(project.loose, targetId);
  const chain = [...ancestors(project.roots, targetId), ...(target ? [target] : [])];
  return attachUnder(project, id, targetId, () => {
    const survey = isSurveyPart(project, chain);
    const c = createNode('cable', {}, { survey });
    return survey ? c : { ...c, props: { ...c.props, ...contextProps(project, chain, c) } };
  });
}

/** Presse-papiers interne : copie des éléments copiés, ou éléments coupés (déplacés au collage). */
export type Clipboard = { mode: 'copy'; nodes: ElNode[] } | { mode: 'cut'; ids: string[] };

/**
 * Après un déplacement : un appareil qui a quitté un tableau y perd sa place (il apparaît dans les « non placés » de
 * son nouveau tableau) ; resté dans le même tableau, il la garde.
 */
function dropStaleSlots(p: Project, moved: ElNode[]): Project {
  if (!p.boards) return p;
  const ids = new Set<string>();
  for (const { node } of walk(moved)) ids.add(node.id);
  const inBoard = new Map(enclosures(p.roots).map((e) => [e.board.id, new Set(e.devices.map((d) => d.id))]));
  const keep = (here: Set<string>) => ([id]: [string, unknown]) => !ids.has(id) || here.has(id);
  let changed = false;
  const boards: NonNullable<Project['boards']> = {};
  for (const [boardId, layout] of Object.entries(p.boards)) {
    const here = inBoard.get(boardId) ?? new Set<string>();
    const slots = Object.fromEntries(Object.entries(layout.slots ?? {}).filter(keep(here)));
    const checks = layout.checks && Object.fromEntries(Object.entries(layout.checks).filter(keep(here)));
    const same = Object.keys(slots).length === Object.keys(layout.slots ?? {}).length && (!checks || Object.keys(checks).length === Object.keys(layout.checks!).length);
    changed ||= !same;
    boards[boardId] = same ? layout : { ...layout, slots, ...(checks ? { checks } : {}) };
  }
  return changed ? { ...p, boards } : p;
}

export type View = 'unifilar' | 'plan' | 'board' | 'bom' | 'project' | 'check';

interface State {
  project: Project;
  fileName: string;
  dirty: boolean;
  /** Augmenté à chaque projet chargé (ouvert, créé, récupéré) : la page d'accueil se ferme. */
  loadSeq: number;
  selectedId: string | null;
  view: View;
  lang: Lang;
  pageIndex: number;
  /** Nœud en attente de placement sur le plan (clic sur le plan pour le poser). */
  placingId: string | null;
  /** Élément à raccorder sous le prochain élément sélectionné (« Raccorder sous… »). */
  linkingId: string | null;
  /** Résultat du dernier raccordement (clé de texte et paramètres), affiché dans le panneau des propriétés. */
  linkNote: { key: string; params?: Record<string, string>; error?: boolean } | null;
  /** Presse-papiers de l'unifilaire (Ctrl+C, Ctrl+X, Ctrl+V). */
  clipboard: Clipboard | null;
  /** Raison du dernier dépôt ou collage refusé, affichée sur l'unifilaire. */
  dropNote: DropRefusal | null;
  past: Project[];
  future: Project[];

  t: (key: string, params?: Record<string, string | number>) => string;
  setLang: (l: Lang) => void;
  setView: (v: View) => void;
  setPage: (i: number) => void;
  /** Sélectionne un élément ; en mode « Raccorder sous… », raccorde l'élément en attente sous celui-ci. */
  select: (id: string | null) => void;
  /**
   * Raccorde les éléments `ids` (avec ce qui est en dessous) sous `targetId`, en une étape d'annulation : sous une
   * protection, sur le câble du circuit (créé au besoin). Ceux qui ne peuvent pas y aller restent où ils sont.
   */
  attachTo: (ids: string[], targetId: string) => void;
  /** Entre dans le mode « Raccorder sous… » (null : en sortir). */
  startLinking: (id: string | null) => void;
  loadProject: (p: Project, fileName: string) => void;
  markSaved: (fileName?: string) => void;

  setProps: (id: string, patch: Record<string, PropValue>) => void;
  setPropsMany: (ids: string[], patch: Record<string, PropValue>) => void;
  setLocation: (id: string, location: string) => void;
  /** Ajoute un élément sous `parentId` ; `props` : variante choisie dans la palette (type d'appareil, d'éclairage…). */
  addChild: (parentId: string, kind: NodeKind, props?: ElNode['props']) => void;
  /** Protection en série sous une protection (même circuit) : reprend les câbles en dessous. */
  insertSeries: (protectionId: string, props?: ElNode['props']) => string;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  move: (id: string, delta: number) => void;
  /**
   * Déplace des éléments (avec ce qui est en dessous) sous une cible ou juste avant / après elle, en une étape
   * d'annulation. Renvoie la raison d'un refus (rien n'est changé), sinon null.
   */
  moveTo: (ids: string[], targetId: string, where: DropWhere) => DropRefusal | null;
  copyNodes: (ids: string[]) => void;
  cutNodes: (ids: string[]) => void;
  /** Oublie une coupe en attente (Échap). */
  cancelCut: () => void;
  /**
   * Colle sous `targetId` si c'est permis, sinon juste après lui : une copie (nouveaux identifiants), ou les éléments
   * coupés déplacés. Renvoie les éléments collés, ou la raison d'un refus.
   */
  paste: (targetId: string) => { ids: string[] } | { refusal: DropRefusal };
  setMeta: (patch: Partial<ProjectMeta>) => void;
  setMeasurements: (patch: Partial<Measurements>) => void;
  startPlacing: (id: string | null) => void;
  placeSymbol: (nodeId: string, pos: Pt) => void;
  moveSymbol: (nodeId: string, pos: Pt) => void;
  rotateSymbol: (nodeId: string, deg: number) => void;
  /** Retire le symbole du plan (le nœud reste dans l'installation). */
  unplaceSymbol: (nodeId: string) => void;
  /** Modifie la page de plan affichée (murs, ouvertures, textes, fond de plan). */
  editPage: (fn: (page: PlanPage) => PlanPage) => void;
  addPage: (name: string) => void;
  /** Renomme la page `index` du plan. */
  renamePage: (index: number, name: string) => void;
  /** Supprime la page `index` (jamais la dernière) : ses éléments redeviennent « pas encore placés ». */
  deletePage: (index: number) => void;
  /** Disposition d'un tableau (id du nœud tableau). */
  setBoardLayout: (boardId: string, layout: BoardLayout) => void;
  /** Modification globale du projet (une seule étape d'annulation). */
  applyProject: (fn: (p: Project) => Project) => void;
  undo: () => void;
  redo: () => void;
}

const HISTORY = 100;

/** Élément posé au mur (trait de raccordement orienté vers le mur sur le plan). */
const wallMounted = (p: Project, nodeId: string) => {
  const n = findNode(p.roots, nodeId) ?? findNode(p.loose, nodeId);
  return !!n && isWallMounted(n);
};

/** Modifie des propriétés d'un élément (panneau des propriétés). */
function patchProps(p: Project, id: string, patch: Record<string, PropValue>): Project {
  const before = (findNode(p.roots, id) ?? findNode(p.loose, id))?.props ?? {};
  const upd = (list: ElNode[]) =>
    updateNode(list, id, (n) => {
      const props = { ...n.props, ...patch };
      // Longueur saisie à la main : ce n'est plus une estimation d'après le plan
      if ('length' in patch && !('lengthEstimated' in patch)) {
        delete props.lengthEstimated;
        delete props.farthestLength;
      }
      for (const k of Object.keys(props)) if (props[k] === undefined || props[k] === '') delete props[k];
      // Pôles ou calibre d'une protection changés : le câble qui en part suit (conducteurs, section), sauf dans un relevé
      if (n.kind === 'protection' && ('poles' in patch || 'ratedCurrent' in patch || 'device' in patch) && !isSurveyPart(p, [...ancestors(p.roots, id), n]))
        return cablesFollow({ ...n, props }, n.props);
      return { ...n, props };
    });
  // Valeur d'origine connue (assistant, ancien enregistrement) changée à la main : elle devient « manuelle »
  return noteManualEdit({ ...p, roots: upd(p.roots), loose: upd(p.loose) }, id, patch, before);
}

export const useStore = create<State>((set, get) => {
  /** Applique une modification du projet en l'ajoutant à l'historique. */
  const commit = (fn: (p: Project) => Project) => {
    const { project, past } = get();
    const next = fn(project);
    if (next === project) return;
    set({ project: next, past: [...past.slice(-HISTORY + 1), project], future: [], dirty: true });
  };
  const lang = detectLang();
  // Langue de la page dès le premier affichage (lecteurs d'écran), pas seulement après un changement de langue
  if (typeof document !== 'undefined') document.documentElement.lang = lang;

  return {
    project: emptyProject(),
    fileName: '',
    dirty: false,
    loadSeq: 0,
    selectedId: null,
    view: 'unifilar',
    lang,
    pageIndex: 0,
    placingId: null,
    linkingId: null,
    linkNote: null,
    clipboard: null,
    dropNote: null,
    past: [],
    future: [],

    t: (key, params) => translate(get().lang, key, params),
    setLang: (l) => {
      try {
        localStorage.setItem(STORAGE_PREFIX + 'lang', l);
      } catch {
        /* ignore */
      }
      document.documentElement.lang = l;
      set({ lang: l, t: (key, params) => translate(l, key, params) });
    },
    setView: (view) => set({ view }),
    setPage: (pageIndex) => set({ pageIndex }),
    select: (selectedId) => {
      const { linkingId, project } = get();
      if (!linkingId) return set({ selectedId, linkNote: null });
      // Clic hors d'un élément : le raccordement est abandonné, l'élément en attente reste sélectionné
      if (!selectedId) return set({ linkingId: null, linkNote: null });
      if (selectedId === linkingId) return;
      const target = findNode(project.roots, selectedId) ?? findNode(project.loose, selectedId);
      const kind = target ? get().t('kind.' + target.kind) : '';
      const res = attachWithCable(project, linkingId, selectedId);
      if (res.error) {
        // Cible refusée : le mode reste actif pour cliquer sur un autre élément
        set({ linkNote: { key: 'link.error.' + res.error, params: { kind }, error: true } });
        return;
      }
      const next = orderCommandGroup(res.project, linkingId);
      commit(() => next);
      set({ linkingId: null, selectedId: linkingId, linkNote: next !== res.project ? { key: 'chain.ordered' } : { key: 'link.done', params: { kind } } });
    },
    attachTo: (ids, targetId) => {
      const before = get().project;
      let p = before;
      for (const id of ids) {
        const res = attachWithCable(p, id, targetId);
        if (res.project) p = orderCommandGroup(res.project, id);
      }
      if (p !== before) commit(() => p);
    },
    startLinking: (linkingId) => set({ linkingId, linkNote: null }),
    loadProject: (project, fileName) =>
      set({
        // Projet sans numéro de dossier (fichier ancien, import) : numéro proposé, sans marquer le projet modifié
        project: project.meta.docNumber?.trim() ? project : { ...project, meta: { ...project.meta, docNumber: autoDocNumber(project.meta.date) } },
        fileName,
        loadSeq: get().loadSeq + 1, dirty: false, selectedId: null, past: [], future: [], pageIndex: 0, placingId: null, linkingId: null, linkNote: null, dropNote: null,
        // Une coupe vise les éléments du projet fermé ; une copie peut se coller dans un autre projet
        clipboard: get().clipboard?.mode === 'cut' ? null : get().clipboard }),
    markSaved: (fileName) => set((s) => ({ dirty: false, fileName: fileName ?? s.fileName })),

    setProps: (id, patch) => commit((p) => patchProps(p, id, patch)),
    // Sélection multiple : la même modification sur chaque élément, en une étape d'annulation
    setPropsMany: (ids, patch) => commit((p) => ids.reduce((q, id) => patchProps(q, id, patch), p)),
    setLocation: (id, location) =>
      commit((p) => {
        const upd = (list: ElNode[]) => updateNode(list, id, (n) => ({ ...n, location: location || undefined }));
        return { ...p, roots: upd(p.roots), loose: upd(p.loose) };
      }),
    addChild: (parentId, kind, extra = {}) => {
      const project = get().project;
      const { roots } = project;
      const parent = findNode(roots, parentId);
      const chain = [...ancestors(roots, parentId), ...(parent ? [parent] : [])];
      const survey = isSurveyPart(project, chain);
      // Conception : pôles, courbe, pouvoir de coupure, cuivre, nature du courant et conducteurs d'après l'amont
      const make = (k: NodeKind, up: ElNode[]) => {
        const created = createNode(k, {}, { survey });
        return survey ? created : { ...created, props: { ...created.props, ...contextProps(project, up, created) } };
      };
      // Élément de ligne (prise, point lumineux…) ajouté sous une protection : il va sur le câble du circuit, créé au
      // besoin (une protection ne porte que câbles, tableaux et protections)
      const onLine = parent?.kind === 'protection' && !ALLOWED_CHILDREN.protection.includes(kind) && ALLOWED_CHILDREN.cable.includes(kind);
      const lineCable = onLine ? parent!.children.find((c) => c.kind === 'cable') : undefined;
      let node: ElNode;
      const own = (n: ElNode) => (Object.keys(extra).length ? { ...n, props: { ...n.props, ...extra } } : n);
      if (onLine && lineCable) {
        node = own(make(kind, [...chain, lineCable]));
        commit((p) => ({ ...p, roots: insertChild(p.roots, lineCable.id, node) }));
      } else if (onLine) {
        const cable = make('cable', chain);
        node = own(make(kind, [...chain, cable]));
        commit((p) => ({ ...p, roots: insertChild(p.roots, parentId, { ...cable, children: [node] }) }));
      } else {
        node = own(make(kind, chain));
        commit((p) => ({ ...p, roots: insertChild(p.roots, parentId, node) }));
      }
      set({ selectedId: node.id });
    },
    insertSeries: (protectionId, props = {}) => {
      const { roots } = get().project;
      const up = findNode(roots, protectionId);
      // Relevé : l'appareil en série n'hérite pas des caractéristiques de celui du dessus (elles restent inconnues).
      const survey = isSurveyPart(get().project, [...ancestors(roots, protectionId), ...(up ? [up] : [])]);
      const node = survey
        ? createNode('protection', { phase: up?.props.phase, ...props, series: true }, { survey: true })
        : createNode('protection', {
            device: 'mcb',
            poles: up?.props.poles,
            ratedCurrent: up?.props.ratedCurrent,
            curve: up?.props.curve,
            phase: up?.props.phase,
            ...props,
            series: true,
          });
      commit((p) => ({ ...p, roots: insertInSeries(p.roots, protectionId, node) }));
      set({ selectedId: node.id });
      return node.id;
    },
    remove: (id) => {
      const parent = findParent(get().project.roots, id);
      // Retire aussi tout ce qui référence l'élément et ses descendants (plan, tableau, mesures, dérogations…), et son
      // circuit s'il n'alimente plus rien
      commit((p) => removeWithEmptyCircuit(p, id));
      const after = get().project;
      set({ selectedId: parent && (findNode(after.roots, parent.id) || findNode(after.loose, parent.id)) ? parent.id : null });
    },
    duplicate: (id) => {
      const { project } = get();
      const n = findNode(project.roots, id);
      const parent = findParent(project.roots, id);
      if (!n || !parent) return;
      const ids = new Map<string, string>();
      const copy = cloneWithNewIds(n, ids);
      const idx = parent.children.findIndex((c) => c.id === id);
      // La copie garde l'origine des valeurs copiées ; dans une partie relevée, une valeur confirmée devient déduite (copie)
      commit((p) => copyProvenance({ ...p, roots: insertChild(p.roots, parent.id, copy, idx + 1) }, ids));
      set({ selectedId: copy.id });
    },
    move: (id, delta) => commit((p) => ({ ...p, roots: moveSibling(p.roots, id, delta) })),
    moveTo: (ids, targetId, where) => {
      const { roots } = get().project;
      const top = topLevelIds(roots, ids);
      const nodes = top.map((id) => findNode(roots, id)!);
      const { refusal } = dropCheck(roots, nodes.map((n) => n.kind), targetId, where, top);
      set({ dropNote: refusal });
      if (refusal) return refusal;
      commit((p) => {
        const next = moveNodes(p.roots, top, targetId, where);
        // Déposé à sa propre place : rien ne change, pas d'étape d'annulation
        if (JSON.stringify(next) === JSON.stringify(p.roots)) return p;
        return dropStaleSlots({ ...p, roots: next }, nodes);
      });
      return null;
    },
    copyNodes: (ids) => {
      const { roots } = get().project;
      const nodes = topLevelIds(roots, ids).map((id) => findNode(roots, id)!);
      if (nodes.length) set({ clipboard: { mode: 'copy', nodes }, dropNote: null });
    },
    cutNodes: (ids) => {
      const { roots } = get().project;
      // L'origine ne se déplace pas
      const top = topLevelIds(roots, ids).filter((id) => findParent(roots, id));
      if (top.length) set({ clipboard: { mode: 'cut', ids: top }, dropNote: null });
    },
    cancelCut: () => {
      if (get().clipboard?.mode === 'cut') set({ clipboard: null });
    },
    paste: (targetId) => {
      const { clipboard, project } = get();
      const roots = project.roots;
      const ids = clipboard?.mode === 'cut' ? topLevelIds(roots, clipboard.ids) : [];
      const nodes = clipboard?.mode === 'cut' ? ids.map((id) => findNode(roots, id)!) : (clipboard?.nodes ?? []);
      const kinds = nodes.map((n) => n.kind);
      // Sous l'élément visé si c'est permis, sinon juste après lui
      const inside = dropCheck(roots, kinds, targetId, 'in', ids);
      const where: DropWhere = inside.refusal ? 'after' : 'in';
      const refusal = inside.refusal && dropCheck(roots, kinds, targetId, 'after', ids).refusal;
      // Refus : la raison la plus parlante (« une prise ne va pas sous un tableau » plutôt que « pas à côté de l'origine »)
      if (refusal) {
        const why = inside.refusal!.key === 'drop.kind' && refusal.key === 'drop.root' ? inside.refusal! : refusal;
        set({ dropNote: why });
        return { refusal: why };
      }
      if (clipboard?.mode === 'cut') {
        get().moveTo(ids, targetId, where);
        set({ clipboard: null });
        return { ids };
      }
      const map = new Map<string, string>();
      const copies = nodes.map((n) => cloneWithNewIds(n, map));
      // Comme « Dupliquer » : la copie garde l'origine des valeurs copiées
      commit((p) => copyProvenance({ ...p, roots: insertAt(p.roots, copies, targetId, where) }, map));
      set({ dropNote: null });
      return { ids: copies.map((c) => c.id) };
    },
    // Saisie de l'utilisateur : la valeur n'est plus « importée » (audit de clôture RGIE, D)
    setMeta: (patch) => commit((p) => clearProjectFields({ ...p, meta: { ...p.meta, ...patch } }, Object.keys(patch).map((k) => 'meta.' + k))),
    setMeasurements: (patch) => commit((p) => clearProjectFields({ ...p, measurements: { ...p.measurements, ...patch } }, Object.keys(patch).map((k) => 'measurements.' + k))),
    startPlacing: (placingId) => set({ placingId }),
    placeSymbol: (nodeId, pos) => {
      const { pageIndex } = get();
      let ordered = false;
      commit((p) => {
        const placed: Project = {
          ...p,
          plan: {
            ...p.plan,
            pages: p.plan.pages.map((pg, i) =>
              i === pageIndex
                ? orientSymbols({ ...pg, symbols: [...pg.symbols.filter((s) => s.nodeId !== nodeId), { nodeId, pos, rotation: 0, autoRotate: wallMounted(p, nodeId) || undefined }] })
                : { ...pg, symbols: pg.symbols.filter((s) => s.nodeId !== nodeId) },
            ),
          },
        };
        // Va-et-vient : ordre du câblage d'après le plan (voir commandOrder)
        const next = orderCommandGroup(placed, nodeId);
        ordered = next !== placed;
        return next;
      });
      set({ placingId: null, selectedId: nodeId, linkNote: ordered ? { key: 'chain.ordered' } : null });
    },
    moveSymbol: (nodeId, pos) =>
      commit((p) => ({
        ...p,
        plan: { ...p.plan, pages: p.plan.pages.map((pg) => orientSymbols({ ...pg, symbols: pg.symbols.map((s) => (s.nodeId === nodeId ? { ...s, pos } : s)) })) },
      })),
    rotateSymbol: (nodeId, deg) =>
      commit((p) => ({
        ...p,
        plan: { ...p.plan, pages: p.plan.pages.map((pg) => ({ ...pg, symbols: pg.symbols.map((s) => (s.nodeId === nodeId ? { ...s, rotation: (s.rotation + deg) % 360, autoRotate: undefined } : s)) })) },
      })),
    setBoardLayout: (boardId, layout) => commit((p) => ({ ...p, boards: { ...p.boards, [boardId]: layout } })),
    unplaceSymbol: (nodeId) =>
      commit((p) => ({
        ...p,
        plan: { ...p.plan, pages: p.plan.pages.map((pg) => ({ ...pg, symbols: pg.symbols.filter((s) => s.nodeId !== nodeId) })) },
      })),
    editPage: (fn) => {
      const { pageIndex } = get();
      // Murs modifiés : les éléments posés au mur suivent
      commit((p) => ({ ...p, plan: { ...p.plan, pages: p.plan.pages.map((pg, i) => (i === pageIndex ? orientSymbols(fn(pg)) : pg)) } }));
    },
    addPage: (name) => {
      commit((p) => ({ ...p, plan: { ...p.plan, pages: [...p.plan.pages, emptyPage(name)] } }));
      set({ pageIndex: get().project.plan.pages.length - 1 });
    },
    renamePage: (index, name) => {
      commit((p) => ({ ...p, plan: { ...p.plan, pages: p.plan.pages.map((pg, i) => (i === index ? { ...pg, name } : pg)) } }));
    },
    deletePage: (index) => {
      const { project, pageIndex } = get();
      if (project.plan.pages.length <= 1 || !project.plan.pages[index]) return;
      commit((p) => ({ ...p, plan: { ...p.plan, pages: p.plan.pages.filter((_, i) => i !== index) } }));
      // La page affichée reste la même si elle est après ; sinon la précédente
      set({ pageIndex: Math.max(0, pageIndex > index || pageIndex === project.plan.pages.length - 1 ? pageIndex - 1 : pageIndex) });
    },
    applyProject: (fn) => commit(fn),
    undo: () => {
      const { past, project, future } = get();
      if (!past.length) return;
      set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], dirty: true });
    },
    redo: () => {
      const { past, project, future } = get();
      if (!future.length) return;
      set({ project: future[0], future: future.slice(1), past: [...past, project], dirty: true });
    },
  };
});
