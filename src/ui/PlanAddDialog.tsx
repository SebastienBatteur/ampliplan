import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useDerived } from './derived';
import { ALLOWED_CHILDREN } from '../model/schema';
import { ancestors, createNode, findNode, insertChild, walk } from '../model/tree';
import { isSurveyPart } from '../rules';
import { orientSymbols } from '../plan/geometry';
import { isWallMounted } from '../unifilar/symbols';
import { FAMILIES, PLACEABLE } from './families';
import { autoPlace } from '../plan/autoPlace';
import type { ElNode, NodeKind, PlanPage, Project, Pt } from '../model/types';
import { orderCommandGroup } from '../plan/commandOrder';
import { variantProps, type Variant } from './paletteVariants';

/** Valeur « nouveau circuit sous ce tableau » dans la liste des emplacements. */
const NEW_CIRCUIT = '__circuit:';
/** Valeur « Automatique » : circuit de l'élément de même sorte le plus proche, à côté de lui. */
const AUTO = '__auto';

/**
 * Ajout depuis le plan (clic droit, ou outil « Élément » de la palette) : on choisit l'élément et sa place
 * dans l'unifilaire (sous quel câble, quel interrupteur… ou un nouveau circuit d'un tableau). L'élément est
 * ajouté à l'unifilaire et placé sur le plan là où l'on a cliqué, en une seule étape d'annulation.
 */
