import { ArrowDown, ArrowUp, Maximize } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddMenu } from './AddMenu';
import { groupActions, nodeActions } from './nodeActions';
import type { ElNode } from '../model/types';
import { useStore } from '../store';
import { useChain, useDerived } from './derived';
import { layoutUnifilar } from '../unifilar/layout';
import { Symbol, symbolSize } from '../unifilar/symbols';
import { usePanZoom } from './usePanZoom';
import { useCoarsePointer } from './touch';
import { circuitColorMap, useCircuitColorsOn } from './circuitColors';
import { CircuitColorsToggle, CircuitLegend } from './CircuitLegend';
import { ToolLabel } from './ToolLabel';
import { emptyCircuits, removeEmptyCircuits } from '../model/cleanup';
import { ReorganizeDialog } from './ReorganizeDialog';
import { realBoards } from '../plan/roomWiring';
import { additive, currentIds, setSelection, toggleInSelection, useNodeGroup } from './nodeGroup';
import type { Pt } from '../model/types';
import { dropCheck, findNode, topLevelIds, walk, type DropRefusal, type DropWhere } from '../model/tree';
import { clipActions } from './clip';

/** Zone d'un élément où l'on peut déposer : son cadre, l'axe de ses voisins et le côté de l'élément d'avant. */
interface DropZone {
  id: string;
  box: { x: number; y: number; w: number; h: number };
  axis: 'x' | 'y';
  /** L'élément d'avant est du côté des petites coordonnées. */
  beforeLow: boolean;
  /** Barre d'un tableau : on dépose seulement dessous (dans le tableau). */
  bus: boolean;
}

/** Glisser-déposer en cours : éléments déplacés, cible et raison d'un refus. */
interface NodeDrag {
  ids: string[];
  target: { zone: DropZone; where: DropWhere } | null;
  refusal: DropRefusal | null;
}

/** Part du cadre, de chaque côté, qui dépose avant ou après l'élément (le reste : dessous). */
const EDGE = 0.25;

