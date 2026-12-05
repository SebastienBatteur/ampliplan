import { useEffect, useMemo, useState } from 'react';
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
import { emptyCircuits, removeEmptyCircuits } from '../model/cleanup';
import { ReorganizeDialog } from './ReorganizeDialog';
import { realBoards } from '../plan/roomWiring';
import { additive, currentIds, setSelection, toggleInSelection, useNodeGroup } from './nodeGroup';
import type { Pt } from '../model/types';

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
  const pick = (e: React.MouseEvent, id: string) => (additive(e) ? toggleInSelection(id) : select(id));
  /** Cadre de sélection (Ctrl ou Maj + glisser depuis une zone vide) ; `base` : sélection avant le cadre. */
  const [frame, setFrame] = useState<{ a: Pt; b: Pt; base: string[] } | null>(null);
  const up = project.meta.unifilarDirection !== 'down';

  const layout = useMemo(() => layoutUnifilar(project.roots, labelFn, { up }), [project.roots, labelFn, up]);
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
      {adding && <AddMenu node={adding.node} at={adding.at} actions={adding.group ? groupActions(adding.group) : nodeActions(adding.node, 'unifilar')}
          noAdd={!!adding.group} onClose={() => setAdding(null)} />}
      <div className="canvas-hint">
        {t(coarse ? 'add.hintTouch' : 'add.hint')}
        {/* Valeurs non confirmées marquées « ? » (ADR-0010) */}
        {labelFn.marked && <span className="marks-legend"> · {t('marks.legend')}</span>}
      </div>
      <div className="canvas-tools">
        <button onClick={pz.fit}>{t('action.zoomFit')}</button>
        <button onClick={() => setMeta({ unifilarDirection: up ? 'down' : 'up' })} title={t(up ? 'unifilar.dirDown' : 'unifilar.dirUp')}>
          {t(up ? 'unifilar.dirUp' : 'unifilar.dirDown')}
        </button>
        <CircuitColorsToggle />
        {/* Circuits restés sans rien d'alimenté (prises supprimées…) : les retirer en une étape d'annulation */}
        {empties.length > 0 && (
          <button onClick={() => useStore.getState().applyProject(removeEmptyCircuits)} title={empties.map((n) => labelFn.title(n)).join(', ')}>
            {t('unifilar.removeEmpty', { n: empties.length })}
          </button>
        )}
        {/* Découpage des circuits d'après le plan : aperçu avant / après, puis une étape d'annulation */}
        {hasBoard && <button onClick={() => setReorg(true)}>{t('reorg.button')}</button>}
      </div>
      {cmap && <CircuitLegend map={cmap} />}
      {reorg && <ReorganizeDialog onClose={() => setReorg(false)} />}
      <svg
        ref={pz.svgRef}
        className={'canvas unifilar' + (selectedId || groupIds.length ? ' has-sel' : '') + (pz.panning ? ' panning' : '')}
        viewBox={`${pz.vb.x} ${pz.vb.y} ${pz.vb.w} ${pz.vb.h}`}
        onPointerDown={(e) => {
          if (e.button === 0 && additive(e) && !(e.target as Element).closest('.hit')) {
            const p = pz.toSvg(e.clientX, e.clientY);
            setFrame({ a: p, b: p, base: currentIds() });
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            return;
          }
          pz.onPointerDown(e, true);
        }}
        onPointerMove={(e) => {
          if (frame) setFrame({ ...frame, b: pz.toSvg(e.clientX, e.clientY) });
          else pz.onPointerMove(e);
        }}
        onPointerUp={(e) => {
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
                <g key={i} className={'hit' + (isSel(p.node.id) ? ' selected' : '') + inChain(p.node.id)} onClick={(e) => pick(e, p.node.id)} onContextMenu={(e) => openAdd(e, p.node)}>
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
                  className={'hit sym' + (isSel(p.node.id) ? ' selected' : '') + inChain(p.node.id) + cc(p.node.id).className}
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
