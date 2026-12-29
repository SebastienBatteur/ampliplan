import { ChevronDown, ChevronRight, ChevronUp, Maximize, RotateCcw, RotateCw, X } from 'lucide-react';
import { NumberField } from './NumberField';
import { askChoice, askConfirm, askText, showMessage } from './appDialog';
import { AddMenu } from './AddMenu';
import { useEffect, useRef, useState, useMemo } from 'react';
import { usePlanGroup } from './nodeGroup';
import { useStore } from '../store';
import { useChain, useDerived } from './derived';
import { ToolLabel } from './ToolLabel';
import { usePanZoom } from './usePanZoom';
import { useCoarsePointer } from './touch';
import { isWallMounted, Symbol, symbolSize } from '../unifilar/symbols';
import type { ElNode, PlanPage, Pt, Room } from '../model/types';
import { createNode, uid } from '../model/tree';
import { isSurveyPart } from '../rules';
import { photoAdviceText } from './PhotoAdvice';
import {
  alignBackground,
  inRotatedRect,
  dist,
  moveWallEnd,
  moveWallEndAlone,
  nearestWall,
  openingOnWall,
  parseLength,
  project,
  scaleBackground,
  scalePage,
  sharedEndNear,
  slideOpening,
  snapPoint,
  translateWall,
} from '../plan/geometry';
import { PlanItemPanel } from './PlanItemPanel';
import { usePlanUi, type PlanTool } from './planUi';
import { PlanAddDialog } from './PlanAddDialog';
import { chainLinks } from '../plan/chainLinks';
import { groupActions, nodeActions, type MenuAction } from './nodeActions';
import { FURNITURE, FurnitureShape } from '../plan/furniture';
import { BATH_V2_MM, fixturesIn, inletOf, SHOWER_V1_MM, toLocal, toWorld, volumePaths } from '../plan/bathVolumes';
import { FurnitureCatalog } from '../plan/FurnitureCatalog';
import { DxfError } from '../io/dxf';
import { readBackground } from '../io/background';
import { pickFile } from '../io/files';
import { importErrorText } from '../io/limits';
import { parseSize } from '../plan/trace';
import { rectifyBackground, tracePlan } from '../plan/traceImage';
import { BusyBar, nextPaint } from './BusyBar';
import { AssetImage } from '../format/AssetImage';
import { matchesNow, SHORT_LANDSCAPE_QUERY } from './PropsSheet';
import { circuitColorMap, useCircuitColorsOn } from './circuitColors';
import { CircuitColorsToggle, CircuitLegend } from './CircuitLegend';
import { removeEquipment } from '../plan/roomEquipment';
import { copyItem, copyNode, getPlanClip, pasteClip, setPlanClip, type PasteResult } from '../plan/planClipboard';
import { clockwise, detectRoom, interiorPoint, overlapRatio, pointInPolygon, polygonArea } from '../plan/roomZone';
import { roomTypeOf } from '../plan/roomKit';
import {
  addPicks,
  copyGroup,
  deleteGroup,
  groupWalls,
  pasteGroup,
  pickKey,
  picksInFrame,
  rotateGroup,
  setGroupWallThickness,
  togglePick,
  translateGroup,
  unplaceGroup,
  validPicks,
  type PlanPick,
} from '../plan/planGroup';
import { BG_DEFAULT_W } from './startDocuments';

/** Échelle des symboles sur le plan (unités symbole → mm). */
export const S = 12;
/** Plus petite pièce tracée à la main (mm², 0,25 m²) : en dessous, points alignés ou clic par erreur. */
const MIN_ROOM_AREA = 250_000;

type Tool = PlanTool;
export type PlanSel = { type: 'wall' | 'opening' | 'label' | 'image' | 'furniture' | 'room'; index: number } | null;
/** Glisser d'un élément du plan : la page d'origine est gardée pour annuler en une étape. */
// handle : extrémité d'un mur ('a', 'b') ou coin d'une pièce (rang dans le contour)
type ItemDrag = { sel: NonNullable<PlanSel>; handle?: 'a' | 'b' | 'inlet' | number; start: Pt; orig: PlanPage; moved: boolean; alone?: boolean };

export function PlanSymbol({ node, selected, sev, chain }: { node: ElNode; selected: boolean; sev: string | null; chain?: boolean }) {
  // Tous les éléments ont un symbole de plan (tableau 2.23), sauf la protection : simple étiquette.
  if (node.kind === 'protection') {
    return (
      <g className={'hit sym' + (selected ? ' selected' : chain ? ' chain' : '')}>
        <rect x={-20} y={-12} width={40} height={24} className="bg" />
        <text x={0} y={4} textAnchor="middle" fontSize={10}>
          P
        </text>
        {sev && <circle cx={20} cy={-12} r={4} className={'mark ' + sev} />}
      </g>
    );
  }
  const s = symbolSize(node, 'h');
  return (
    <g className={'hit sym' + (selected ? ' selected' : chain ? ' chain' : '')} transform={`translate(${-s.w / 2},0)`}>
      <rect x={-2} y={-s.h / 2 - 2} width={s.w + 4} height={s.h + 4} className="hitbox" />
      <Symbol node={node} orient="h" bare={!isWallMounted(node)} />
      {sev && <circle cx={s.w + 2} cy={-s.h / 2 - 2} r={4} className={'mark ' + sev} />}
    </g>
  );
}

/**
 * Volumes de la salle de bain (RGIE 7.1.3.2, vue de dessus) d'après la baignoire ou la douche dessinée, limités aux
 * murs de la pièce : volumes 0 et 1 plus foncés, volume 2 (baignoire) plus clair ; point de l'arrivée d'eau d'une
 * douche (pointillé : supposé au milieu du dos). À l'écran seulement.
 */