export function PlanAddDialog({
  at,
  pos,
  page,
  initialKind,
  initialVariant = null,
  onClose,
  actions = [],
  addForm = true,
}: {
  at: { x: number; y: number };
  pos: Pt;
  page: PlanPage;
  initialKind: NodeKind | null;
  /** Variante choisie dans la palette (type d'appareil, d'éclairage…) : gardée tant que l'élément n'est pas changé. */
  initialVariant?: Variant | null;
  onClose: () => void;
  /** Actions en tête du menu : copier, couper, supprimer, coller, pièce à cet endroit… */
  actions?: { label: string; run: () => void; danger?: boolean }[];
  /** Formulaire « Ajouter un élément de l'unifilaire ici » (pas sur un élément cliqué). */
  addForm?: boolean;
}) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const pageIndex = useStore((s) => s.pageIndex);
  const { numbering, labelFn, find } = useDerived();
  const ref = useRef<HTMLFormElement>(null);

  const nodes = useMemo(() => [...walk(project.roots)].map((w) => w.node), [project.roots]);
  const parentsFor = (k: NodeKind) => nodes.filter((n) => ALLOWED_CHILDREN[n.kind].includes(k));
  const boards = nodes.filter((n) => n.kind === 'board');
  const kinds = FAMILIES.map((f) => ({ ...f, kinds: f.kinds.filter((k) => PLACEABLE.has(k) && (parentsFor(k).length > 0 || ALLOWED_CHILDREN.cable.includes(k))) })).filter(
    (f) => f.kinds.length,
  );

  const auto = (k: NodeKind) => autoPlace(project, page, k, pos, new Set(parentsFor(k).map((n) => n.id)));

  /** Emplacement proposé : là où est branché l'élément le plus proche sur le plan, sinon l'élément sélectionné. */
  const guessParent = (k: NodeKind): string => {
    const allowed = new Set(parentsFor(k).map((n) => n.id));
    const near = [...page.symbols].sort((a, b) => Math.hypot(a.pos.x - pos.x, a.pos.y - pos.y) - Math.hypot(b.pos.x - pos.x, b.pos.y - pos.y));
    for (const s of near) {
      const chain = ancestors(project.roots, s.nodeId).reverse();
      const hit = chain.find((a) => allowed.has(a.id));
      if (hit) return hit.id;
    }
    const selected = useStore.getState().selectedId;
    if (selected && allowed.has(selected)) return selected;
    const first = parentsFor(k)[0];
    if (first) return first.id;
    return boards[0] ? NEW_CIRCUIT + boards[0].id : '';
  };

  const [kind, setKind] = useState<NodeKind>(initialKind && PLACEABLE.has(initialKind) ? initialKind : 'socket');
  const firstParent = (k: NodeKind) => (auto(k) ? AUTO : guessParent(k));
  const [parent, setParent] = useState<string>(() => firstParent(initialKind && PLACEABLE.has(initialKind) ? initialKind : 'socket'));

  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close);
    };
  }, [onClose]);

  /** Libellé d'un emplacement : circuit (lettre et nom) › élément. */
  const placeLabel = (n: ElNode) => {
    const circuit = [...ancestors(project.roots, n.id), n].reverse().find((a) => a.kind === 'protection' && numbering.has(a.id));
    const own = [numbering.get(n.id), n.kind === 'cable' ? t('kind.cable') : labelFn.title(n)].filter(Boolean).join(' ');
    const more = n.kind === 'cable' && n.children.length ? ` (${n.children.map((c) => numbering.get(c.id) ?? labelFn.title(c)).slice(0, 3).join(', ')}${n.children.length > 3 ? '…' : ''})` : '';
    if (!circuit || circuit.id === n.id) return own + more;
    return `${numbering.get(circuit.id)} ${labelFn.title(circuit)} › ${own}${more}`;
  };

  const add = () => {
    const cur = useStore.getState().project;
    const place = parent === AUTO ? autoPlace(cur, page, kind, pos, new Set(parentsFor(kind).map((n) => n.id))) : null;
    const parentId = place ? place.parentId : parent.startsWith(NEW_CIRCUIT) ? parent.slice(NEW_CIRCUIT.length) : parent === AUTO ? guessParent(kind) : parent;
    if (!parentId) return;
    const parentNode = findNode(cur.roots, parentId);
    // Relevé d'une partie existante : pas de valeur par défaut réglementaire (ADR-0010)
    const survey = isSurveyPart(cur, [...ancestors(cur.roots, parentId), ...(parentNode ? [parentNode] : [])]);
    const node = createNode(kind, initialVariant?.kind === kind ? variantProps(initialVariant) : {}, { survey });
    let ordered = false;
    useStore.getState().applyProject((p) => {
      let roots = p.roots;
      if (parentId.startsWith(NEW_CIRCUIT)) {
        // Nouveau circuit : disjoncteur sous le tableau, câble, puis l'élément
        const prot = survey ? createNode('protection', {}, { survey }) : createNode('protection', { device: 'mcb' });
        const cable = createNode('cable', {}, { survey });
        cable.children = [node];
        prot.children = [cable];
        roots = insertChild(roots, parentId.slice(NEW_CIRCUIT.length), prot);
      } else roots = insertChild(roots, parentId, node, place?.index);
      const placed: Project = {
        ...p,
        roots,
        plan: {
          ...p.plan,
          pages: p.plan.pages.map((pg, i) =>
            i === pageIndex
              ? orientSymbols({
                  ...pg,
                  symbols: [...pg.symbols, { nodeId: node.id, pos: { x: Math.round(pos.x), y: Math.round(pos.y) }, rotation: 0, autoRotate: isWallMounted(node) || undefined }],
                })
              : pg,
          ),
        },
      };
      // Va-et-vient : ordre du câblage d'après le plan (voir commandOrder)
      const next = orderCommandGroup(placed, node.id);
      ordered = next !== placed;
      return next;
    });
    useStore.getState().select(node.id);
    if (ordered) useStore.setState({ linkNote: { key: 'chain.ordered' } });
    onClose();
  };

  const parents = parentsFor(kind);
  const autoHere = auto(kind);
  const autoNode = autoHere && find(autoHere.parentId);
  const style = { left: Math.min(at.x, window.innerWidth - 360), top: Math.min(at.y, window.innerHeight - 230) };
  return (
    <form
      className="add-menu plan-add"
      ref={ref}
      style={style}
      onSubmit={(e) => {
        e.preventDefault();
        if (parent) add();
      }}
    >
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className={'room-action' + (a.danger ? ' danger' : '')}
          onClick={() => {
            onClose();
            a.run();
          }}
        >
          {a.label}
        </button>
      ))}
      {actions.length > 0 && addForm && <hr />}
      {addForm && (
        <>
          <div className="add-menu-title">{t('plan.addTitle')}</div>
          <label className="field">
            <span>{t('plan.addKind')}</span>
            <select
              autoFocus
              value={kind}
              onChange={(e) => {
                const k = e.target.value as NodeKind;
                setKind(k);
                setParent(firstParent(k));
              }}
            >
              {kinds.map((f) => (
                <optgroup key={f.key} label={t('family.' + f.key)}>
                  {f.kinds.map((k) => (
                    <option key={k} value={k}>
                      {t('kind.' + k)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {initialVariant?.kind === kind && <p className="muted small">{t(`enum.${initialVariant.prop}.${initialVariant.value}`)}</p>}
          <label className="field">
            <span>{t('plan.addWhere')}</span>
            <select value={parent} onChange={(e) => setParent(e.target.value)}>
              {autoNode && <option value={AUTO}>{t('plan.addAuto', { place: placeLabel(autoNode) })}</option>}
              {parents.map((n) => (
                <option key={n.id} value={n.id}>
                  {placeLabel(n)}
                </option>
              ))}
              {ALLOWED_CHILDREN.cable.includes(kind) &&
                boards.map((b) => (
                  <option key={b.id} value={NEW_CIRCUIT + b.id}>
                    {t('plan.addNewCircuit', { board: labelFn.title(find(b.id) ?? b) })}
                  </option>
                ))}
            </select>
          </label>
          <div className="row">
            <button type="submit" className="primary" disabled={!parent}>
              {t('plan.addConfirm')}
            </button>
            <button type="button" onClick={onClose}>
              {t('action.cancel')}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
