import { STORAGE_PREFIX } from './brand';
import { create } from 'zustand';
import type { BoardLayout, ElNode, NodeKind, Project, ProjectMeta, Measurements, PlanPage, Pt, PropValue } from './model/types';
import { ancestors, cloneWithNewIds, createNode, emptyPage, emptyProject, findNode, findParent, insertChild, insertInSeries, moveSibling, updateNode, autoDocNumber } from './model/tree';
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
        loadSeq: get().loadSeq + 1, dirty: false, selectedId: null, past: [], future: [], pageIndex: 0, placingId: null, linkingId: null, linkNote: null }),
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