function BathVolumes({ page }: { page: PlanPage }) {
  const t = useStore((s) => s.t);
  return (
    <g className="bath-volumes">
      {(page.rooms ?? []).map((r) => {
        const fx = r.polygon.length >= 3 ? fixturesIn(page, r) : [];
        if (!fx.length) return null;
        const clip = 'bv-' + r.id;
        return (
          <g key={r.id}>
            <clipPath id={clip}>
              <polygon points={r.polygon.map((p) => `${p.x},${p.y}`).join(' ')} />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              {(({ v01, v2 }) => (
                <>
                  <path d={v2} className="bath-v2" />
                  <path d={v01} className="bath-v1" />
                </>
              ))(volumePaths(page, r))}
            </g>
            {fx.map((f) => {
              const label = (q: Pt, text: string, key: string) => {
                const w = toWorld(f, q);
                return (
                  <text key={key} x={w.x} y={w.y} fontSize={160} textAnchor="middle" className="bath-label">
                    {text}
                  </text>
                );
              };
              if (f.kind === 'bathtub')
                return (
                  <g key={'l' + f.id}>
                    {label({ x: 0, y: 60 }, t('bath.v01'), 'a')}
                    {label({ x: 0, y: f.h / 2 + BATH_V2_MM / 2 + 60 }, t('bath.v2'), 'b')}
                  </g>
                );
              const inlet = inletOf(f);
              const w = toWorld(f, inlet.at);
              return (
                <g key={'l' + f.id}>
                  {label({ x: inlet.at.x, y: inlet.at.y + (inlet.at.y < 0 ? 1 : -1) * SHOWER_V1_MM * 0.6 }, t('bath.v01'), 'a')}
                  <circle cx={w.x} cy={w.y} r={70} className={'bath-inlet' + (inlet.assumed ? ' assumed' : '')}>
                    <title>{t(inlet.assumed ? 'bath.inletAssumed' : 'bath.inlet')}</title>
                  </circle>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

export function Walls({ page, sel, multi, volumes }: { page: PlanPage; sel: PlanSel; multi?: Set<string>; volumes?: boolean }) {
  // Élément sélectionné seul, ou dans une sélection multiple (clés de src/plan/planGroup.ts)
  const on = (type: NonNullable<PlanSel>['type'], i: number) => (sel?.type === type && sel.index === i) || !!multi?.has(type + ':' + i);
  return (
    <g>
      {page.images.map((im, i) => (
        <AssetImage
          key={'i' + i}
          href={im.href}
          x={im.center.x - im.w / 2}
          y={im.center.y - im.h / 2}
          width={im.w}
          height={im.h}
          opacity={im.opacity ?? (im.background ? 0.45 : 0.6)}
          preserveAspectRatio="none"
          transform={`rotate(${im.angle} ${im.center.x} ${im.center.y})`}
          style={{ pointerEvents: 'none' }}
          className={on('image', i) ? 'sel-image' : undefined}
        />
      ))}
      <g className="rooms">
        {(page.rooms ?? []).map((r, i) => {
          if (r.polygon.length < 3) return null;
          const c = interiorPoint(r.polygon);
          const fs = 220;
          // Nom déjà écrit sur le plan (texte de pièce dans le contour) : pas répété
          const named = page.labels.some((l) => l.text.trim().toLowerCase() === r.name.trim().toLowerCase() && pointInPolygon(l.pos, r.polygon));
          return (
            <g key={r.id} className={'plan-room' + (sel?.type === 'room' && sel.index === i ? ' sel' : '')}>
              <polygon points={r.polygon.map((p) => `${p.x},${p.y}`).join(' ')} />
              {!named && r.name && (
                <text x={c.x} y={c.y} fontSize={fs} textAnchor="middle" className="room-label">
                  {r.name}
                </text>
              )}
              <text x={c.x} y={c.y + fs * (named ? 0.4 : 1.2)} fontSize={fs * 0.7} textAnchor="middle" className="room-area">
                {(polygonArea(r.polygon) / 1e6).toFixed(1).replace('.', ',')} m²
              </text>
            </g>
          );
        })}
      </g>
      {volumes && <BathVolumes page={page} />}
      <g className="furniture">
        {(page.furniture ?? []).map((f, i) => (
          <g
            key={f.id}
            transform={`translate(${f.center.x},${f.center.y}) rotate(${f.angle})`}
            className={on('furniture', i) ? 'sel' : undefined}
          >
            <FurnitureShape kind={f.kind} w={f.w} h={f.h} />
          </g>
        ))}
      </g>
      {page.walls.map((w, i) => (
        <line
          key={'w' + i}
          x1={w.a.x}
          y1={w.a.y}
          x2={w.b.x}
          y2={w.b.y}
          style={{ strokeWidth: w.thickness }}
          className={'wall' + (on('wall', i) ? ' sel' : '')}
        />
      ))}
      {page.rects.map((r, i) => (
        <rect key={'r' + i} x={r.center.x - r.w / 2} y={r.center.y - r.h / 2} width={r.w} height={r.h} transform={`rotate(${r.angle} ${r.center.x} ${r.center.y})`} className="plan-rect" />
      ))}
      {page.openings.map((o, i) => {
        const len = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y);
        const ang = (Math.atan2(o.b.y - o.a.y, o.b.x - o.a.x) * 180) / Math.PI;
        const th = o.width ?? 150;
        const selected = on('opening', i);
        if (o.kind === 'stairs') {
          const steps = Math.max(3, Math.round(len / 250));
          return (
            <g key={'o' + i} transform={`translate(${o.a.x},${o.a.y}) rotate(${ang})`} className={'plan-thin' + (selected ? ' sel' : '')}>
              <rect x={0} y={-th / 2} width={len} height={th} />
              {Array.from({ length: steps }).map((_, k) => (
                <line key={k} x1={(len / steps) * k} y1={-th / 2} x2={(len / steps) * k} y2={th / 2} />
              ))}
            </g>
          );
        }
        // Charnière en a (ou en b si `mirrored`) ; 'left' : le battant s'ouvre du côté -y local, 'right' : +y.
        const side = o.hinge === 'right' ? 1 : -1;
        const hx = o.mirrored ? len : 0;
        const ex = o.mirrored ? 0 : len;
        const sweep = side < 0 === ex > hx ? 1 : 0;
        return (
          <g key={'o' + i} transform={`translate(${o.a.x},${o.a.y}) rotate(${ang})`} className={selected ? 'sel' : undefined}>
            <rect x={0} y={-th / 2 - 20} width={len} height={th + 40} className="opening-gap" />
            {o.kind === 'window' && (
              <g className="plan-thin">
                <line x1={0} y1={-th / 4} x2={len} y2={-th / 4} />
                <line x1={0} y1={th / 4} x2={len} y2={th / 4} />
              </g>
            )}
            {o.kind === 'door' && (
              <g className="plan-thin">
                <line x1={hx} y1={0} x2={hx} y2={side * len} />
                <path d={`M${hx} ${side * len} A${len} ${len} 0 0 ${sweep} ${ex} 0`} fill="none" strokeDasharray="40 30" />
              </g>
            )}
            {(o.kind === 'doubleDoor' || o.kind === 'frenchDoor') && (
              <g className="plan-thin">
                {/* Deux battants de largeur len/2, charnières aux deux extrémités */}
                <line x1={0} y1={0} x2={0} y2={(side * len) / 2} />
                <path d={`M0 ${(side * len) / 2} A${len / 2} ${len / 2} 0 0 ${side < 0 ? 1 : 0} ${len / 2} 0`} fill="none" strokeDasharray="40 30" />
                <line x1={len} y1={0} x2={len} y2={(side * len) / 2} />
                <path d={`M${len} ${(side * len) / 2} A${len / 2} ${len / 2} 0 0 ${side < 0 ? 0 : 1} ${len / 2} 0`} fill="none" strokeDasharray="40 30" />
                {o.kind === 'frenchDoor' && <line x1={0} y1={0} x2={len} y2={0} />}
              </g>
            )}
            {o.kind === 'garageDoor' && <line x1={0} y1={0} x2={len} y2={0} className="plan-thin" strokeDasharray="80 40" />}
            {o.kind === 'slidingDoor' && (
              <g className="plan-thin" transform={o.mirrored ? `translate(${len},0) scale(-1,1)` : undefined}>
                {/* Baie vitrée coulissante : deux vantaux vitrés qui se chevauchent, flèche du sens de glissement
                    (« mirrored » : elle coulisse dans l'autre sens) */}
                <rect x={0} y={-th / 4 - 15} width={len * 0.55} height={30} />
                <rect x={len * 0.45} y={th / 4 - 15} width={len * 0.55} height={30} />
                <path d={`M${len * 0.2} ${side * th * 0.9} H${len * 0.5} m-60 -40 l60 40 l-60 40`} fill="none" />
              </g>
            )}
          </g>
        );
      })}
      {page.labels.map((l, i) => (
        <text
          key={l.id}
          x={l.pos.x}
          y={l.pos.y}
          fontSize={(l.size ?? 3) * 90}
          className={'room-label' + (on('label', i) ? ' sel-text' : '')}
          textAnchor="middle"
        >
          {l.text}
        </text>
      ))}
    </g>
  );
}

/** Élément de plan sous le pointeur (outil Sélection). */
export function hitTest(page: PlanPage, p: Pt, tol: number): PlanSel {
  for (let i = page.labels.length - 1; i >= 0; i--) {
    const l = page.labels[i];
    const fs = (l.size ?? 3) * 90;
    if (Math.abs(p.x - l.pos.x) < (l.text.length * fs * 0.3 + tol) && p.y < l.pos.y + tol && p.y > l.pos.y - fs - tol) return { type: 'label', index: i };
  }
  for (let i = page.openings.length - 1; i >= 0; i--) {
    const o = page.openings[i];
    if (project(p, o.a, o.b).d < (o.width ?? 150) / 2 + tol) return { type: 'opening', index: i };
    // Porte : clic sur le battant ou dans l'arc d'ouverture (quart de disque côté ouverture)
    if (o.kind === 'door' || o.kind === 'doubleDoor' || o.kind === 'frenchDoor') {
      const len = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y);
      if (!len) continue;
      const ux = (o.b.x - o.a.x) / len;
      const uy = (o.b.y - o.a.y) / len;
      const side = o.hinge === 'right' ? 1 : -1;
      const along = (p.x - o.a.x) * ux + (p.y - o.a.y) * uy; // le long du mur, depuis a
      const across = side * ((p.x - o.a.x) * -uy + (p.y - o.a.y) * ux); // vers le côté d'ouverture
      const hx = o.mirrored ? len : 0;
      const r = o.kind === 'door' ? len : len / 2;
      const inSwing = (h: number) => across > 0 && Math.hypot(along - h, across) < r + tol && (h === 0 ? along > -tol : along < len + tol);
      if (o.kind === 'door' ? inSwing(hx) : inSwing(0) || inSwing(len)) return { type: 'opening', index: i };
    }
  }
  for (let i = page.walls.length - 1; i >= 0; i--) {
    const w = page.walls[i];
    if (project(p, w.a, w.b).d < w.thickness / 2 + tol) return { type: 'wall', index: i };
  }
  const furn = page.furniture ?? [];
  for (let i = furn.length - 1; i >= 0; i--) {
    const f = furn[i];
    if (inRotatedRect(p, f.center, f.w, f.h, f.angle, tol / 2)) return { type: 'furniture', index: i };
  }
  // Meubles importés (images Trikker) : sélectionnables comme le mobilier
  for (let i = page.images.length - 1; i >= 0; i--) {
    const im = page.images[i];
    if (!im.background && inRotatedRect(p, im.center, im.w, im.h, im.angle, tol / 2)) return { type: 'image', index: i };
  }
  const rooms = page.rooms ?? [];
  for (let i = rooms.length - 1; i >= 0; i--) if (rooms[i].polygon.length >= 3 && pointInPolygon(p, rooms[i].polygon)) return { type: 'room', index: i };
  for (let i = page.images.length - 1; i >= 0; i--) {
    const im = page.images[i];
    if (im.background && Math.abs(p.x - im.center.x) < im.w / 2 && Math.abs(p.y - im.center.y) < im.h / 2) return { type: 'image', index: i };
  }
  return null;
}

export function PlanView() {
  const project_ = useStore((s) => s.project);
  const pageIndex = useStore((s) => s.pageIndex);
  const setPage = useStore((s) => s.setPage);
  const selectedId = useStore((s) => s.selectedId);
  const selChain = useChain();
  const select = useStore((s) => s.select);
  const placingId = useStore((s) => s.placingId);
  const { placeSymbol, moveSymbol, startPlacing, rotateSymbol, unplaceSymbol, editPage, addPage, renamePage, deletePage } = useStore.getState();
  const fileName = useStore((s) => s.fileName);
  const t = useStore((s) => s.t);
  const { find, numbering, byNode, labelFn } = useDerived();
  const colorsOn = useCircuitColorsOn();
  const cmap = useMemo(() => (colorsOn ? circuitColorMap(project_.roots) : null), [colorsOn, project_.roots]);

  const page = project_.plan.pages[Math.min(pageIndex, project_.plan.pages.length - 1)];
  // Traits vers les éléments reliés à la sélection (amont et aval posés sur cette page)
  const links = useMemo(() => chainLinks([...project_.roots, ...project_.loose], page, selChain), [project_.roots, project_.loose, page, selChain]);
  const bounds = planBounds(page, project_.plan);
  // Au doigt, l'appui long sur le fond ouvre « Ajouter ici » (comme le clic droit)
  const pz = usePanZoom(bounds, fileName + '|' + page.id, { holdMenu: true });
  const coarse = useCoarsePointer();
  /** Petit écran : outils empilés au-dessus du dessin, repliables (le bouton n'apparaît que là). */
  // Téléphone à l'horizontale : réglages repliés au départ (la hauteur manque)
  const [toolsOpen, setToolsOpen] = useState(() => !matchesNow(SHORT_LANDSCAPE_QUERY));
  const [dragging, setDragging] = useState<{ id: string; pos: Pt; start: Pt; moved: boolean } | null>(null);
  const draggingRef = useRef(dragging);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  draggingRef.current = dragging;

  const tool = usePlanUi((u) => u.tool);
  const setTool = usePlanUi((u) => u.setTool);
  const furnKind = usePlanUi((u) => u.furnKind);
  const elementKind = usePlanUi((u) => u.elementKind);
  const elementVariant = usePlanUi((u) => u.elementVariant);
  const [chain, setChain] = useState<Pt | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [scalePts, setScalePts] = useState<Pt[]>([]);
  /** Outil « Pièce » : contour tracé point par point (zone non fermée par des murs), null hors tracé. */
  const [roomPoly, setRoomPoly] = useState<Pt[] | null>(null);
  const roomStart = useRef<Pt | null>(null);
  const [sel, setSel] = useState<PlanSel>(null);
  // Menu d'un onglet de page (clic droit ou double-clic) : renommer, supprimer
  const [pageMenu, setPageMenu] = useState<{ index: number; x: number; y: number } | null>(null);
  // Largeur des onglets de pages et boutons de droite : la barre d'outils s'arrête avant (pas de chevauchement)
  const toolsRef = useRef<HTMLDivElement>(null);
  const [toolsW, setToolsW] = useState(0);
  useEffect(() => {
    const el = toolsRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setToolsW(Math.ceil(el.getBoundingClientRect().width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /** Sélection multiple (Ctrl, Cmd ou Maj + clic, cadre) : vide hors sélection multiple. */
  const [group, setGroup] = useState<PlanPick[]>([]);
  /** Cadre de sélection en cours (Ctrl ou Maj + glisser depuis une zone vide) ; `base` : sélection avant le cadre. */
  const [frame, setFrame] = useState<{ a: Pt; b: Pt; base: PlanPick[] } | null>(null);
  const [groupDrag, setGroupDrag] = useState<{ start: Pt; orig: PlanPage; moved: boolean } | null>(null);
  /** Clic avec Ctrl ou Maj déjà traité à l'appui : le relâcher ne sélectionne rien d'autre. */
  const skipClick = useRef(false);
  const [thickness, setThickness] = useState(200);
  const [busy, setBusy] = useState(false);
  /** Étape du tracé des murs en cours (barre de chargement). */
  const [traceStep, setTraceStep] = useState<'prepare' | 'ai' | 'detect' | null>(null);
  const [itemDrag, setItemDrag] = useState<ItemDrag | null>(null);
  /** Extrémité de mur à détacher (menu du clic droit) : le prochain glissement de sa poignée ne déplace que ce mur. */
  const [detachEnd, setDetachEnd] = useState<{ index: number; end: 'a' | 'b' } | null>(null);
  // Autre élément sélectionné : l'extrémité choisie n'est plus à détacher
  const selKey = sel ? sel.type + ':' + sel.index : '';
  useEffect(() => setDetachEnd((d) => (d && selKey === 'wall:' + d.index ? d : null)), [selKey]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);
  // Catalogue du mobilier : au doigt, il n'y a pas de « souris qui quitte » ; toucher ailleurs ou Échap le ferme
  const catalogRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!catalogOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !catalogRef.current?.contains(e.target as Node)) setCatalogOpen(false);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close);
    };
  }, [catalogOpen]);
  const [preview, setPreview] = useState<PlanPage | null>(null);
  /** Ajout d'un élément de l'unifilaire à cet endroit du plan (clic droit, ou outil « Élément »). */
  const [adding, setAdding] = useState<{ at: { x: number; y: number }; pos: Pt; actions: MenuAction[]; addForm: boolean } | null>(null);
  // Dernière position du pointeur sur le plan : là où Ctrl+V colle
  const hover = useRef<Pt | null>(null);

  /** Tolérance d'accroche : 12 pixels écran, en mm. */
  const tol = () => {
    const el = pz.svgRef.current;
    const r = el?.getBoundingClientRect();
    return r ? 12 * Math.max(pz.vb.w / r.width, pz.vb.h / r.height) : 100;
  };

  const chooseTool = (tl: Tool) => {
    setTool(tl);
    setChain(null);
    setScalePts([]);
    setRoomPoly(null);
    setSel(null);
    setGroup([]);
    if (placingId) startPlacing(null);
  };

  // Afficher la bonne page quand on sélectionne un élément placé ailleurs
  useEffect(() => {
    if (!selectedId) return;
    setSel(null);
    setGroup([]);
    const pi = project_.plan.pages.findIndex((p) => p.symbols.some((s) => s.nodeId === selectedId));
    if (pi >= 0 && pi !== pageIndex) setPage(pi);
    const sym = project_.plan.pages[pi]?.symbols.find((s) => s.nodeId === selectedId);
    if (sym) pz.reveal(sym.pos.x, sym.pos.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Outil choisi dans la palette de gauche : dessin en cours abandonné, placement annulé
  useEffect(() => {
    setChain(null);
    setScalePts([]);
    // Tracé commencé depuis le menu du clic droit : premier point déjà posé
    setRoomPoly(tool === 'room' && roomStart.current ? [roomStart.current] : null);
    roomStart.current = null;
    if (tool !== 'select') {
      setSel(null);
      setGroup([]);
      if (useStore.getState().placingId) startPlacing(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  // On repart de zéro en changeant de page
  useEffect(() => {
    setChain(null);
    setSel(null);
    setGroup([]);
    setScalePts([]);
    setRoomPoly((r) => (r ? [] : r));
  }, [page.id]);

  const deleteSel = () => {
    if (sel) deleteSelOf(sel);
  };
  const deleteSelOf = (sel: NonNullable<PlanSel>) => {
    // Pièce : ce que « Équiper la pièce » y a ajouté part avec elle, s'il y est encore (une seule étape d'annulation)
    const room = sel.type === 'room' ? (page.rooms ?? [])[sel.index] : undefined;
    if (room?.equipment) {
      const pi = Math.min(pageIndex, useStore.getState().project.plan.pages.length - 1);
      useStore.getState().applyProject((p) => {
        const r = removeEquipment(p, pi, room, 'all', true);
        return { ...r.project, plan: { ...r.project.plan, pages: r.project.plan.pages.map((pg, i) => (i === pi ? { ...pg, rooms: (pg.rooms ?? []).filter((x) => x.id !== room.id) } : pg)) } };
      });
      setSel(null);
      return;
    }
    const key = ({ wall: 'walls', opening: 'openings', label: 'labels', image: 'images', furniture: 'furniture', room: 'rooms' } as const)[sel.type];
    editPage((pg) => ({ ...pg, [key]: ((pg[key] ?? []) as unknown[]).filter((_, i) => i !== sel.index) }));
    setSel(null);
  };

  // ————— Sélection multiple —————
  const groupNow = validPicks(page, group);
  const groupKeys = new Set(groupNow.map(pickKey));
  const groupNodes = new Set(groupNow.flatMap((x) => ('node' in x ? [x.node] : [])));
  // Panneau des propriétés : propriétés communes des éléments de l'installation du groupe
  const groupNodeKey = groupNow.length > 1 ? [...groupNodes].join(',') : '';
  useEffect(() => {
    usePlanGroup.setState({ ids: groupNodeKey ? groupNodeKey.split(',') : [] });
  }, [groupNodeKey]);
  useEffect(() => () => usePlanGroup.setState({ ids: [] }), []);
  const additive = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => e.ctrlKey || e.metaKey || e.shiftKey;
  /** Élément de dessin qui peut entrer dans une sélection multiple (pas une pièce ni le fond de plan). */
  const groupable = (h: PlanSel): h is { type: Exclude<NonNullable<PlanSel>['type'], 'room'>; index: number } =>
    !!h && h.type !== 'room' && !(h.type === 'image' && page.images[h.index]?.background);
  /** Sélection actuelle en liste : un élément sélectionné seul est le point de départ d'une sélection multiple. */
  const currentPicks = (): PlanPick[] => {
    if (groupNow.length) return groupNow;
    const id = useStore.getState().selectedId;
    if (id && page.symbols.some((x) => x.nodeId === id)) return [{ node: id }];
    return groupable(sel) ? [{ type: sel.type, index: sel.index }] : [];
  };
  /** Nouvelle sélection : plusieurs éléments forment un groupe ; un seul est sélectionné comme d'un simple clic. */
  const setPicks = (l: PlanPick[]) => {
    const one = l.length === 1 ? l[0] : null;
    setGroup(l.length > 1 ? l : []);
    setSel(one && !('node' in one) ? one : null);
    select(one && 'node' in one ? one.node : null);
  };
  const deleteGroupNow = () => {
    const picks = groupNow;
    const pi = Math.min(pageIndex, useStore.getState().project.plan.pages.length - 1);
    useStore.getState().applyProject((p) => deleteGroup(p, pi, picks));
    setGroup([]);
  };
  /** Murs de la sélection multiple : une épaisseur pour tous (vide si elles diffèrent, la valeur saisie s'applique à tous). */
  const groupWallThickness = (pg: PlanPage, picks: PlanPick[]) => {
    const walls = groupWalls(picks).flatMap((i) => (pg.walls[i] ? [pg.walls[i]] : []));
    if (!walls.length) return null;
    // Comparées en mm (195 et 200 mm diffèrent), montrées en cm avec décimales
    const mms = [...new Set(walls.map((w) => w.thickness))].sort((x, y) => x - y);
    const cm = (mm: number) => Math.round(mm) / 10;
    return (
      <>
        <label className="field">
          <span>{t('plan.group.wallThickness', { n: walls.length })}</span>
          <NumberField min={3} max={80} value={cm(mms[0])} mixed={mms.length > 1} onCommit={(n) => editPage((p) => setGroupWallThickness(p, picks, Math.round(n * 10)))} />
        </label>
        {mms.length > 1 && <p className="muted small">{t('plan.group.thicknessMixed', { list: mms.map((x) => String(cm(x)).replace('.', ',')).join(' ; ') })}</p>}
      </>
    );
  };
  const inGroup = (x: PlanPick) => groupNow.length > 1 && groupKeys.has(pickKey(x));

  // Clavier : Échap termine le dessin ; Suppr efface l'élément de plan sélectionné.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      // Fenêtre ouverte (question « retirer ou supprimer »…) : Échap est à elle ; Suppr ne fait rien, ni ici ni dans
      // l'appli (pas de seconde question, pas de suppression de l'élément sélectionné derrière la fenêtre)
      if ((e.target as Element).closest?.('[aria-modal="true"]')) {
        if (e.key === 'Delete' || e.key === 'Backspace') e.stopImmediatePropagation();
        return;
      }
      if (e.key === 'Escape' && detachEnd) {
        e.stopImmediatePropagation();
        setDetachEnd(null);
      } else if (e.key === 'Escape' && tool === 'select' && groupNow.length && !chain && !scalePts.length && !roomPoly) {
        // Échap : sélection multiple abandonnée
        e.stopImmediatePropagation();
        setGroup([]);
      } else if (e.key === 'Escape' && (chain || scalePts.length || roomPoly || tool !== 'select')) {
        e.stopImmediatePropagation();
        if (chain) setChain(null);
        else if (roomPoly?.length) setRoomPoly([]);
        else if (scalePts.length) setScalePts([]);
        else setTool('select');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && groupNow.length > 1) {
        e.stopImmediatePropagation();
        e.preventDefault();
        // Éléments de l'installation dans le groupe : supprimer, ou seulement les retirer du plan
        if (groupNodes.size) void removeOrUnplace({ group: groupNow });
        else deleteGroupNow();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !sel && selSymbol) {
        e.stopImmediatePropagation();
        e.preventDefault();
        void removeOrUnplace({ node: selSymbol.nodeId });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.stopImmediatePropagation();
        e.preventDefault();
        deleteSel();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && ['c', 'x', 'v'].includes(e.key.toLowerCase())) {
        // Ctrl+C, Ctrl+X, Ctrl+V : presse-papiers du plan (texte sélectionné dans la page : comportement normal)
        if (window.getSelection()?.toString()) return;
        const k = e.key.toLowerCase();
        if (k === 'v') {
          if (!getPlanClip()) return;
          e.preventDefault();
          pasteAt(hover.current);
          return;
        }
        const tg = current();
        if (!tg) return;
        e.preventDefault();
        if (copySel(tg) && k === 'x') deleteTarget(tg);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  });

  const importBackground = async () => {
    const file = await pickFile('image/*,.pdf,application/pdf,.dxf');
    if (!file) return;
    setBusy(true);
    try {
      const img = await readBackground(file);
      // Plan DXF avec unité : posé directement à sa taille réelle
      const w = img.widthMm ?? BG_DEFAULT_W;
      const h = (img.h / img.w) * w;
      editPage((pg) => ({ ...pg, images: [{ center: { x: w / 2, y: h / 2 }, w, h, angle: 0, href: img.href, background: true }, ...pg.images.filter((i) => !i.background)] }));
      pz.reveal(w / 2, h / 2);
      // Plan déjà dessiné (ex. import Trikker) : on cale la photo dessus ; sinon on la met à l'échelle.
      chooseTool(page.walls.length ? 'align' : img.widthMm ? 'select' : 'scale');
    } catch (err) {
      void showMessage(err instanceof DxfError ? t(`dxf.${err.code}`) : importErrorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  // ————— Copier, couper, coller (plan) —————
  type Target = { node?: string | null; item?: PlanSel; group?: PlanPick[] };
  const current = (): Target | null => {
    if (groupNow.length > 1) return { group: groupNow };
    const id = useStore.getState().selectedId;
    if (id && page.symbols.some((x) => x.nodeId === id)) return { node: id };
    return sel ? { item: sel } : null;
  };
  /** Met l'élément dans le presse-papiers du plan ; faux s'il ne peut pas être copié (élément non posé ici). */
  const copySel = (tg: Target): boolean => {
    const pi = Math.min(pageIndex, project_.plan.pages.length - 1);
    if (tg.group) {
      const g = copyGroup(useStore.getState().project, pi, tg.group);
      if (g) setPlanClip(g);
      return !!g;
    }
    const c = tg.node ? copyNode(useStore.getState().project, pi, tg.node) : tg.item ? copyItem(page, tg.item.type, tg.item.index) : null;
    if (c) setPlanClip(c);
    return !!c;
  };
  const deleteTarget = (tg: Target) => {
    if (tg.group) deleteGroupNow();
    else if (tg.node) useStore.getState().remove(tg.node);
    else if (tg.item) {
      setSel(tg.item);
      deleteSelOf(tg.item);
    }
  };
  /**
   * Suppr ou Retour arrière sur un élément de l'installation posé sur le plan : le supprimer de l'installation, ou
   * seulement le retirer du plan (il reste dans l'unifilaire, « pas encore placé »). Retirer est le choix par défaut.
   */
  const removeOrUnplace = async (tg: { node?: string; group?: PlanPick[] }) => {
    const n = tg.group ? groupNodes.size : 1;
    const total = tg.group?.length ?? 1;
    // Groupe avec aussi des éléments de dessin : Supprimer les efface aussi, Retirer ne touche qu'à l'installation
    const text = total > n ? t('plan.removeAskMixed', { n, total }) : t(n > 1 ? 'plan.removeAskMany' : 'plan.removeAsk', { n });
    const before = useStore.getState().project;
    const choice = await askChoice(text, [
      { value: 'unplace', label: t('plan.unplace') },
      { value: 'delete', label: t('action.delete'), danger: true },
    ]);
    // Projet changé pendant la question (annulation, autre version chargée) : la sélection ne vaut plus, rien n'est fait
    if (useStore.getState().project !== before) return;
    if (choice === 'unplace') {
      if (tg.group) editPage((pg) => unplaceGroup(pg, tg.group!));
      else if (tg.node) unplaceSymbol(tg.node);
    } else if (choice === 'delete') deleteTarget(tg);
  };
  const pasteAt = (at: Pt | null) => {
    const c = getPlanClip();
    if (!c) return;
    const pi = Math.min(pageIndex, project_.plan.pages.length - 1);
    // Sans position (clavier, pointeur hors du plan) : à côté de l'original
    const where = at ?? { x: c.anchor.x + 500, y: c.anchor.y + 500 };
    if (c.kind === 'group') {
      let picks: PlanPick[] = [];
      useStore.getState().applyProject((p) => {
        const g = pasteGroup(p, pi, c, { x: Math.round(where.x), y: Math.round(where.y) });
        picks = g.picks;
        return g.project;
      });
      setPicks(picks);
      return;
    }
    let res: PasteResult | null = null;
    useStore.getState().applyProject((p) => {
      res = pasteClip(p, pi, c, { x: Math.round(where.x), y: Math.round(where.y) });
      return res.project;
    });
    const r = res as PasteResult | null;
    if (r?.nodeId) {
      setSel(null);
      select(r.nodeId);
    } else if (r?.item) {
      select(null);
      setSel(r.item);
    }
  };

  /** Pièce déjà définie à cet endroit (la plus petite si plusieurs se recouvrent). */
  const roomAt = (p: Pt): number => {
    let best = -1;
    (page.rooms ?? []).forEach((r, i) => {
      if (r.polygon.length >= 3 && pointInPolygon(p, r.polygon) && (best < 0 || polygonArea(r.polygon) < polygonArea(page.rooms![best].polygon))) best = i;
    });
    return best;
  };
  const openRoom = (index: number) => {
    setTool('select');
    setRoomPoly(null);
    setSel({ type: 'room', index });
  };

  /** Action sur la pièce au point du clic droit : l'ouvrir si elle existe, la définir si des murs la ferment, sinon tracer. */
  const roomAction = (p: Pt): { label: string; run: () => void } => {
    const i = roomAt(p);
    if (i >= 0) return { label: t('room.menuOpen', { name: page.rooms![i].name || t('plan.item.room') }), run: () => openRoom(i) };
    const poly = detectRoom(page, p);
    if (poly) return { label: t('room.menuDefine'), run: () => void addRoom(poly) };
    return {
      label: t('room.menuTrace'),
      run: () => {
        const q = snapPoint(p, page, tol(), null);
        roomStart.current = q;
        setTool('room');
        setRoomPoly([q]);
      },
    };
  };

  /** Nouvelle pièce : nom (proposé d'après un texte de pièce dans le contour), type reconnu dans le nom. */
  const addRoom = async (pts: Pt[]) => {
    // Double-clic de fin de tracé : points répétés retirés
    const polygon = clockwise(pts.filter((q, i, a) => i === 0 || dist(q, a[i - 1]) > 1));
    if (polygon.length < 3) return;
    // Même pièce déjà définie (second clic, double-clic, contour presque identique) : on l'ouvre au lieu d'en créer une
    // deuxième ; toutes les pièces sont comparées, par leur recouvrement réel
    const twin = (page.rooms ?? []).findIndex((r) => overlapRatio(r.polygon, polygon) >= 0.85);
    if (twin >= 0) return openRoom(twin);
    // Points alignés ou contour minuscule : pas une pièce
    if (polygonArea(polygon) < MIN_ROOM_AREA) {
      void showMessage(t('room.tooSmall'));
      setRoomPoly([]);
      return;
    }
    const label = page.labels.find((l) => pointInPolygon(l.pos, polygon) && roomTypeOf(l.text)) ?? page.labels.find((l) => pointInPolygon(l.pos, polygon));
    const name = await askText(t('room.namePrompt'), label?.text.trim() ?? '');
    if (name === null) return;
    const type = roomTypeOf(name) ?? undefined;
    const room: Room = { id: uid(), name: name.trim(), polygon, ...(type ? { type } : {}), ...(type === 'bathroom' ? { wetRoom: 'yes' as const } : {}) };
    const index = (page.rooms ?? []).length;
    editPage((pg) => ({ ...pg, rooms: [...(pg.rooms ?? []), room] }));
    setRoomPoly(null);
    setTool('select');
    setSel({ type: 'room', index });
  };

  const onClick = (p: Pt) => {
    switch (tool) {
      case 'room': {
        if (roomPoly) {
          const q = snapPoint(p, page, tol(), roomPoly[roomPoly.length - 1] ?? null);
          if (roomPoly.length >= 3 && dist(q, roomPoly[0]) < tol() * 1.5) void addRoom(roomPoly);
          else setRoomPoly([...roomPoly, q]);
          return;
        }
        // Clic dans une pièce déjà définie : on l'ouvre, sans la recréer
        const existing = roomAt(p);
        if (existing >= 0) return openRoom(existing);
        const poly = detectRoom(page, p);
        if (poly) void addRoom(poly);
        else {
          // Zone non fermée (pièce ouverte, plan sans murs) : on trace le contour point par point
          void showMessage(t('room.notClosed'));
          setRoomPoly([]);
        }
        return;
      }
      case 'wall': {
        const q = snapPoint(p, page, tol(), chain);
        if (chain && dist(chain, q) > 1) editPage((pg) => ({ ...pg, walls: [...pg.walls, { a: chain, b: q, thickness }] }));
        setChain(q);
        return;
      }
      case 'door':
      case 'window': {
        const w = nearestWall(p, page, tol());
        if (!w) return;
        const o = openingOnWall(page, w.index, p, tool === 'door' ? 900 : 1200);
        // La porte s'ouvre du côté du mur où l'on a cliqué.
        const cross = (o.b.x - o.a.x) * (p.y - o.a.y) - (o.b.y - o.a.y) * (p.x - o.a.x);
        editPage((pg) => ({ ...pg, openings: [...pg.openings, { kind: tool, ...o, hinge: cross > 0 ? 'right' : 'left' }] }));
        return;
      }
      case 'label': {
        void askText(t('plan.labelPrompt')).then((text) => {
          if (text?.trim()) editPage((pg) => ({ ...pg, labels: [...pg.labels, { id: uid(), text: text.trim(), pos: { x: Math.round(p.x), y: Math.round(p.y) }, size: 3 }] }));
        });
        return;
      }
      case 'scale': {
        // Avec un fond de plan et des murs déjà dessinés : on met le fond à l'échelle. Sans mur : toute la page, fond
        // compris (plan Trikker hors échelle, plan d'un dossier PDF repris avec ses points posés sur le fond).
        const hasBg = page.images.some((i) => i.background);
        if (!hasBg && !page.walls.length) {
          void showMessage(t('plan.noBackground'));
          return;
        }
        const pts = [...scalePts, p];
        if (pts.length < 2) {
          setScalePts(pts);
          return;
        }
        setScalePts([]);
        void askText(t('plan.scalePrompt')).then((answer) => {
          const mm = answer ? parseLength(answer) : null;
          if (!mm) return;
          // Murs dessinés à part (à l'échelle) : seul le fond est mis à l'échelle ; murs relevés sur le fond : tout
          if (hasBg && page.walls.length && !page.images.some((i) => i.background && i.linked)) {
            editPage((pg) => scaleBackground(pg, pts[0], pts[1], mm));
            chooseTool('wall');
          } else {
            editPage((pg) => scalePage(pg, pts[0], pts[1], mm));
            // Fond de plan à l'échelle : on enchaîne sur le dessin des murs
            chooseTool(hasBg ? 'wall' : 'select');
          }
        });
        return;
      }
      case 'furniture': {
        if (!furnKind) return;
        const def = FURNITURE[furnKind];
        const item = { id: uid(), kind: furnKind, center: { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 }, w: def.w, h: def.h, angle: 0 };
        const index = (page.furniture ?? []).length;
        editPage((pg) => ({ ...pg, furniture: [...(pg.furniture ?? []), item] }));
        setTool('select');
        setSel({ type: 'furniture', index });
        return;
      }
      case 'element':
        // Outil « Élément » (palette) : même fenêtre que le clic droit, avec l'élément choisi
        if (lastPointer.current) setAdding({ at: lastPointer.current, pos: p, actions: [], addForm: true });
        return;
      case 'rectify': {
        // Coins extérieurs du bâtiment dans l'ordre du tour (ou d'un rectangle du plan), fermés en recliquant le
        // premier ; puis les dimensions hors tout si on les connaît.
        const closing = scalePts.length >= 4 && Math.hypot(p.x - scalePts[0].x, p.y - scalePts[0].y) < tol() * 1.5;
        if (!closing) {
          setScalePts([...scalePts, p]);
          return;
        }
        const pts = scalePts;
        setScalePts([]);
        if (pts.length % 2) {
          void showMessage(t('plan.rectifyOdd'));
          return;
        }
        const bgImg = page.images.find((i) => i.background);
        if (!bgImg) return;
        void askText(t('plan.rectifyPrompt'), '').then((answer) => {
          // Annuler : rien ; vide : proportions de la photo, à mettre à l'échelle ensuite
          if (answer === null) return;
          const size = answer.trim() ? parseSize(answer) : null;
          if (answer.trim() && !size) return void showMessage(t('plan.rectifyInvalid'));
          setBusy(true);
          rectifyBackground(bgImg, pts, size)
            .then((nb) => {
              editPage((pg) => ({ ...pg, images: pg.images.map((i) => (i.background ? nb : i)) }));
              chooseTool(size ? 'select' : 'scale');
            })
            .catch((err) => showMessage(importErrorText(err, t)))
            .finally(() => setBusy(false));
        });
        return;
      }
      case 'align': {
        // Clics : point de la photo, point du plan, 2e point de la photo, 2e point du plan.
        const pts = [...scalePts, scalePts.length % 2 === 1 ? snapPoint(p, page, tol()) : p];
        if (pts.length < 4) {
          setScalePts(pts);
          return;
        }
        setScalePts([]);
        editPage((pg) => alignBackground(pg, pts[0], pts[1], pts[2], pts[3]));
        chooseTool('select');
        return;
      }
      default: {
        const hit = hitTest(page, p, tol());
        setSel(hit);
        setGroup([]);
        select(null); // clic ailleurs que sur un symbole : plus rien de sélectionné dans l'installation
      }
    }
  };

  const placingNode = placingId ? find(placingId) : undefined;
  const isWallNode = (id: string) => {
    const n = find(id);
    return !!n && isWallMounted(n);
  };
  const selSymbol = selectedId ? page.symbols.find((s) => s.nodeId === selectedId) : undefined;
  const snapped = cursor && tool === 'wall' ? snapPoint(cursor, page, tol(), chain) : null;
  const bg = page.images.find((i) => i.background);
  const detaching = tool === 'select' && !!detachEnd && sel?.type === 'wall' && sel.index === detachEnd.index;
  const hint = detaching
    ? t('plan.hint.detachEnd')
    : tool === 'furniture'
      ? t('plan.hint.furniture', { name: furnKind ? t('furniture.' + furnKind) : '' })
      : tool === 'element'
      ? t(coarse ? 'plan.hint.elementTouch' : 'plan.hint.element', { name: elementVariant ? t(`enum.${elementVariant.prop}.${elementVariant.value}`) : elementKind ? t('kind.' + elementKind) : '' })
      : tool === 'room' && roomPoly
      ? t(roomPoly.length >= 3 ? 'plan.hint.roomClose' : 'plan.hint.roomTrace')
      : tool === 'align'
      ? t('plan.hint.align' + scalePts.length)
      : tool === 'rectify'
        ? scalePts.length
          ? t('plan.hint.rectifyNext', { n: scalePts.length })
          : t('plan.hint.rectify0')
      : tool === 'scale' && !page.images.some((i) => i.background)
      ? page.walls.length
        ? t('plan.hint.scalePage')
        : t('plan.noBackground')
      : tool !== 'select'
        ? t('plan.hint.' + tool)
        : null;
  const empty = !page.walls.length && !page.symbols.length && !page.images.length;

  return (
    <div className="canvas-wrap stacked" style={toolsW ? ({ '--plan-tools-w': `${toolsW + 16}px` } as React.CSSProperties) : undefined}>
      <button className="stack-toggle narrow-only" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>
        <span className="twisty">{toolsOpen ? <ChevronDown /> : <ChevronRight />}</span> {t('plan.tools')}
      </button>
      <div className={'plan-toolbar' + (toolsOpen ? '' : ' folded')}>
        {(['select', 'wall', 'door', 'window', 'label', 'room'] as Tool[]).map((tl) => (
          <button key={tl} className={tool === tl ? 'active' : ''} onClick={() => chooseTool(tl)} title={t('plan.hint.' + tl)}>
            {t('plan.tool.' + tl)}
          </button>
        ))}
        <span className="catalog-wrap" ref={catalogRef}>
          <button className={tool === 'furniture' || catalogOpen ? 'active' : ''} onClick={() => setCatalogOpen((v) => !v)}>
            {t('plan.tool.furniture')} <ChevronDown />
          </button>
          {catalogOpen && (
            <div className="catalog" onPointerLeave={(e) => e.pointerType === 'mouse' && setCatalogOpen(false)}>
              <FurnitureCatalog
                t={t}
                active={tool === 'furniture' ? furnKind : null}
                onPick={(k) => {
                  chooseTool('furniture');
                  usePlanUi.getState().pickFurniture(k);
                  setCatalogOpen(false);
                }}
              />
            </div>
          )}
        </span>
        {tool === 'wall' && (
          <label className="inline">
            {t('plan.thickness')}
            <NumberField min={50} max={600} step={10} value={thickness} onCommit={setThickness} />
          </label>
        )}
        <span className="sep" />
        {/* Barre compacte : fond de plan, échelle et outils liés dans un menu « Fond ▾ » (outils de dessin sur une ligne) */}
        <button className="photo-toggle" aria-expanded={bgOpen} onClick={() => setBgOpen((v) => !v)}>
          {t('plan.bgMenu')} {bgOpen ? <ChevronUp /> : <ChevronDown />}
        </button>
        <span className={'photo-actions' + (bgOpen ? ' open' : '')}>
        <button onClick={importBackground} disabled={busy}>
          {busy ? '…' : t('plan.background')}
        </button>
        <button className={tool === 'scale' ? 'active' : ''} onClick={() => chooseTool('scale')}>
          {t('plan.tool.scale')}
        </button>
        {bg && (
          <button className={tool === 'rectify' ? 'active' : ''} onClick={() => chooseTool('rectify')} title={t('plan.hint.rectify0')}>
            {t('plan.tool.rectify')}
          </button>
        )}
        {bg && (
          <button
            disabled={busy}
            title={t('plan.traceHelp')}
            onClick={async () => {
              if ((page.walls.length || page.openings.length) && !(await askConfirm(t('plan.traceReplace', { n: page.walls.length })))) return;
              setBusy(true);
              setTraceStep('prepare');
              try {
                // Lecture du plan par l'IA (si activée et autorisée pour le plan) : cotes, murs, ouvertures des façades
                const { readPlanShape } = await import('../ocr/plan');
                const read = await readPlanShape(bg, () => setTraceStep('ai'));
                setTraceStep('detect');
                await nextPaint(); // la barre s'affiche avant le calcul, qui bloque la page un instant
                const r = await tracePlan(bg, read.hints);
                editPage((pg) => ({ ...pg, walls: r.walls, openings: r.openings }));
                const cm = (mm: number) => String(Math.round(mm / 10));
                void showMessage(
                  [
                    t('plan.traceDone', {
                      n: r.walls.length,
                      d: r.openings.filter((o) => o.kind === 'door').length,
                      w: r.openings.filter((o) => o.kind === 'window').length,
                    }),
                    r.aiWalls ? t('plan.traceAiWalls', { n: r.aiWalls }) : '',
                    r.cotes
                      ? t(r.cotes.fromCotes ? 'plan.traceCotes' : 'plan.traceCotesDefault', { n: r.cotes.used, e: cm(r.cotes.tExt), i: cm(r.cotes.tInt) })
                      : read.ai === 'used'
                        ? t('plan.traceCotesNone')
                        : '',
                    read.ai === 'locked' ? t('ocr.aiLocked') : read.ai === 'offline' ? t('ocr.aiOffline') : read.ai === 'error' ? t('ocr.aiError', { msg: read.aiError ?? '' }) : '',
                  ]
                    .filter(Boolean)
                    .join('\n\n'),
                );
              } catch (err) {
                void showMessage(String((err as Error).message ?? err));
              } finally {
                setBusy(false);
                setTraceStep(null);
              }
            }}
          >
            {t('plan.tool.trace')}
          </button>
        )}
        {bg && (
          <button
            disabled={busy}
            title={t('plan.roomsHelp')}
            onClick={async () => {
              setBusy(true);
              try {
                const { readPlan } = await import('../ocr/plan');
                const out = await readPlan(bg, useStore.getState().lang);
                const known = new Set(page.labels.map((l) => l.text.trim().toLowerCase()));
                const fresh = out.rooms.filter((r) => !known.has(r.text.toLowerCase()));
                const round = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });
                // Pictogrammes repérés par l'IA : éléments non raccordés posés sur le plan, dans la pièce la plus proche
                const roomAt = (p: { x: number; y: number }) =>
                  [...page.labels.map((l) => ({ text: l.text, pos: l.pos })), ...fresh].sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.y - p.y) - Math.hypot(b.pos.x - p.x, b.pos.y - p.y))[0]?.text;
                const nodes = out.symbols.map((s) => {
                  const n = createNode(s.kind, s.kind === 'socket' && s.count ? { count: s.count } : s.kind === 'appliance' ? { applianceType: 'other' } : {}, {
                    survey: isSurveyPart(useStore.getState().project, []),
                  });
                  const room = roomAt(s.pos);
                  if (room) n.location = room;
                  return { node: n, pos: round(s.pos) };
                });
                if (fresh.length || nodes.length)
                  useStore.getState().applyProject((p) => ({
                    ...p,
                    loose: [...p.loose, ...nodes.map((x) => x.node)],
                    plan: {
                      ...p.plan,
                      pages: p.plan.pages.map((pg, i) =>
                        i !== pageIndex
                          ? pg
                          : {
                              ...pg,
                              labels: [...pg.labels, ...fresh.map((r) => ({ id: uid(), text: r.text, pos: round(r.pos), size: 3 }))],
                              symbols: [...pg.symbols, ...nodes.map((x) => ({ nodeId: x.node.id, pos: x.pos, rotation: 0, autoRotate: true }))],
                            },
                      ),
                    },
                  }));
                const aiNote =
                  out.ai === 'locked' ? t('ocr.aiLocked') : out.ai === 'offline' ? t('ocr.aiOffline') : out.ai === 'error' ? t('ocr.aiError', { msg: out.aiError ?? '' }) : '';
                void showMessage(
                  [
                    out.rooms.length ? t('plan.roomsDone', { n: fresh.length, skip: out.rooms.length - fresh.length }) : t('plan.roomsNone'),
                    out.ai === 'used' ? t('plan.symbolsDone', { n: nodes.length }) : out.ai === 'off' ? t('plan.symbolsNeedAi') : '',
                    aiNote,
                    photoAdviceText(out.issues, t),
                  ]
                    .filter(Boolean)
                    .join('\n\n'),
                );
              } catch (err) {
                void showMessage(t('ocr.error', { msg: String((err as Error).message ?? err) }));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('plan.tool.rooms')}
          </button>
        )}
        {bg && page.walls.length > 0 && (
          <button className={tool === 'align' ? 'active' : ''} onClick={() => chooseTool('align')} title={t('plan.hint.align0')}>
            {t('plan.tool.align')}
          </button>
        )}
        {bg && (
          <label className="inline" title={t('plan.bgOpacity')}>
            {t('plan.bgOpacity')}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bg.opacity ?? 0.45}
              onChange={(e) => {
                const v = Number(e.target.value);
                editPage((pg) => ({ ...pg, images: pg.images.map((i) => (i.background ? { ...i, opacity: v } : i)) }));
              }}
            />
          </label>
        )}
        {page.walls.length > 0 && page.symbols.some((x) => !x.autoRotate && isWallNode(x.nodeId)) && (
          // Prises, interrupteurs, appliques… : trait de raccordement tourné vers le mur le plus proche
          <button title={t('plan.faceWallsHelp')} onClick={() => editPage((pg) => ({ ...pg, symbols: pg.symbols.map((x) => (isWallNode(x.nodeId) ? { ...x, autoRotate: true } : x)) }))}>
            {t('plan.faceWalls')}
          </button>
        )}
        </span>
      </div>
      <div className="canvas-tools" ref={toolsRef}>
        {project_.plan.pages.map((p, i) => {
          const menu = (e: React.MouseEvent) => {
            e.preventDefault();
            setPage(i);
            setPageMenu({ index: i, x: e.clientX, y: e.clientY });
          };
          return (
            <button key={p.id} className={i === pageIndex ? 'active' : ''} onClick={() => setPage(i)} onContextMenu={menu} onDoubleClick={menu} title={t('plan.pageMenuHelp')}>
              {p.name}
            </button>
          );
        })}
        {pageMenu && project_.plan.pages[pageMenu.index] && (
          <AddMenu
            at={{ x: pageMenu.x, y: pageMenu.y }}
            onClose={() => setPageMenu(null)}
            noAdd
            actions={[
              {
                label: t('plan.renamePage'),
                run: () => {
                  const i = pageMenu.index;
                  void askText(t('plan.pageName'), project_.plan.pages[i].name).then((name) => name?.trim() && renamePage(i, name.trim()));
                },
              },
              {
                label: t('plan.deletePage'),
                danger: true,
                run: () => {
                  const i = pageMenu.index;
                  const pg = project_.plan.pages[i];
                  if (project_.plan.pages.length <= 1) return void showMessage(t('plan.deleteLastPage'));
                  void askConfirm(t('plan.deletePageConfirm', { name: pg.name, n: pg.symbols.length })).then((ok) => ok && deletePage(i));
                },
              },
            ]}
          />
        )}
        <button
          onClick={async () => {
            const name = await askText(t('plan.pageName'), t('plan.page') + ' ' + (project_.plan.pages.length + 1));
            if (name?.trim()) addPage(name.trim());
          }}
          title={t('plan.addPage')}
        >
          ＋
        </button>
        <button onClick={pz.fit} aria-label={t('action.zoomFit')} title={t('action.zoomFit')}>
          <ToolLabel icon={<Maximize />} long={t('action.zoomFit')} />
        </button>
        <CircuitColorsToggle />
      </div>
      {cmap && <CircuitLegend map={cmap} />}
      {placingNode ? (
        <div className="hint">
          {t('plan.placeHint', { name: [numbering.get(placingNode.id), labelFn.title(placingNode)].filter(Boolean).join(' ') })}{' '}
          <button onClick={() => startPlacing(null)} aria-label={t('action.cancel')} title={t('action.cancel')}>
            <X />
          </button>
        </div>
      ) : (
        hint && <div className="hint">{hint}</div>
      )}
      {traceStep && <BusyBar label={t('plan.traceStep.' + traceStep)} />}
      {empty && tool === 'select' && <div className="empty-hint">{t('plan.empty')}</div>}
      {sel && tool === 'select' && <PlanItemPanel page={page} sel={sel} onDelete={deleteSel} />}
      {/* Symbole de l'installation sélectionné : même panneau qu'un meuble (pivoter, orienter vers le mur, retirer) */}
      {!sel && selSymbol && tool === 'select' && !placingNode && (
        <div className="plan-item-panel plan-symbol-panel">
          <strong>{[numbering.get(selSymbol.nodeId), find(selSymbol.nodeId) ? labelFn.title(find(selSymbol.nodeId)!) : ''].filter(Boolean).join(' ')}</strong>
          <div className="row">
            <button onClick={() => rotateSymbol(selSymbol.nodeId, 270)} title="-90°">
              <RotateCcw /> 90°
            </button>
            <button onClick={() => rotateSymbol(selSymbol.nodeId, 90)} title="+90°">
              <RotateCw /> 90°
            </button>
          </div>
          {isWallNode(selSymbol.nodeId) && !selSymbol.autoRotate && (
            <button onClick={() => editPage((pg) => ({ ...pg, symbols: pg.symbols.map((x) => (x.nodeId === selSymbol.nodeId ? { ...x, autoRotate: true } : x)) }))}>
              {t('plan.faceWall')}
            </button>
          )}
          <p className="muted small">{t('plan.symbolHelp')}</p>
          <button className="danger" onClick={() => unplaceSymbol(selSymbol.nodeId)}>
            {t('plan.unplace')}
          </button>
        </div>
      )}
      {groupNow.length > 1 && tool === 'select' && (
        <div className="plan-item-panel plan-group-panel">
          <strong>{t('plan.group.count', { n: groupNow.length })}</strong>
          <div className="row">
            <button onClick={() => editPage((pg) => rotateGroup(pg, groupNow, 90))}>{t('plan.rotate')}</button>
            <button onClick={() => copySel({ group: groupNow })}>{t('plan.group.copy')}</button>
            {groupNodes.size > 0 && <button onClick={() => editPage((pg) => unplaceGroup(pg, groupNow))}>{t('plan.unplace')}</button>}
          </div>
          {groupWallThickness(page, groupNow)}
          <div className="row">
            <button onClick={() => setGroup([])}>{t('plan.group.clear')}</button>
            <button className="danger" onClick={deleteGroupNow}>
              {t('plan.group.delete')}
            </button>
          </div>
          <p className="muted small">{t('plan.group.help')}</p>
        </div>
      )}
      {adding && (
        <PlanAddDialog
          at={adding.at}
          pos={adding.pos}
          page={page}
          initialKind={elementKind}
          initialVariant={elementVariant}
          actions={adding.actions}
          addForm={adding.addForm}
          onClose={() => {
            setAdding(null);
            if (tool === 'element') setTool('select');
          }}
        />
      )}
      <svg
        ref={pz.svgRef}
        className={'canvas plan' + (selChain.size > 1 ? ' has-chain' : '') + (placingId || tool !== 'select' ? ' placing' : '') + (pz.panning ? ' panning' : '')}
        viewBox={`${pz.vb.x} ${pz.vb.y} ${pz.vb.w} ${pz.vb.h}`}
        onPointerDown={(e) => {
          if ((placingId || tool !== 'select') && e.button === 0) {
            // Les outils de dessin réagissent au clic ; on garde le glisser pour se déplacer.
            pz.onPointerDown(e, true);
            return;
          }
          if (tool === 'select' && e.button === 0) {
            const p = pz.toSvg(e.clientX, e.clientY);
            if (additive(e)) {
              // Ctrl, Cmd ou Maj + clic : l'élément entre dans la sélection ou en sort ; sur une zone vide (ou dans une
              // pièce), glisser trace un cadre de sélection
              skipClick.current = true;
              const h = hitTest(page, p, tol());
              if (groupable(h)) setPicks(togglePick(currentPicks(), { type: h.type, index: h.index }));
              else {
                setFrame({ a: p, b: p, base: currentPicks() });
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
              }
              return;
            }
            const gh = hitTest(page, p, tol());
            if (groupable(gh) && inGroup({ type: gh.type, index: gh.index })) {
              // Élément d'une sélection multiple : glisser déplace tout le groupe
              setGroupDrag({ start: p, orig: page, moved: false });
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              pz.armLongPress(e, () => {
                setGroupDrag(null);
                setPreview(null);
              });
              return;
            }
            if (groupNow.length > 1 && !groupable(gh)) {
              // Zone vide ou pièce : glisser déplace la vue sans perdre la sélection ; un simple clic la quitte
              pz.onPointerDown(e, true);
              return;
            }
            // Poignée d'extrémité du mur sélectionné
            if (sel?.type === 'wall') {
              const w = page.walls[sel.index];
              for (const end of ['a', 'b'] as const)
                if (w && dist(w[end], p) < tol() * 1.2) {
                  // Alt + glisser, ou extrémité choisie au clic droit : les murs raccordés restent en place
                  const alone = e.altKey || (detaching && detachEnd?.end === end);
                  setItemDrag({ sel, handle: end, start: p, orig: page, moved: false, alone });
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  return;
                }
            }
            // Arrivée d'eau de la douche sélectionnée : la glisser déplace les volumes
            if (sel?.type === 'furniture') {
              const f = (page.furniture ?? [])[sel.index];
              if (f?.kind === 'shower' && dist(toWorld(f, inletOf(f).at), p) < tol() * 1.2) {
                setItemDrag({ sel, handle: 'inlet', start: p, orig: page, moved: false });
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                return;
              }
            }
            // Coin de la pièce sélectionnée : le glisser change la forme de la pièce
            if (sel?.type === 'room') {
              const poly = (page.rooms ?? [])[sel.index]?.polygon ?? [];
              const k = poly.findIndex((q) => dist(q, p) < tol() * 1.2);
              if (k >= 0) {
                setItemDrag({ sel, handle: k, start: p, orig: page, moved: false });
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                return;
              }
            }
            const hit = hitTest(page, p, tol());
            if (hit?.type === 'room') {
              // Intérieur d'une pièce : sélection de la pièce, et glisser déplace la vue (comme une zone vide)
              setSel(hit);
              select(null);
              pz.onPointerDown(e, true);
              return;
            }
            if (hit && !(hit.type === 'image' && page.images[hit.index]?.background)) {
              setSel(hit);
              setGroup([]);
              select(null);
              setItemDrag({ sel: hit, start: p, orig: page, moved: false });
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              // Appui long : déplacer toute la vue plutôt que l'élément
              pz.armLongPress(e, () => {
                setItemDrag(null);
                setPreview(null);
              });
              return;
            }
            // Zone vide (fond, intérieur d'une pièce, fond de plan) : glisser déplace tout le plan
            pz.onPointerDown(e, true);
            return;
          }
          pz.onPointerDown(e);
        }}
        onPointerMove={(e) => {
          hover.current = pz.toSvg(e.clientX, e.clientY);
          if (pz.onPointerMove(e)) return; // la vue se déplace (zone vide ou appui long)
          if (frame) {
            setFrame({ ...frame, b: pz.toSvg(e.clientX, e.clientY) });
            return;
          }
          if (groupDrag) {
            const p = pz.toSvg(e.clientX, e.clientY);
            const d = { x: Math.round((p.x - groupDrag.start.x) / 10) * 10, y: Math.round((p.y - groupDrag.start.y) / 10) * 10 };
            if (!groupDrag.moved && Math.hypot(d.x, d.y) < tol() * 0.4) return;
            setPreview(translateGroup(groupDrag.orig, groupNow, d));
            if (!groupDrag.moved) setGroupDrag({ ...groupDrag, moved: true });
            return;
          }
          if (itemDrag) {
            const p = pz.toSvg(e.clientX, e.clientY);
            const d = { x: Math.round((p.x - itemDrag.start.x) / 10) * 10, y: Math.round((p.y - itemDrag.start.y) / 10) * 10 };
            if (!itemDrag.moved && Math.hypot(d.x, d.y) < tol() * 0.4) return;
            const o = itemDrag.orig;
            const i = itemDrag.sel.index;
            let next = o;
            if (typeof itemDrag.handle === 'number') {
              // Coin de pièce : accroche aux extrémités des murs et à la grille, comme au tracé du contour
              const k = itemDrag.handle;
              const q = snapPoint(p, o, tol());
              next = { ...o, rooms: (o.rooms ?? []).map((r, j) => (j === i ? { ...r, polygon: r.polygon.map((v, m) => (m === k ? { x: Math.round(q.x), y: Math.round(q.y) } : v)) } : r)) };
            } else if (itemDrag.handle === 'inlet') {
              // Arrivée d'eau : dans le repère du meuble (suit la douche quand elle bouge ou tourne), au cm
              next = {
                ...o,
                furniture: (o.furniture ?? []).map((f, k) => {
                  if (k !== i) return f;
                  const q = toLocal(f, p);
                  return { ...f, inlet: { x: Math.round(q.x / 10) * 10, y: Math.round(q.y / 10) * 10 } };
                }),
              };
            } else if (itemDrag.handle) {
              // Accroche aux extrémités des autres murs et à la grille (pas d'angle droit forcé : on peut biaiser un mur)
              const from = o.walls[i][itemDrag.handle];
              if (itemDrag.alone) next = moveWallEndAlone(o, i, itemDrag.handle, snapPoint(p, { ...o, walls: o.walls.filter((_, k) => k !== i) }, tol()));
              else {
                const others = { ...o, walls: o.walls.filter((w, k) => k !== i && dist(w.a, from) > 1 && dist(w.b, from) > 1) };
                next = moveWallEnd(o, i, itemDrag.handle, snapPoint(p, others, tol()));
              }
            } else if (itemDrag.sel.type === 'label') {
              next = { ...o, labels: o.labels.map((l, k) => (k === i ? { ...l, pos: { x: l.pos.x + d.x, y: l.pos.y + d.y } } : l)) };
            } else if (itemDrag.sel.type === 'opening') {
              next = slideOpening(o, i, p);
            } else if (itemDrag.sel.type === 'wall') {
              next = translateWall(o, i, d);
            } else if (itemDrag.sel.type === 'furniture') {
              next = { ...o, furniture: (o.furniture ?? []).map((f, k) => (k === i ? { ...f, center: { x: f.center.x + d.x, y: f.center.y + d.y } } : f)) };
            } else if (itemDrag.sel.type === 'image' && !o.images[i]?.background) {
              next = { ...o, images: o.images.map((im, k) => (k === i ? { ...im, center: { x: im.center.x + d.x, y: im.center.y + d.y } } : im)) };
            }
            setPreview(next);
            if (!itemDrag.moved) setItemDrag({ ...itemDrag, moved: true });
            return;
          }
          const d = draggingRef.current;
          if (d) {
            const p = pz.toSvg(e.clientX, e.clientY);
            setDragging({ ...d, pos: { x: p.x - d.start.x, y: p.y - d.start.y }, moved: true });
            return;
          }
          if (tool !== 'select') setCursor(pz.toSvg(e.clientX, e.clientY));
        }}
        onPointerLeave={() => setCursor(null)}
        onPointerUp={(e) => {
          const panned = pz.onPointerUp();
          if (panned) return;
          if (frame) {
            setPicks(addPicks(frame.base, picksInFrame(page, frame.a, frame.b)));
            setFrame(null);
            skipClick.current = false;
            return;
          }
          if (groupDrag) {
            if (groupDrag.moved && preview) {
              const done = preview;
              editPage(() => done);
            }
            setGroupDrag(null);
            setPreview(null);
            return;
          }
          if (skipClick.current) {
            skipClick.current = false;
            return;
          }
          if (itemDrag) {
            if (itemDrag.moved && preview) {
              const done = preview;
              editPage(() => done);
              if (itemDrag.alone) setDetachEnd(null);
            }
            setItemDrag(null);
            setPreview(null);
            return;
          }
          const d = draggingRef.current;
          if (d) {
            if (d.moved) moveSymbol(d.id, { x: Math.round(d.pos.x), y: Math.round(d.pos.y) });
            setDragging(null);
            return;
          }
          if (e.button !== 0) return;
          lastPointer.current = { x: e.clientX, y: e.clientY };
          const p = pz.toSvg(e.clientX, e.clientY);
          if (placingId) placeSymbol(placingId, { x: Math.round(p.x), y: Math.round(p.y) });
          else onClick(p);
        }}
        onDoubleClick={() => {
          setChain(null);
          if (roomPoly && roomPoly.length >= 3) void addRoom(roomPoly);
        }}
        onContextMenu={(e) => {
          // Clic droit : sur un élément, le copier, le couper ou le supprimer ; ailleurs, coller, la pièce à cet endroit
          // et ajouter un élément de l'unifilaire
          e.preventDefault();
          setChain(null);
          const pos = pz.toSvg(e.clientX, e.clientY);
          const at = { x: e.clientX, y: e.clientY };
          const nodeId = (e.target as Element).closest('[data-node]')?.getAttribute('data-node') ?? null;
          const hit = nodeId ? null : hitTest(page, pos, tol());
          const target = nodeId ? { nodeId } : hit && hit.type !== 'room' && !(hit.type === 'image' && page.images[hit.index]?.background) ? { item: hit } : null;
          const paste: MenuAction[] = getPlanClip() ? [{ label: t('plan.menu.paste'), run: () => pasteAt(pos) }] : [];
          const pick: PlanPick | null = target?.nodeId ? { node: target.nodeId } : target?.item && groupable(target.item) ? { type: target.item.type, index: target.item.index } : null;
          if (pick && inGroup(pick)) {
            // Clic droit sur un élément de la sélection multiple : les actions portent sur tout le groupe
            const all = { group: groupNow };
            setAdding({
              at,
              pos,
              addForm: false,
              actions: [
                ...groupActions([...groupNodes]),
                { label: t('plan.rotate'), run: () => editPage((pg) => rotateGroup(pg, all.group, 90)) },
                ...(groupNodes.size ? [{ label: t('plan.unplace'), run: () => editPage((pg) => unplaceGroup(pg, all.group)) }] : []),
                { label: t('plan.menu.copy'), run: () => copySel(all) },
                { label: t('plan.menu.cut'), run: () => copySel(all) && deleteTarget(all) },
                { label: t('plan.menu.delete'), run: () => deleteTarget(all), danger: true },
                ...paste,
              ],
            });
            return;
          }
          if (target) {
            setGroup([]);
            if (target.nodeId) {
              setSel(null);
              select(target.nodeId);
            } else {
              setSel(target.item ?? null);
              select(null);
            }
            const one = { node: target.nodeId, item: target.item };
            const wi = target.item?.type === 'wall' ? target.item.index : -1;
            const freeEnd = wi >= 0 ? sharedEndNear(page, wi, pos) : null;
            // Élément de l'installation : ses actions (voir dans l'unifilaire, raccorder sous…, dupliquer) en tête
            const el = target.nodeId ? find(target.nodeId) : undefined;
            setAdding({
              at,
              pos,
              addForm: false,
              actions: [
                ...(el ? nodeActions(el, 'plan', { delete: false }) : []),
                { label: t('plan.menu.copy'), run: () => copySel(one) },
                { label: t('plan.menu.cut'), run: () => copySel(one) && deleteTarget(one) },
                ...(target.nodeId ? [{ label: t('plan.unplace'), run: () => unplaceSymbol(target.nodeId!) }] : []),
                ...(freeEnd ? [{ label: t('plan.menu.detachEnd'), run: () => setDetachEnd({ index: wi, end: freeEnd }) }] : []),
                { label: t('plan.menu.delete'), run: () => deleteTarget(one), danger: true },
                ...paste,
              ],
            });
            return;
          }
          setAdding({ at, pos, addForm: true, actions: [...paste, roomAction(pos)] });
        }}
      >
        <rect data-bg="1" x={pz.vb.x - 1e6} y={pz.vb.y - 1e6} width={2e6 + pz.vb.w} height={2e6 + pz.vb.h} className="canvas-bg" />
        <Walls page={preview ?? page} sel={sel} multi={groupKeys} volumes />
        {/* Arrivée d'eau de la douche sélectionnée : poignée à glisser */}
        {tool === 'select' &&
          sel?.type === 'furniture' &&
          (() => {
            const f = ((preview ?? page).furniture ?? [])[sel.index];
            if (f?.kind !== 'shower') return null;
            const q = toWorld(f, inletOf(f).at);
            return <circle cx={q.x} cy={q.y} r={tol() * 0.7} className="handle inlet-handle" />;
          })()}
        {/* Poignées d'extrémité du mur sélectionné */}
        {tool === 'select' &&
          sel?.type === 'wall' &&
          (preview ?? page).walls[sel.index] &&
          (['a', 'b'] as const).map((end) => {
            const q = (preview ?? page).walls[sel.index][end];
            return <rect key={end} x={q.x - tol() * 0.6} y={q.y - tol() * 0.6} width={tol() * 1.2} height={tol() * 1.2} className="handle" />;
          })}
        {/* Poignées aux coins de la pièce sélectionnée */}
        {tool === 'select' &&
          sel?.type === 'room' &&
          ((preview ?? page).rooms ?? [])[sel.index]?.polygon.map((q, k) => (
            <rect key={'c' + k} x={q.x - tol() * 0.6} y={q.y - tol() * 0.6} width={tol() * 1.2} height={tol() * 1.2} className="handle" />
          ))}
        {/* Tracés de câbles (repris de Condui, ou créés d'après l'unifilaire : plus pâles), sous les symboles */}
        {(page.wires ?? []).map((w, i) => {
          const at = (id: string) => (dragging?.id === id ? dragging.pos : (preview ?? page).symbols.find((s) => s.nodeId === id)?.pos);
          const a = at(w.a);
          const b = at(w.b);
          if (!a || !b) return null;
          return <polyline key={'w' + i} points={[a, ...w.pts, b].map((p) => `${p.x},${p.y}`).join(' ')} className={w.auto ? 'plan-wire auto' : 'plan-wire'} />;
        })}
        {/* Élément sélectionné : traits vers les éléments posés qui lui sont reliés (amont et aval) */}
        {links.map((l) => {
          const at = (id: string) => (dragging?.id === id ? dragging.pos : (preview ?? page).symbols.find((s) => s.nodeId === id)?.pos);
          const a = at(l.from);
          const b = at(l.to);
          return a && b ? <line key={'l' + l.from + l.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="plan-link" vectorEffect="non-scaling-stroke" /> : null;
        })}
        {(preview ?? page).symbols.map((s) => {
          const node = find(s.nodeId);
          if (!node) return null;
          const pos = dragging?.id === s.nodeId ? dragging.pos : s.pos;
          const fs = byNode.get(node.id);
          const sev = fs?.some((f) => f.severity === 'error') ? 'error' : fs?.some((f) => f.severity === 'warning') ? 'warning' : null;
          const ref = numbering.get(node.id);
          return (
            <g
              key={s.nodeId}
              data-node={s.nodeId}
              transform={`translate(${pos.x},${pos.y})`}
              onPointerDown={(e) => {
                if (e.button !== 0 || placingId || tool !== 'select') return;
                e.stopPropagation();
                if (additive(e)) {
                  // Ctrl, Cmd ou Maj + clic : le symbole entre dans la sélection ou en sort
                  skipClick.current = true;
                  setPicks(togglePick(currentPicks(), { node: node.id }));
                  (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                  return;
                }
                if (inGroup({ node: node.id })) {
                  // Symbole d'une sélection multiple : glisser déplace tout le groupe
                  const p = pz.toSvg(e.clientX, e.clientY);
                  setGroupDrag({ start: p, orig: page, moved: false });
                  (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                  pz.armLongPress(e, () => {
                    setGroupDrag(null);
                    setPreview(null);
                  });
                  return;
                }
                setSel(null);
                setGroup([]);
                select(node.id);
                const p = pz.toSvg(e.clientX, e.clientY);
                setDragging({ id: node.id, pos: s.pos, start: { x: p.x - s.pos.x, y: p.y - s.pos.y }, moved: false });
                (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                pz.armLongPress(e, () => setDragging(null));
              }}
              style={{ cursor: tool === 'select' ? 'move' : undefined }}
            >
              <g
                transform={`scale(${S}) rotate(${s.rotation})`}
                className={cmap?.get(node.id) ? 'cc' : undefined}
                style={cmap?.get(node.id) ? ({ '--cc': cmap.get(node.id)!.color } as React.CSSProperties) : undefined}
              >
                <PlanSymbol node={node} selected={node.id === selectedId || groupNodes.has(node.id)} sev={sev} chain={selChain.has(node.id)} />
              </g>
              {ref && (
                <text
                  x={0}
                  y={-S * 16}
                  fontSize={S * 9}
                  textAnchor="middle"
                  className={'plan-ref' + (node.id === selectedId || groupNodes.has(node.id) ? ' sel-text' : selChain.has(node.id) ? ' chain' : '') + (cmap?.get(node.id) ? ' cc' : '')}
                  style={cmap?.get(node.id) ? ({ '--cc': cmap.get(node.id)!.color } as React.CSSProperties) : undefined}
                >
                  {ref}
                </text>
              )}
            </g>
          );
        })}
        {tool === 'furniture' && furnKind && cursor && (
          <g className="furniture draft" transform={`translate(${cursor.x},${cursor.y})`}>
            <FurnitureShape kind={furnKind} w={FURNITURE[furnKind].w} h={FURNITURE[furnKind].h} />
          </g>
        )}
        {/* Aperçu du mur en cours et cote */}
        {tool === 'wall' && chain && snapped && (
          <g className="draft">
            <line x1={chain.x} y1={chain.y} x2={snapped.x} y2={snapped.y} style={{ strokeWidth: thickness }} className="wall draft-wall" />
            <text x={(chain.x + snapped.x) / 2} y={(chain.y + snapped.y) / 2 - thickness} fontSize={tol() * 1.4} textAnchor="middle" className="draft-text">
              {(dist(chain, snapped) / 1000).toFixed(2).replace('.', ',')} m
            </text>
          </g>
        )}
        {frame && (
          <rect
            x={Math.min(frame.a.x, frame.b.x)}
            y={Math.min(frame.a.y, frame.b.y)}
            width={Math.abs(frame.b.x - frame.a.x)}
            height={Math.abs(frame.b.y - frame.a.y)}
            className="sel-frame"
          />
        )}
        {snapped && <circle cx={snapped.x} cy={snapped.y} r={tol() * 0.5} className="snap" />}
        {tool === 'room' && roomPoly && roomPoly.length > 0 && (
          <g className="draft">
            <polyline points={[...roomPoly, ...(cursor ? [cursor] : [])].map((q) => `${q.x},${q.y}`).join(' ')} className="measure" style={{ strokeWidth: tol() * 0.2, fill: 'none' }} />
            {roomPoly.map((q, i) => (
              <circle key={'rp' + i} cx={q.x} cy={q.y} r={tol() * (i === 0 && roomPoly.length >= 3 ? 0.8 : 0.5)} className="snap" />
            ))}
          </g>
        )}
        {/* Mise à l'échelle : points cliqués */}
        {tool === 'rectify' && scalePts.length > 0 && (
          <polyline
            points={[...scalePts, ...(cursor ? [cursor] : [])].map((p) => `${p.x},${p.y}`).join(' ')}
            className="measure"
            style={{ strokeWidth: tol() * 0.2, fill: 'none' }}
          />
        )}
        {tool === 'rectify' &&
          scalePts.map((p, i) => <circle key={'rc' + i} cx={p.x} cy={p.y} r={tol() * (i === 0 && scalePts.length >= 4 ? 0.9 : 0.5)} className="snap" />)}
        {tool === 'align' &&
          scalePts.map((p, i) => (
            <g key={'al' + i} className="draft">
              <circle cx={p.x} cy={p.y} r={tol() * 0.5} className="snap" />
              <text x={p.x + tol()} y={p.y - tol() * 0.5} fontSize={tol() * 1.4} className="draft-text">
                {i % 2 ? '→ ' : ''}
                {i < 2 ? 'A' : 'B'}
              </text>
            </g>
          ))}
        {tool === 'scale' &&
          [...scalePts, ...(cursor && scalePts.length === 1 ? [cursor] : [])].map((p, i, arr) => (
            <g key={i} className="draft">
              <circle cx={p.x} cy={p.y} r={tol() * 0.5} className="snap" />
              {i === 1 && <line x1={arr[0].x} y1={arr[0].y} x2={p.x} y2={p.y} className="measure" style={{ strokeWidth: tol() * 0.2 }} />}
            </g>
          ))}
      </svg>
    </div>
  );
}

export function planBounds(page: PlanPage, plan: { width: number; height: number }) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const upd = (p: Pt) => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  };
  page.walls.forEach((w) => (upd(w.a), upd(w.b)));
  page.symbols.forEach((s) => upd(s.pos));
  page.labels.forEach((l) => upd(l.pos));
  (page.furniture ?? []).forEach((f) => (upd({ x: f.center.x - f.w / 2, y: f.center.y - f.h / 2 }), upd({ x: f.center.x + f.w / 2, y: f.center.y + f.h / 2 })));
  page.images.forEach((im) => (upd({ x: im.center.x - im.w / 2, y: im.center.y - im.h / 2 }), upd({ x: im.center.x + im.w / 2, y: im.center.y + im.h / 2 })));
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: plan.width, h: plan.height };
  return { x: minX - 500, y: minY - 500, w: maxX - minX + 1000, h: maxY - minY + 1000 };
}