export function UnifilarView() {
  const project = useStore((s) => s.project);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const fileName = useStore((s) => s.fileName);
  const t = useStore((s) => s.t);
  const setMeta = useStore((s) => s.setMeta);
  const { labelFn, byNode } = useDerived();
  const chain = useChain();
  const [adding, setAdding] = useState<{ node: ElNode; at: { x: number; y: number }; group?: string[] } | null>(null);
  const openAdd = (e: React.MouseEvent, node: ElNode) => {
    e.preventDefault();
    // Clic droit sur un élément de la sélection multiple : les actions portent sur tout le groupe
    const group = useNodeGroup.getState().ids;
    if (group.length > 1 && group.includes(node.id)) return setAdding({ node, at: { x: e.clientX, y: e.clientY }, group });
    select(node.id);
    setAdding({ node, at: { x: e.clientX, y: e.clientY } });
  };
  const empties = useMemo(() => emptyCircuits(project), [project]);
  const [reorg, setReorg] = useState(false);
  const hasBoard = useMemo(() => realBoards(project).length > 0, [project]);
  const inChain = (id?: string) => (id && chain.has(id) && id !== selectedId ? ' chain' : '');
  // Sélection multiple (Ctrl, Cmd ou Maj + clic, cadre), partagée avec le tableau
  const groupIds = useNodeGroup((g) => g.ids);
  const groupSet = new Set(groupIds);
  const isSel = (id?: string) => !!id && (id === selectedId || groupSet.has(id));
  /** Élément coupé (en attente de collage) ou en cours de déplacement : grisé. */
  const moving = (id: string) => (cutSet.has(id) || drag?.ids.includes(id) ? ' cut' : '');
  const pick = (e: React.MouseEvent, id: string) => {
    if (justDragged.current) return;
    if (additive(e)) toggleInSelection(id);
    else select(id);
  };
  /** Cadre de sélection (Ctrl ou Maj + glisser depuis une zone vide) ; `base` : sélection avant le cadre. */
  const [frame, setFrame] = useState<{ a: Pt; b: Pt; base: string[] } | null>(null);
  const up = project.meta.unifilarDirection !== 'down';

  const layout = useMemo(() => layoutUnifilar(project.roots, labelFn, { up }), [project.roots, labelFn, up]);

  // Glisser-déposer (souris ou stylet) : appui sur un élément, puis déplacement de plus de quelques pixels
  const clipboard = useStore((s) => s.clipboard);
  const dropNote = useStore((s) => s.dropNote);
  const cutSet = new Set(clipboard?.mode === 'cut' ? clipboard.ids : []);
  const press = useRef<{ id: string; sx: number; sy: number; pointerId: number } | null>(null);
  /** Un glisser vient de finir : le clic qui peut suivre ne change pas la sélection. */
  const justDragged = useRef(false);
  const [drag, setDrag] = useState<NodeDrag | null>(null);
  const zones = useMemo(() => {
    const parentOf = new Map<string, ElNode>();
    for (const { node, parent } of walk(project.roots)) if (parent) parentOf.set(node.id, parent);
    /** Axe et sens des voisins d'après leur position dans le schéma ; `def` sans voisin placé. */
    const sides = (id: string, def: 'x' | 'y'): Pick<DropZone, 'axis' | 'beforeLow'> => {
      const sibs = (parentOf.get(id)?.children ?? []).filter((c) => layout.pos.has(c.id));
      const i = sibs.findIndex((c) => c.id === id);
      if (sibs.length < 2 || i < 0) return { axis: def, beforeLow: true };
      const a = layout.pos.get(id)!;
      const b = layout.pos.get(sibs[i > 0 ? i - 1 : i + 1].id)!;
      const axis = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'x' : 'y';
      const toward = b[axis] < a[axis];
      return { axis, beforeLow: i > 0 ? toward : !toward };
    };
    const out: DropZone[] = [];
    for (const p of layout.prims) {
      if (p.t === 'sym') {
        const s = symbolSize(p.node, p.orient);
        const box = p.orient === 'v' ? { x: p.x - s.w / 2 - 4, y: p.y, w: s.w + 8, h: s.h } : { x: p.x - 2, y: p.y - s.h / 2 - 2, w: s.w + 4, h: s.h + 4 };
        out.push({ id: p.node.id, box, ...sides(p.node.id, p.orient === 'v' ? 'x' : 'y'), bus: false });
      } else if (p.t === 'bus') out.push({ id: p.node.id, box: { x: p.x1, y: p.y - 6, w: p.x2 - p.x1, h: 12 }, axis: 'x', beforeLow: true, bus: true });
    }
    return out;
  }, [layout, project.roots]);

  /** Cible sous le point du dessin `q` pour les éléments `ids` : zone visée, puis l'autre choix s'il est seul permis. */
  const dropAt = (q: Pt, ids: string[]): Pick<NodeDrag, 'target' | 'refusal'> => {
    const inside = (z: DropZone) => q.x >= z.box.x && q.x <= z.box.x + z.box.w && q.y >= z.box.y && q.y <= z.box.y + z.box.h;
    const zone = zones.filter(inside).sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0];
    if (!zone) return { target: null, refusal: null };
    const roots = project.roots;
    // Sur un élément déplacé (ou en dessous) : pas de cible
    if (ids.some((id) => { const n = findNode(roots, id); return n && findNode([n], zone.id); })) return { target: null, refusal: null };
    const kinds = ids.map((id) => findNode(roots, id)?.kind).filter((k): k is ElNode['kind'] => !!k);
    const f = zone.axis === 'x' ? (q.x - zone.box.x) / zone.box.w : (q.y - zone.box.y) / zone.box.h;
    const lowSide: DropWhere = zone.beforeLow ? 'before' : 'after';
    const highSide: DropWhere = zone.beforeLow ? 'after' : 'before';
    const near: DropWhere = f < 0.5 ? lowSide : highSide;
    const aimed: DropWhere = zone.bus ? 'in' : f < EDGE ? lowSide : f > 1 - EDGE ? highSide : 'in';
    const check = (w: DropWhere) => dropCheck(roots, kinds, zone.id, w, ids).refusal;
    const first = check(aimed);
    if (!first) return { target: { zone, where: aimed }, refusal: null };
    // Au milieu d'une prise, on ne peut pas aller dessous : à côté ; au bord d'un câble, on ne peut pas aller à côté : dessous
    const other: DropWhere | null = zone.bus ? null : aimed === 'in' ? near : 'in';
    if (other && !check(other)) return { target: { zone, where: other }, refusal: null };
    return { target: { zone, where: aimed }, refusal: first };
  };

  // Échap pendant le glisser : abandon (avant le raccourci général, qui viderait la sélection)
  useEffect(() => {
    if (!drag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      press.current = null;
      justDragged.current = true;
      setDrag(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [drag]);
  // Au doigt, l'appui long sur un élément ouvre le menu « Ajouter » (comme le clic droit)
  const pz = usePanZoom({ w: layout.w, h: layout.h }, fileName + '|' + project.roots[0]?.id + '|' + up, { holdMenu: true });
  const coarse = useCoarsePointer();
  const colorsOn = useCircuitColorsOn();
  const cmap = useMemo(() => (colorsOn ? circuitColorMap(project.roots) : null), [colorsOn, project.roots]);
  /** Couleur du circuit d'un élément (option « Couleurs des circuits »). */
  const cc = (id?: string): { className: string; style?: React.CSSProperties } => {
    const c = id ? cmap?.get(id) : undefined;
    return c ? { className: ' cc', style: { '--cc': c.color } as React.CSSProperties } : { className: '' };
  };

  // Lien plan ↔ unifilaire : centrer sur l'élément sélectionné
  useEffect(() => {
    if (!selectedId) return;
    const p = layout.pos.get(selectedId);
    if (p) pz.reveal(p.x, p.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div className="canvas-wrap">
      {adding && <AddMenu node={adding.node} at={adding.at} actions={[...clipActions(adding.node.id, adding.group), ...(adding.group ? groupActions(adding.group) : nodeActions(adding.node, 'unifilar'))]}
          noAdd={!!adding.group} onClose={() => setAdding(null)} />}
      <div className="canvas-hint">
        {t(coarse ? 'add.hintTouch' : 'add.hint')}
        {/* Valeurs non confirmées marquées « ? » (ADR-0010) */}
        {labelFn.marked && <span className="marks-legend"> · {t('marks.legend')}</span>}
        {/* Dépôt ou collage refusé : pourquoi */}
        {(drag?.refusal ?? dropNote) && (
          <span className="drop-note" role="status">
            {' · '}
            {refusalText(drag?.refusal ?? dropNote!, t)}
          </span>
        )}
      </div>
      <div className="canvas-tools">
        <button onClick={pz.fit} aria-label={t('action.zoomFit')} title={t('action.zoomFit')}>
          <ToolLabel icon={<Maximize />} long={t('action.zoomFit')} />
        </button>
        <button
          onClick={() => setMeta({ unifilarDirection: up ? 'down' : 'up' })}
          aria-label={t(up ? 'unifilar.dirUp' : 'unifilar.dirDown')}
          title={t(up ? 'unifilar.dirDown' : 'unifilar.dirUp')}
        >
          <ToolLabel icon={up ? <ArrowUp /> : <ArrowDown />} long={t(up ? 'unifilar.dirUp' : 'unifilar.dirDown')} short={t('unifilar.dirShort')} />
        </button>
        <CircuitColorsToggle />
        {/* Circuits restés sans rien d'alimenté (prises supprimées…) : les retirer en une étape d'annulation */}
        {empties.length > 0 && (
          <button onClick={() => useStore.getState().applyProject(removeEmptyCircuits)} title={empties.map((n) => labelFn.title(n)).join(', ')}>
            {t('unifilar.removeEmpty', { n: empties.length })}
          </button>
        )}
        {/* Découpage des circuits d'après le plan : aperçu avant / après, puis une étape d'annulation */}
        {hasBoard && (
          <button onClick={() => setReorg(true)} aria-label={t('reorg.button')} title={t('reorg.button')}>
            <ToolLabel long={t('reorg.button')} short={t('reorg.short')} />
          </button>
        )}
      </div>
      {cmap && <CircuitLegend map={cmap} />}
      {reorg && <ReorganizeDialog onClose={() => setReorg(false)} />}
      <svg
        ref={pz.svgRef}
        className={'canvas unifilar' + (selectedId || groupIds.length ? ' has-sel' : '') + (pz.panning ? ' panning' : '') + (drag ? ' dragging' + (drag.refusal ? ' no-drop' : '') : '')}
        viewBox={`${pz.vb.x} ${pz.vb.y} ${pz.vb.w} ${pz.vb.h}`}
        onPointerDown={(e) => {
          justDragged.current = false;
          if (dropNote) useStore.setState({ dropNote: null });
          // Appui sur un élément, à la souris ou au stylet : glisser le déplace (au doigt, glisser déplace la vue)
          const hitId = (e.target as Element).closest('[data-node]')?.getAttribute('data-node');
          if (e.button === 0 && !additive(e) && hitId && e.pointerType !== 'touch') {
            press.current = { id: hitId, sx: e.clientX, sy: e.clientY, pointerId: e.pointerId };
            // Appui long immobile : la vue se déplace, comme avant
            pz.armLongPress(e, () => (press.current = null));
            return;
          }
          if (e.button === 0 && additive(e) && !(e.target as Element).closest('.hit')) {
            const p = pz.toSvg(e.clientX, e.clientY);
            setFrame({ a: p, b: p, base: currentIds() });
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            return;
          }
          pz.onPointerDown(e, true);
        }}
        onPointerMove={(e) => {
          if (frame) return setFrame({ ...frame, b: pz.toSvg(e.clientX, e.clientY) });
          if (drag) return setDrag({ ...drag, ...dropAt(pz.toSvg(e.clientX, e.clientY), drag.ids) });
          pz.onPointerMove(e);
          const pr = press.current;
          if (pr && pr.pointerId === e.pointerId && Math.abs(e.clientX - pr.sx) + Math.abs(e.clientY - pr.sy) > 5) {
            press.current = null;
            // Élément de la sélection : toute la sélection suit ; sinon, l'élément seul (qui devient la sélection)
            const sel = currentIds();
            const ids = topLevelIds(project.roots, sel.includes(pr.id) ? sel : [pr.id]).filter((id) => id !== project.roots[0]?.id);
            if (!sel.includes(pr.id)) select(pr.id);
            if (!ids.length) return;
            try {
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
            } catch {
              /* pointeur déjà relâché */
            }
            setDrag({ ids, ...dropAt(pz.toSvg(e.clientX, e.clientY), ids) });
          }
        }}
        onPointerUp={(e) => {
          if (drag) {
            if (drag.target && !drag.refusal) useStore.getState().moveTo(drag.ids, drag.target.zone.id, drag.target.where);
            else if (drag.refusal) useStore.setState({ dropNote: drag.refusal });
            justDragged.current = true;
            setDrag(null);
            pz.onPointerUp();
            return;
          }
          press.current = null;
          // Glisser abandonné (Échap) : relâcher ne désélectionne pas
          if (justDragged.current) return void pz.onPointerUp();
          if (frame) {
            const x0 = Math.min(frame.a.x, frame.b.x);
            const x1 = Math.max(frame.a.x, frame.b.x);
            const y0 = Math.min(frame.a.y, frame.b.y);
            const y1 = Math.max(frame.a.y, frame.b.y);
            const inside = [...layout.pos].filter(([, q]) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1).map(([id]) => id);
            if (inside.length) setSelection([...frame.base, ...inside]);
            setFrame(null);
            return;
          }
          const moved = pz.onPointerUp();
          // Clic hors d'un élément : désélectionner (un clic sur un texte d'élément le resélectionne ensuite)
          if (!moved && !(e.target as Element).closest('.hit')) {
            select(null);
            useNodeGroup.getState().clear();
          }
        }}
      >
        <rect data-bg="1" x={pz.vb.x - 1e5} y={pz.vb.y - 1e5} width={2e5 + pz.vb.w} height={2e5 + pz.vb.h} className="canvas-bg" />
        {layout.prims.map((p, i) => {
          switch (p.t) {
            case 'line':
              return (
                <line
                  key={i}
                  x1={p.x1}
                  y1={p.y1}
                  x2={p.x2}
                  y2={p.y2}
                  className={'wire' + (p.n && chain.has(p.n) ? ' chain' : '') + cc(p.n).className}
                  style={{ ...(p.w ? { strokeWidth: p.w } : {}), ...cc(p.n).style }}
                />
              );
            case 'bus':
              return (
                <g key={i} data-node={p.node.id} className={'hit' + (isSel(p.node.id) ? ' selected' : '') + inChain(p.node.id) + moving(p.node.id)} onClick={(e) => pick(e, p.node.id)} onContextMenu={(e) => openAdd(e, p.node)}>
                  <line x1={p.x1} y1={p.y} x2={p.x2} y2={p.y} className="bus" />
                  <rect x={p.x1} y={p.y - 6} width={p.x2 - p.x1} height={12} className="hitbox" />
                </g>
              );
            case 'text':
              return (
                <text
                  key={i}
                  x={p.x}
                  y={p.y}
                  fontSize={p.size ?? 10}
                  textAnchor={p.anchor ?? 'start'}
                  className={(p.bold ? 'bold ' : '') + (p.muted ? 'muted ' : '') + (isSel(p.nodeId) ? 'sel-text' : '') + inChain(p.nodeId) + (p.bold ? cc(p.nodeId).className : '')}
                  onClick={p.nodeId ? (e) => pick(e, p.nodeId!) : undefined}
                  style={p.nodeId ? { cursor: 'pointer', ...(p.bold ? cc(p.nodeId).style : {}) } : undefined}
                >
                  {p.text}
                </text>
              );
            case 'sym': {
              const s = symbolSize(p.node, p.orient);
              const fs = byNode.get(p.node.id);
              const sev = fs?.some((f) => f.severity === 'error') ? 'error' : fs?.some((f) => f.severity === 'warning') ? 'warning' : null;
              const box = p.orient === 'v' ? { x: -s.w / 2 - 4, y: 0, w: s.w + 8, h: s.h } : { x: -2, y: -s.h / 2 - 2, w: s.w + 4, h: s.h + 4 };
              return (
                <g
                  key={i}
                  data-node={p.node.id}
                  transform={`translate(${p.x},${p.y})`}
                  className={'hit sym' + (isSel(p.node.id) ? ' selected' : '') + inChain(p.node.id) + cc(p.node.id).className + moving(p.node.id)}
                  style={cc(p.node.id).style}
                  onClick={(e) => pick(e, p.node.id)}
                  onContextMenu={(e) => openAdd(e, p.node)}
                >
                  <rect x={box.x} y={box.y} width={box.w} height={box.h} className="hitbox" />
                  <Symbol node={p.node} orient={p.orient} up={p.up} />
                  {sev && <circle cx={box.x + box.w} cy={box.y} r={4} className={'mark ' + sev} />}
                </g>
              );
            }
          }
        })}
        {drag?.target && <DropMark target={drag.target} bad={!!drag.refusal} />}
        {frame && (
          <rect
            x={Math.min(frame.a.x, frame.b.x)}
            y={Math.min(frame.a.y, frame.b.y)}
            width={Math.abs(frame.b.x - frame.a.x)}
            height={Math.abs(frame.b.y - frame.a.y)}
            className="sel-frame"
          />
        )}
      </svg>
    </div>
  );
}

/** Texte de la raison d'un dépôt refusé. */
function refusalText(r: DropRefusal, t: (k: string, p?: Record<string, string | number>) => string): string {
  return t(r.key, r.key === 'drop.kind' ? { child: t('kind.' + r.child), parent: t('kind.' + r.parent) } : undefined);
}

/** Indicateur de dépôt : cadre autour de la cible (dessous), trait entre deux voisins (avant, après) ; rouge si refusé. */
function DropMark({ target, bad }: { target: NonNullable<NodeDrag['target']>; bad: boolean }) {
  const { zone, where } = target;
  const b = zone.box;
  const cls = 'drop-mark' + (bad ? ' bad' : '');
  if (where === 'in') return <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} rx={3} className={cls} data-drop="in" />;
  const low = (where === 'before') === zone.beforeLow;
  if (zone.axis === 'x') {
    const x = low ? b.x - 3 : b.x + b.w + 3;
    return <line x1={x} y1={b.y - 4} x2={x} y2={b.y + b.h + 4} className={cls + ' line'} data-drop={where} />;
  }
  const y = low ? b.y - 3 : b.y + b.h + 3;
  return <line x1={b.x - 4} y1={y} x2={b.x + b.w + 4} y2={y} className={cls + ' line'} data-drop={where} />;
}
