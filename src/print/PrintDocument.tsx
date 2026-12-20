/**
 * Dossier imprimable (A4 ou A3 paysage) : unifilaire, plan(s) de position, tableau(x), liste des circuits,
 * légende des symboles, étiquettes du tableau à l'échelle 1:1, constats du contrôle.
 *
 * Chaque page a le cartouche demandé par le RGIE (3.1.2) et les organismes agréés : numéro, version et date
 * du document, responsable de l'exécution des travaux (nom, qualité, TVA), adresse de l'installation,
 * tension et nature du courant, cases de signature (installateur, organisme agréé, propriétaire).
 * Tout est vectoriel : « Imprimer » puis « Enregistrer en PDF » donne un PDF net à toutes les échelles.
 */
import type { CSSProperties, ReactNode } from 'react';
import type { ElNode, Project } from '../model/types';
import type { LabelFn } from '../unifilar/layout';
import { layoutUnifilar, type Prim } from '../unifilar/layout';
import { abbr, isOffTable, Symbol, symbolSize } from '../unifilar/symbols';
import { walk } from '../model/tree';
import { Walls, PlanSymbol, S, planBounds } from '../ui/PlanView';
import { DeviceFace, DEV_H, LABEL_H, MARGIN, MOD, ROW_PITCH, rowTop } from '../ui/BoardView';
import { boardSize, enclosures, placed } from '../board/model';
import { DRAFT_KEYS, FINDING_GROUPS, findingGroup, isDocumentary, isPhysicalNonCompliance, leftToInspection, needsVerification, type DraftLevel, type Finding, type FindingGroup } from '../rules';
import { evaluateProject, summarize } from '../regulations';
import { correctionState, proposedCorrections } from '../assist/corrections';
import { blockingText, derogationText, findingRank, knowledgeText, ruleText } from '../ui/CheckPanel';
import { APP_NAME } from '../brand';
import type { Lang } from '../i18n';
import { billOfMaterials } from '../bom/bom';
import { getRulePack } from '../rules';
import { allCircuitsInsulationMeasured } from '../rules/be/rgie';
import { BomTable } from '../ui/BomPanel';
import { QrCode } from '../ui/QrCode';
import { fmtNum } from '../ui/labels';
import { boardSupply, upstreamBoardIcc, isHttpsUrl, qrLabelPayload } from './qrLabel';
import { circuitRows } from './circuitList';
import { unifilarPages } from './unifilarPages';
import { EARTH_EXTRA_MEASURES_ABOVE, EARTH_MAX, INSULATION_MIN, RCD_TRIP_MAX } from '../regulations/be/values';
import { uncertainInputs } from '../regulations/uncertain';

export type PaperFormat = 'A4' | 'A3';
export interface PrintSections {
  unifilar: boolean;
  plan: boolean;
  board: boolean;
  circuits: boolean;
  legend: boolean;
  labels: boolean;
  checks: boolean;
  measures: boolean;
  bom: boolean;
  /** Étiquettes QR à coller sur le coffret (lien vers le dossier, ou informations en texte). */
  qrLabel?: boolean;
}

export const PAPER: Record<PaperFormat, { w: number; h: number }> = { A4: { w: 297, h: 210 }, A3: { w: 420, h: 297 } };
const PAD = 8; // marge (mm)
const CART_H = 34; // hauteur du cartouche (mm)

interface Ctx {
  project: Project;
  t: (k: string, p?: Record<string, string | number>) => string;
  labelFn: LabelFn;
  numbering: Map<string, string>;
  findings: Finding[];
  /** Mention en filigrane du dossier de réception ou complet (src/rules/knowledge.ts, draftLevel). */
  draft: DraftLevel;
  lang: Lang;
  /** Type de document : travail, dossier de réception, rapport d'anomalies, dossier complet. */
  docKind?: DocKind;
}

export type DocKind = 'working' | 'reception' | 'anomalies' | 'complete';

interface PageDef {
  kind: string;
  body: ReactNode;
  /** Page à découper et coller (étiquettes QR) : pas de filigrane. */
  noWatermark?: boolean;
  /** Page en portrait (dessin plus haut que large : tableau, plan) ; paysage sinon. */
  portrait?: boolean;
}

function addr(a?: { street?: string; number?: string; box?: string; postalCode?: string; city?: string }): string {
  if (!a) return '';
  return [[a.street, a.number, a.box ? 'bte ' + a.box : ''].filter(Boolean).join(' '), [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

/** Primitives de l'unifilaire en SVG statique (sans interaction). */
function UnifilarPrims({ prims }: { prims: Prim[] }) {
  return (
    <>
      {prims.map((p, i) => {
        switch (p.t) {
          case 'line':
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} className="wire" style={p.w ? { strokeWidth: p.w } : undefined} />;
          case 'bus':
            return <line key={i} x1={p.x1} y1={p.y} x2={p.x2} y2={p.y} className="bus" />;
          case 'text':
            return (
              <text key={i} x={p.x} y={p.y} fontSize={p.size ?? 10} textAnchor={p.anchor ?? 'start'} className={(p.bold ? 'bold ' : '') + (p.muted ? 'muted' : '')}>
                {p.text}
              </text>
            );
          case 'sym':
            return (
              <g key={i} transform={`translate(${p.x},${p.y})`} className="sym">
                <Symbol node={p.node} orient={p.orient} up={p.up} />
              </g>
            );
        }
      })}
    </>
  );
}

/** Variantes de symboles présentes dans le projet (pour la légende). */
function legendItems(project: Project, t: Ctx['t']): { node: ElNode; text: string; offTable: boolean }[] {
  const seen = new Map<string, { node: ElNode; text: string; offTable: boolean }>();
  const yes = (v: unknown) => v === true;
  // Tous les éléments, y compris ceux posés sur le plan sans être raccordés
  for (const { node: n } of walk([...project.roots, ...project.loose])) {
    if (n.kind === 'cable' || n.kind === 'board') continue;
    const p = n.props;
    let key = n.kind;
    let named = false;
    const parts: string[] = [t('kind.' + n.kind)];
    switch (n.kind) {
      case 'socket': {
        const c = Number(p.count) || 1;
        key += `|${c > 1 ? Math.min(c, 4) : 1}|${p.earth !== false}|${p.childSafety !== false}|${yes(p.splashProof)}|${yes(p.threePhase)}`;
        if (c > 1) parts.push(`× ${c}`);
        if (p.earth !== false) parts.push(t('prop.earth').toLowerCase());
        if (p.childSafety !== false) parts.push(t('prop.childSafety').toLowerCase());
        if (yes(p.splashProof)) parts.push(t('prop.splashProof').toLowerCase());
        break;
      }
      case 'switch':
        key += `|${p.switchType}|${yes(p.pilotLight)}|${yes(p.signalLamp)}`;
        parts.push(t('enum.switchType.' + String(p.switchType ?? 'single')).toLowerCase());
        if (yes(p.pilotLight)) parts.push(t('prop.pilotLight').toLowerCase());
        if (yes(p.signalLamp)) parts.push(t('prop.signalLamp').toLowerCase());
        break;
      case 'light':
        key += `|${p.lightType}`;
        parts.push(t('enum.lightType.' + String(p.lightType ?? 'standard')).toLowerCase());
        break;
      case 'appliance':
        key += `|${p.applianceType}`;
        // Appareil « Autre » nommé : une ligne par nom, comme sur le plan (début du nom dans le symbole, nom complet)
        if ((p.applianceType ?? 'other') === 'other' && String(p.name ?? '').trim()) {
          key += `|${String(p.name).trim()}`;
          named = true;
          parts.splice(0, 1, String(p.name).trim());
        } else parts.splice(0, 1, t('enum.applianceType.' + String(p.applianceType ?? 'other')));
        break;
      case 'protection':
        key += `|${p.device}|${Number(p.residualCurrent) > 0}`;
        parts.splice(0, 1, t('enum.device.' + String(p.device ?? 'mcb')));
        break;
      case 'relay':
        key += `|${p.relayType}`;
        parts.splice(0, 1, t('enum.relayType.' + String(p.relayType ?? 'relay')));
        break;
      case 'other':
        key += `|${p.otherType ?? ''}|${p.otherType ? '' : p.name ?? ''}`;
        if (p.otherType) parts.splice(0, 1, t('enum.otherType.' + String(p.otherType)));
        else if (p.name) parts.push(String(p.name));
        break;
      case 'detector':
        key += `|${p.detectorType ?? 'motion'}`;
        parts.splice(0, 1, t('enum.detectorType.' + String(p.detectorType ?? 'motion')));
        break;
      case 'bell':
        key += `|${p.bellType ?? 'bell'}`;
        parts.splice(0, 1, t('enum.bellType.' + String(p.bellType ?? 'bell')));
        break;
    }
    // Variantes du dessin (prises avec interrupteur, installé dans un tableau, domotique, bouton protégé…)
    for (const k of ['socketKind', 'inBoard', 'ctlPush', 'ctlWireless', 'ctlTimer', 'ctlDetection', 'ctlExtension', 'protected'] as const) {
      if (n.kind !== 'socket' && n.kind !== 'switch' && n.kind !== 'pushButton') continue;
      const v = p[k];
      if (v === undefined || v === false || v === '') continue;
      key += `|${k}=${String(v)}`;
      parts.push(k === 'socketKind' ? t('enum.socketKind.' + String(v)).toLowerCase() : t('prop.' + k).toLowerCase());
    }
    const abbrText = isOffTable(n) && !named ? abbr(n) : '';
    if (!seen.has(key)) seen.set(key, { node: n, text: (abbrText && abbrText !== '?' ? `${abbrText} : ` : '') + parts.join(', '), offTable: isOffTable(n) });
  }
  return [...seen.values()];
}

/** Cartouche (bas de page). */
function Cartouche({ ctx, title, page, pages }: { ctx: Ctx; title: string; page: number; pages: number }) {
  const { project: p, t } = ctx;
  const m = p.meta;
  const rev = m.revisions?.[m.revisions.length - 1];
  const sign = <div className="sign-box">{t('print.dateSignature')}</div>;
  return (
    <div className="cartouche" style={{ height: CART_H + 'mm' }}>
      <div className="c-col c-doc">
        <div className="c-title">{title}</div>
        {ctx.docKind && <div className="c-kind">{t('print.kind.' + ctx.docKind)}</div>}
        <div>
          {t('print.page')} {page}/{pages}
        </div>
        {/* RGIE 3.1.2 : numéro, version et date de la version */}
        <div>
          {t('print.docNumber')} {m.docNumber?.trim() || '—'}
        </div>
        <div>
          {t('print.version')} {rev?.version ?? '1'} — {rev?.date ?? m.date}
        </div>
        <div className="c-brand">{APP_NAME}</div>
      </div>
      <div className="c-col">
        <div className="c-head">{t('print.installation')}</div>
        <div>{addr(m.site) || '—'}</div>
        {/* RGIE 3.1.2.1 : tension et nature du courant, mentionnées sur le schéma unifilaire (figure 3.1) */}
        <div>
          {t('print.supply')} : {m.supply || '—'}
          {m.mainCurrent ? ` — ${m.mainCurrent} A` : ''} — {t('project.earthing')} {m.earthing === 'TN' && m.tnVariant ? m.tnVariant : (m.earthing ?? t('project.unknown'))}
        </div>
        {m.ean && <div>EAN {m.ean}</div>}
        {ctx.labelFn.marked && <div className="c-mark">{t('marks.short')}</div>}
        {/* 5.4.2.1 c.2 7° : le schéma mentionne la prise de terre commune et la localisation du sectionneur commun */}
        {m.commonEarth && <div>{t('print.commonEarth')}</div>}
        {m.earthSwitchLocation && (
          <div>
            {t('project.earthSwitch')} : {m.earthSwitchLocation}
          </div>
        )}
      </div>
      <div className="c-col">
        <div className="c-head">{t('project.installer')}</div>
        <div>
          {m.installer?.name || '—'}
          {m.installer?.quality ? ` (${m.installer.quality})` : ''}
        </div>
        {m.installer?.vat && <div>TVA {m.installer.vat}</div>}
        {sign}
      </div>
      <div className="c-col">
        <div className="c-head">{t('project.inspectionBody')}</div>
        <div>{m.inspectionBodyName || ' '}</div>
        {sign}
      </div>
      <div className="c-col">
        <div className="c-head">{t('print.owner')}</div>
        <div>{m.client?.name || '—'}</div>
        <div>{addr(m.client?.address)}</div>
        {sign}
      </div>
    </div>
  );
}

/** Zone de dessin : contenu SVG ajusté (vectoriel). */
function Drawing({ vb, className, children }: { vb: { x: number; y: number; w: number; h: number }; className: string; children: ReactNode }) {
  return (
    <svg className={'canvas ' + className} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet">
      {children}
    </svg>
  );
}

export function buildPages(ctx: Ctx, format: PaperFormat, sec: PrintSections): PageDef[] {
  const { project, t, labelFn, numbering } = ctx;
  const paper = PAPER[format];
  const aw = paper.w - 2 * PAD; // mm
  const ah = paper.h - 2 * PAD - CART_H - 4;
  const pages: PageDef[] = [];
  /** Page de synthèse (une seule page) : position, contenu et hauteur estimée, pour y ajouter les constats s'ils tiennent. */
  let summary: { index: number; body: ReactNode; height: number } | null = null;
  /** Portrait si le dessin (w × h) y est imprimé plus grand qu'en paysage : tableau de plusieurs rangées, plan plus haut que large. */
  // Zone de dessin d'une page portrait
  const pw = paper.h - 2 * PAD;
  const ph = paper.w - 2 * PAD - CART_H - 4;
  const portraitFor = (w: number, h: number) => Math.min(pw / w, ph / h) > Math.min(aw / w, ah / h);

  if (sec.unifilar) {
    const lay = layoutUnifilar(project.roots, labelFn, { up: project.meta.unifilarDirection !== 'down' });
    // Une page si le schéma y tient lisible (texte de 10 unités ≥ 2 mm) ; sinon découpé entre les départs, sur des pages
    // de largeurs voisines (src/print/unifilarPages.ts).
    const { pages: tiles } = unifilarPages(lay.prims, aw, ah);
    tiles.forEach((tile, i) =>
      pages.push({
        kind: tiles.length > 1 ? `${t('print.unifilar')} (${i + 1}/${tiles.length})` : t('print.unifilar'),
        body: (
          <Drawing vb={tile.vb} className="unifilar">
            <UnifilarPrims prims={tile.prims} />
          </Drawing>
        ),
      }),
    );
  }

  if (sec.plan)
    for (const pg of project.plan.pages) {
      if (!pg.walls.length && !pg.symbols.length && !(pg.furniture ?? []).length) continue;
      const b = planBounds(pg, project.plan);
      pages.push({
        kind: `${t('print.plan')} — ${pg.name}`,
        portrait: portraitFor(b.w, b.h),
        body: (
          <Drawing vb={b} className="plan">
            <Walls page={{ ...pg, images: pg.images.filter((im) => !im.background) }} sel={null} />
            {pg.symbols.map((s) => {
              const node = [...walk(project.roots)].find((w) => w.node.id === s.nodeId)?.node;
              if (!node) return null;
              const ref = numbering.get(node.id);
              return (
                <g key={s.nodeId} transform={`translate(${s.pos.x},${s.pos.y})`}>
                  <g transform={`scale(${S}) rotate(${s.rotation})`}>
                    <PlanSymbol node={node} selected={false} sev={null} />
                  </g>
                  {ref && (
                    <text x={0} y={-S * 16} fontSize={S * 9} textAnchor="middle" className="plan-ref">
                      {ref}
                    </text>
                  )}
                </g>
              );
            })}
          </Drawing>
        ),
      });
    }

  const encs = enclosures(project.roots);
  if (sec.board)
    for (const enc of encs) {
      const size = boardSize(enc.board);
      const { placed: devs } = placed(enc, project.boards?.[enc.board.id]);
      if (!devs.length) continue;
      const W = size.perRow * MOD + 2 * MARGIN;
      const H = rowTop(size.rows - 1) + DEV_H + MARGIN;
      pages.push({
        kind: `${t('print.board')} — ${labelFn.title(enc.board)}`,
        portrait: portraitFor(W, H),
        body: (
          <Drawing vb={{ x: 0, y: 0, w: W, h: H }} className="board">
            <rect x={MARGIN - 12} y={rowTop(0) - LABEL_H - 22} width={size.perRow * MOD + 24} height={size.rows * ROW_PITCH} rx={6} className="board-frame" />
            {Array.from({ length: size.rows }).map((_, r) => (
              <g key={r}>
                <rect x={MARGIN - 4} y={rowTop(r) + DEV_H / 2 - 17.5} width={size.perRow * MOD + 8} height={35} className="rail" />
                <rect x={MARGIN} y={rowTop(r) - LABEL_H - 4} width={size.perRow * MOD} height={LABEL_H} className="label-strip" />
              </g>
            ))}
            {devs.map((d) => (
              <g key={d.node.id}>
                <StripLabel x={MARGIN + d.col * MOD} y={rowTop(d.row) - LABEL_H - 4} w={d.width * MOD} text={labelText(d.node, numbering, t)} />
                <g transform={`translate(${MARGIN + d.col * MOD},${rowTop(d.row)})`}>
                  <DeviceFace n={d.node} width={d.width} ref_={numbering.get(d.node.id)} marks={labelFn.marks?.(d.node.id)} />
                </g>
              </g>
            ))}
          </Drawing>
        ),
      });
    }

  if (sec.circuits) {
    const rows = circuitRows(project, numbering, labelFn);
    // Lignes par page selon leur hauteur estimée dans les colonnes portrait (un nom long passe sur deux lignes)
    const cell = (s: string, c: number) => textLines(s, CIRCUIT_COLS[c] * (pw - 4));
    const starts = paginate(
      rows.map((r) => Math.max(cell(r.letter, 0), cell(r.name, 1), cell(r.protection, 2), cell(r.rcd || '—', 3), cell(r.cable || '—', 4))),
      ph - CIRCUIT_HEAD_H,
    );
    starts.forEach((i, k) => {
      const end = starts[k + 1] ?? rows.length;
      pages.push({
        kind: t('print.circuits'),
        portrait: true,
        body: (
          <>
            <table className="print-table">
              <colgroup>
                {CIRCUIT_COLS.map((w, c) => (
                  <col key={c} style={{ width: w * 100 + '%' }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th>{t('print.col.circuit')}</th>
                  <th>{t('print.col.name')}</th>
                  <th>{t('print.col.protection')}</th>
                  <th>{t('print.col.rcd')}</th>
                  <th>{t('print.col.cable')}</th>
                  <th>{t('print.col.points')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(i, end).map((r) => (
                  <tr key={r.id}>
                    <td className="b">{r.letter}</td>
                    <td>{r.name}</td>
                    <td>{r.protection}</td>
                    <td>{r.rcd || '—'}</td>
                    <td>{r.cable || '—'}</td>
                    <td>{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {labelFn.marked && <p className="legend-note">{t('marks.legend')}</p>}
          </>
        ),
      });
    });
  }

  if (sec.legend) {
    const items = legendItems(project, t);
    pages.push({
      kind: t('print.legend'),
      portrait: true,
      body: (
        <div className="legend-grid">
          {[...items.filter((x) => !x.offTable), ...items.filter((x) => x.offTable)].map((it, i, all) => {
            const orient = ['protection', 'meter', 'origin', 'earth', 'earthBar'].includes(it.node.kind) ? 'v' : 'h';
            const sz = symbolSize(it.node, orient);
            const vb = orient === 'v' ? `${-sz.w / 2 - 4} -2 ${sz.w + 8} ${sz.h + 4}` : `-2 ${-sz.h / 2 - 4} ${sz.w + 8} ${sz.h + 8}`;
            return (
              <div key={i} className={'legend-item' + (it.offTable && (i === 0 || !all[i - 1].offTable) ? ' legend-offtable-first' : '')} data-offtable={it.offTable ? t('print.legendOffTable') : undefined}>
                <svg className="canvas unifilar" viewBox={vb} style={{ width: '14mm', height: '9mm' }}>
                  <g className="sym">
                    <Symbol node={it.node} orient={orient} />
                  </g>
                </svg>
                <span>{it.text}</span>
              </div>
            );
          })}
          <p className="legend-note">{t('print.legendNote')}</p>
          {labelFn.marked && <p className="legend-note">{t('marks.legend')}</p>}
        </div>
      ),
    });
  }

  if (sec.labels)
    for (const enc of encs) {
      const size = boardSize(enc.board);
      const { placed: devs } = placed(enc, project.boards?.[enc.board.id]);
      if (!devs.length) continue;
      // Échelle 1:1 : 1 unité = 1 mm sur le papier
      const LH = 12;
      pages.push({
        kind: `${t('print.labels')} — ${labelFn.title(enc.board)}`,
        body: (
          <svg viewBox={`0 0 ${aw} ${ah}`} style={{ width: aw + 'mm', height: ah + 'mm' }} className="labels-sheet">
            <text x={0} y={5} fontSize={3}>
              {t('print.labelsHelp')}
            </text>
            {Array.from({ length: size.rows }).map((_, r) => (
              <g key={r} transform={`translate(0,${10 + r * (LH + 8)})`}>
                <rect x={0} y={0} width={size.perRow * MOD} height={LH} className="lbl-row" />
                {devs
                  .filter((d) => d.row === r)
                  .map((d) => (
                    <g key={d.node.id} transform={`translate(${d.col * MOD},0)`}>
                      <rect x={0} y={0} width={d.width * MOD} height={LH} className="lbl-cell" />
                      <text x={(d.width * MOD) / 2} y={4.6} fontSize={3.4} textAnchor="middle" fontWeight={700}>
                        {numbering.get(d.node.id) ?? ''}
                      </text>
                      <text x={(d.width * MOD) / 2} y={8.6} fontSize={Math.min(2.6, (d.width * MOD) / 7)} textAnchor="middle">
                        {fit(labelText(d.node, numbering, t, true), d.width * 6)}
                      </text>
                    </g>
                  ))}
              </g>
            ))}
          </svg>
        ),
      });
    }

  if (sec.qrLabel) {
    const m = project.meta;
    const payload = qrLabelPayload(m, t);
    const linked = isHttpsUrl(m.dossierUrl);
    const site = [[m.site?.street, m.site?.number].filter(Boolean).join(' '), [m.site?.postalCode, m.site?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    // Une étiquette par tableau, en deux exemplaires (une de réserve), à coller dans la porte : pictogramme de danger
    // électrique, nom du tableau, alimentation, Icc et schéma de mise à la terre ; une valeur inconnue reste à compléter
    // à la main (jamais supposée). Tableau principal : 90 × 60 mm, avec les coordonnées ; sous-tableau : 70 × 45 mm.
    const boards = encs.length ? encs.map((e) => e.board) : [null];
    const card = (b: ElNode | null, main: boolean, k: string) => {
      const icc = typeof b?.props.icc === 'number' && Number.isFinite(b.props.icc) && b.props.icc >= 0 ? b.props.icc : undefined;
      const supply = b ? boardSupply(project, b, main, t) : m.supply?.trim();
      // Sous-tableau sans Icc saisi : borne haute donnée par l'Icc saisi au tableau amont
      const iccMax = icc === undefined && b && !main ? upstreamBoardIcc(project, b) : undefined;
      return (
        <div key={k} className={'qr-label board-label' + (main ? '' : ' sub')}>
          <div className="qr-label-code">
            <ElectricHazard label={t('print.boardLabel.hazard')} />
            <QrCode text={payload} size="100%" label={t('print.qrLabel')} />
          </div>
          <div className="qr-label-text">
            <strong>
              {t('print.boardLabel.board')}
              {t('punct.colon')} {b ? labelFn.title(b) : <span className="blank" />}
            </strong>
            <div>
              {t('print.boardLabel.supply')}
              {t('punct.colon')} {supply || <span className="blank" />}
            </div>
            <div>
              {t('print.boardLabel.icc')}
              {t('punct.colon')}{' '}
              {icc !== undefined ? (
                fmtNum(icc, ctx.lang) + ' kA'
              ) : iccMax !== undefined ? (
                <>
                  ≤ {fmtNum(iccMax, ctx.lang)} kA <span className="qr-label-note">{t('print.boardLabel.iccUpstream')}</span>
                </>
              ) : (
                <>
                  <span className="blank short" /> kA
                </>
              )}
            </div>
            <div>
              {t('print.boardLabel.earthing')}
              {t('punct.colon')} {(m.earthing === 'TN' && m.tnVariant ? m.tnVariant : m.earthing) ??
                EARTHINGS.map((e) => (
                  <span key={e} className="opt">
                    ☐ {e}
                  </span>
                ))}
            </div>
            <div className="qr-label-contact">
              {main && <div>{site || '—'}</div>}
              <div>
                {t('print.docNumber')} {m.docNumber?.trim() || '—'}
                {main ? '' : ' — ' + t('print.qrLabelTitle')}
              </div>
              {main && <div>{[m.installer?.name, m.installer?.phone].filter(Boolean).join(' — ') || '—'}</div>}
              {main && <div className="qr-label-scan">{t(linked ? 'print.qrLabelScanLink' : 'print.qrLabelScanText')}</div>}
            </div>
          </div>
        </div>
      );
    };
    // Rangées de deux étiquettes, réparties sur autant de pages que nécessaire
    const rows = boards.map((b, i) => ({ h: (i === 0 ? BOARD_LABEL_H : SUB_LABEL_H) + LABEL_GAP, cards: [0, 1].map((c) => card(b, i === 0, i + '-' + c)) }));
    const pageRows: (typeof rows)[] = [[]];
    let used = QR_NOTE_H;
    for (const r of rows) {
      if (used + r.h > ph && pageRows[pageRows.length - 1].length) {
        pageRows.push([]);
        used = QR_NOTE_H;
      }
      pageRows[pageRows.length - 1].push(r);
      used += r.h;
    }
    for (const [i, rs] of pageRows.entries())
      pages.push({
        kind: t('print.qrLabel'),
        portrait: true,
        noWatermark: true,
        body: (
          <div className="qr-labels">
            {i === 0 && <p className="legend-note">{t(linked ? 'print.qrLabelHelpLink' : 'print.qrLabelHelpText')}</p>}
            <div className="qr-grid">{rs.flatMap((r) => r.cards)}</div>
          </div>
        ),
      });
  }

  if (sec.measures) {
    const m = project.measurements;
    // Valeur reprise d'un document (import) ou d'une photo, non confirmée : jamais « conforme » sur le dossier imprimé
    const unsure = uncertainInputs(project).fields;
    // Mesure non notée : faite par l'organisme agréé lors du contrôle (RGIE 6.4.5), indiquée sur le dossier qui lui est remis
    const toMeasure = ctx.docKind === 'reception' || ctx.docKind === 'complete' ? t('print.meas.atInspection') : '—';
    const missing = (ruleId: string) => ctx.findings.some((f) => f.ruleId === ruleId && leftToInspection(f));
    const okKo = (ok: boolean | undefined, field?: string) =>
      ok === undefined ? toMeasure : field && unsure.has('measurements.' + field) ? t('meas.unconfirmed') : ok ? t('meas.ok') : t('meas.ko');
    const rows: [string, string, string, string][] = [
      [t('project.earthResistance'), m.earthResistanceOhm !== undefined ? `${m.earthResistanceOhm} Ω` : '—', t('meas.earthRequirement', { max: EARTH_MAX.value, extra: EARTH_EXTRA_MEASURES_ABOVE.value }), m.earthResistanceOhm === undefined ? toMeasure : okKo(m.earthResistanceOhm < EARTH_MAX.value, 'earthResistanceOhm')],
      [t('project.insulation'), m.insulationMOhm !== undefined ? `${m.insulationMOhm} MΩ` : '—', `≥ ${String(INSULATION_MIN.value).replace('.', t('num.decimal'))} MΩ`, m.insulationMOhm === undefined ? (allCircuitsInsulationMeasured(project) ? '—' : toMeasure) : okKo(m.insulationMOhm >= INSULATION_MIN.value, 'insulationMOhm')],
      [t('project.bonding'), '', '', okKo(m.bondingOk, 'bondingOk')],
    ];
    if (missing('R-BONDING-SUPP')) rows.push([t('project.suppBonding'), '', '', toMeasure]);
    const covered = (r: ElNode) => {
      const l = [...walk(r.children)].filter((w) => w.node.kind === 'protection' && numbering.get(w.node.id)).map((w) => numbering.get(w.node.id)!);
      return l.length ? ` (${l.length > 3 ? `${l[0]}–${l[l.length - 1]}` : l.join(', ')})` : '';
    };
    for (const { node } of walk(project.roots)) {
      if (node.kind !== 'protection' || !(Number(node.props.residualCurrent) > 0)) continue;
      const test = m.rcdTests?.[node.id];
      const max = String(node.props.rcdType ?? '').toUpperCase().includes('S') ? RCD_TRIP_MAX.value.selective : RCD_TRIP_MAX.value.general;
      rows.push([
        `${t('meas.rcd')} ${node.props.ratedCurrent ? node.props.ratedCurrent + ' A ' : ''}${node.props.residualCurrent} mA${node.props.rcdType ? ' ' + node.props.rcdType : ''}${covered(node)}`,
        test?.tripMs !== undefined ? `${test.tripMs} ms` : '—',
        `≤ ${max} ms`,
        okKo(test?.ok ?? (test?.tripMs !== undefined ? test.tripMs <= max : undefined), 'rcdTests'),
      ]);
    }
    pages.push({
      kind: t('print.measures'),
      portrait: true,
      body: (
        <div style={{ width: '100%', alignSelf: 'flex-start' }}>
          <table className="print-table">
            <thead>
              <tr>
                <th>{t('print.meas.item')}</th>
                <th>{t('print.meas.value')}</th>
                <th>{t('print.meas.limit')}</th>
                <th>{t('print.meas.result')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="legend-note">
            {[m.measuredOn && `${t('project.measuredOn')} : ${m.measuredOn}`, m.instrument && `${t('project.instrument')} : ${m.instrument}`].filter(Boolean).join(' — ')}
          </p>
          <p className="legend-note">{t('print.meas.note')}</p>
        </div>
      ),
    });
  }

  if (sec.bom) {
    const lines = billOfMaterials(project, numbering, ctx.lang, t, getRulePack(project.meta.ruleset).equivalents);
    // Lignes par page selon leur hauteur estimée dans les colonnes portrait (désignation et repères sur plusieurs
    // lignes, longueur sous la quantité d'un câble), titre de catégorie compris : pas de page presque vide à la fin.
    const cell = (s: string, c: number) => textLines(s, BOM_COLS[c] * (pw - 4));
    const heights = lines.map((l, i) => {
      const len = l.cat === 'cable' ? [l.length ? (l.estimated ? '≈ ' : '') + Math.round(l.length * 10) / 10 + ' m' : '', l.missingLength ? '+ ' + t('bom.noLength', { n: l.missingLength }) : ''].join(' ').trim() : '';
      const row = Math.max(1 + (len ? cell(len, 0) : 0), cell(l.desc, 1), cell(l.std, 2), cell(l.reference, 3), cell(l.refs.join(' '), 4));
      return row + (i === 0 || lines[i - 1].cat !== l.cat ? BOM_CAT_LINES : 0);
    });
    // Titre de catégorie répété en haut d'une page qui commence au milieu d'une catégorie
    const starts = paginate(heights, ph - BOM_HEAD_H - BOM_CAT_LINES * TABLE_LINE_H);
    starts.forEach((from, i) =>
      pages.push({
        kind: t('print.bom'),
        portrait: true,
        body: (
          <div>
            <BomTable lines={lines.slice(from, starts[i + 1] ?? lines.length)} compact cols={BOM_COLS} />
            {i === 0 && <p className="legend-note">{t('bom.help', { country: getRulePack(project.meta.ruleset).country })}</p>}
          </div>
        ),
      }),
    );
  }

  if (sec.checks) {
    // Synthèse, toujours imprimée : l'absence de constat n'est jamais présentée comme une conformité (ADR-0010) ;
    // exigences satisfaites / non satisfaites / sans données distinguées ; corrections proposées non exécutées.
    const counts = summarize(evaluateProject(project, ctx.findings));
    const corrections = proposedCorrections(project);
    // Liste des travaux sur plusieurs pages (revue du 29/11/2026, point 10) : quelques lignes sous la synthèse, la suite
    // sur des pages « Synthèse » de même format.
    // Même nombre de lignes qu'en paysage : la page portrait est plus haute mais plus étroite (lignes sur deux lignes)
    const first = format === 'A3' ? 14 : 8;
    const next = format === 'A3' ? 34 : 22;
    const chunks: (typeof corrections)[] = [corrections.slice(0, first)];
    for (let i = first; i < corrections.length; i += next) chunks.push(corrections.slice(i, i + next));
    const correctionTable = (list: typeof corrections, k: number) =>
      list.length > 0 && (
        <>
          <p className="b">{k === 0 ? t('print.corrections', { n: corrections.length }) : t('print.correctionsMore', { n: corrections.length })}</p>
          <table className="print-table">
            <colgroup>
              {CORRECTION_COLS.map((w, c) => (
                <col key={c} style={{ width: w * 100 + '%' }} />
              ))}
            </colgroup>
            <tbody>
              {list.map((c) => {
                const state = correctionState(project, c, ctx.findings);
                return (
                  <tr key={c.id} className="print-correction">
                    <td className="b">{numbering.get(c.nodeId) ?? ''}</td>
                    <td>
                      {t(c.text.key, c.text.params)}
                      {!state.ok && <div className="small">{t('correction.stale', { reason: t('correction.stale.' + state.reason) })}</div>}
                    </td>
                    <td className="small">{c.ruleId}</td>
                    <td className="small">{c.at.slice(0, 10)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      );
    const requirements = t('check.requirements', { ok: counts.satisfied, nok: counts.notSatisfied, na: counts.notApplicable, pending: counts.insufficientData + counts.toVerify, rec: counts.recommendation });
    const countsText = t('check.counts', { nc: ctx.findings.filter(isPhysicalNonCompliance).length, verify: ctx.findings.filter(needsVerification).length, doc: ctx.findings.filter(isDocumentary).length });
    const summaryBody = (
      <div className="print-summary">
        <p className="print-note">
          {t('check.disclaimer')} {t('check.liability')}
        </p>
        <p>{requirements}</p>
        <p>{countsText}</p>
        {!ctx.findings.length && <p className="b">{t('check.ok')}</p>}
        {labelFn.marked && <p className="legend-note">{t('marks.legend')}</p>}
        {correctionTable(chunks[0], 0)}
      </div>
    );
    // Hauteur estimée (mm) : note, paragraphes (police de 3,7 mm, interligne 1,4, marges), liste des travaux
    const para = (text: string, font: number) => textLines(text, ((pw - 4) * 3) / font) * font * 1.4 + font;
    const correctionLines = chunks[0].map((c) => {
      const state = correctionState(project, c, ctx.findings);
      const w = CORRECTION_COLS[1] * (pw - 4);
      // Raison d'un travail périmé : texte « small » (12 px ≈ 3,2 mm) sous le travail, avec ses propres lignes
      const stale = state.ok ? 0 : textLines(t('correction.stale', { reason: t('correction.stale.' + state.reason) }), (w * 3) / 3.2);
      return textLines(t(c.text.key, c.text.params), w) + stale + TABLE_ROW_PAD;
    });
    const height =
      para(t('check.disclaimer') + ' ' + t('check.liability'), 2.6) +
      para(requirements, 3.7) +
      para(countsText, 3.7) +
      (ctx.findings.length ? 0 : para(t('check.ok'), 3.7)) +
      (labelFn.marked ? para(t('marks.legend'), 2.4) : 0) +
      (chunks[0].length ? para(t('print.corrections', { n: corrections.length }), 3.7) + correctionLines.reduce((a, b) => a + b, 0) * TABLE_LINE_H : 0);
    if (chunks.length === 1) summary = { index: pages.length, body: summaryBody, height };
    pages.push({ kind: t('print.summary'), portrait: true, body: summaryBody });
    for (let k = 1; k < chunks.length; k++) pages.push({ kind: t('print.summary'), portrait: true, body: <div className="print-summary">{correctionTable(chunks[k], k)}</div> });
  }

  if (sec.checks && ctx.findings.length) {
    // Tous les constats, sur autant de pages que nécessaire : travaux, vérifications sur place, informations à
    // compléter, puis « Exigences documentaires » (ADR-0007 : une lacune du dossier n'est jamais présentée comme une non-conformité physique),
    // bloquants d'abord, puis par statut ; l'état de connaissance (inconnu, déduit, contradictoire…) est indiqué.
    const rows = findingRows(ctx.findings);
    // Pages remplies selon la hauteur estimée des lignes (un constat long prend plusieurs lignes de texte), pas selon un
    // nombre fixe de constats : la page ne déborde plus.
    const lines = (r: (typeof rows)[number]) =>
      r.head
        ? 2
        : Math.max(
            // État de connaissance : bloc à part sous le statut
            textLines(t('status.' + (r.f.status ?? 'warning')) + blockingText(r.f, t), CHECK_COLS[0] * (pw - 4)) +
              (knowledgeText(r.f, t) ? textLines(knowledgeText(r.f, t), CHECK_COLS[0] * (pw - 4)) : 0),
            // Même texte que la cellule, mention « Dérogation : » comprise
            textLines(
              ruleText(r.f, t) + (r.f.derogation ? ' — ' + t('status.derogation') + t('punct.colon') + ' ' + derogationText(r.f.derogation, t) : ''),
              CHECK_COLS[2] * (pw - 4),
            ),
            textLines(r.f.ruleId, CHECK_COLS[3] * (pw - 4)),
          );
    const heights = rows.map(lines);
    const starts = paginate(heights, ph - CHECK_NOTE_H);
    const table = (from: number, to: number) => (
      <table className="print-table checks-table">
        <colgroup>
          {CHECK_COLS.map((w, c) => (
            <col key={c} style={{ width: w * 100 + '%' }} />
          ))}
        </colgroup>
        <tbody>
          {rows.slice(from, to).map((r, j) =>
            r.head ? (
              <tr key={j}>
                <td colSpan={4} className="b">
                  {t('requirement.' + r.head)}
                  <span className="small"> — {t('requirement.' + r.head + '.help')}</span>
                </td>
              </tr>
            ) : (
              <tr key={j}>
                <td className="b">
                  {t('status.' + (r.f.status ?? 'warning'))}
                  {blockingText(r.f, t)}
                  {knowledgeText(r.f, t) && <div className="small">{knowledgeText(r.f, t)}</div>}
                </td>
                <td>{r.f.nodeId ? numbering.get(r.f.nodeId) ?? '' : ''}</td>
                <td>
                  {ruleText(r.f, t)}
                  {r.f.derogation ? ' — ' + t('status.derogation') + t('punct.colon') + ' ' + derogationText(r.f.derogation, t) : ''}
                </td>
                <td className="small">{r.f.ruleId}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    );
    const note = (
      <p className="print-note">
        {t('check.disclaimer')} {t('check.liability')}
      </p>
    );
    // Synthèse et premiers constats sur la même page quand ils y tiennent (la synthèse porte déjà la note)
    const firstEnd = starts[1] ?? rows.length;
    const firstH = heights.slice(0, firstEnd).reduce((a, b) => a + b + TABLE_ROW_PAD, 0) * TABLE_LINE_H;
    const merged = summary !== null && summary.height + SUMMARY_GAP_H + firstH <= ph;
    if (merged && summary)
      pages[summary.index] = {
        kind: t('print.checks'),
        portrait: true,
        body: (
          <>
            {summary.body}
            {table(0, firstEnd)}
          </>
        ),
      };
    starts.forEach((i, k) => {
      if (merged && k === 0) return;
      pages.push({
        kind: t('print.checks'),
        portrait: true,
        body: (
          <>
            {note}
            {table(i, starts[k + 1] ?? rows.length)}
          </>
        ),
      });
    });
  }
  return pages;
}

/** Page des constats : largeur des colonnes (statut, repère, constat, règle), fractions de la largeur du tableau. */
const CHECK_COLS = [0.2, 0.06, 0.6, 0.14];
/** Liste des circuits : largeur des colonnes (circuit, usage, protection, différentiel, canalisation, points). */
const CIRCUIT_COLS = [0.08, 0.32, 0.2, 0.16, 0.14, 0.1];
/** Hauteur d'une ligne de texte des tableaux imprimés (police de 3 mm, interligne 1,2 : styles.css), en mm. */
const TABLE_LINE_H = 3.6;
/** Marges et bordures d'une ligne de tableau, en lignes de texte. */
const TABLE_ROW_PAD = 0.6;
/** Note en tête de la page des constats ; en-tête et note de la liste des circuits (mm). */
const CHECK_NOTE_H = 12;
/** Marge de sécurité entre la synthèse et les constats placés sur la même page (mm). */
const SUMMARY_GAP_H = 12;
/** Liste des travaux de la synthèse : largeur des colonnes (repère, travail, règle, date). */
const CORRECTION_COLS = [0.08, 0.62, 0.16, 0.14];
const CIRCUIT_HEAD_H = 16;
/** Étiquettes des tableaux : hauteur (tableau principal, sous-tableau), espace entre deux rangées, note (mm). */
const BOARD_LABEL_H = 60;
const SUB_LABEL_H = 45;
const LABEL_GAP = 6;
const QR_NOTE_H = 10;
/** Schémas de mise à la terre proposés à cocher quand il n'est pas connu. */
const EARTHINGS = ['TT', 'TN', 'IT'] as const;

/**
 * Pictogramme officiel de danger électrique (ISO 7010 W012, signal de danger de la directive 92/58/CEE) : triangle
 * jaune à bord noir aux coins arrondis, éclair noir terminé par une flèche.
 */
function ElectricHazard({ label }: { label: string }) {
  return (
    <svg className="hazard-sign" viewBox="0 0 100 88" role="img" aria-label={label}>
      <path d="M50 5 L95 83 L5 83 Z" fill="#000" stroke="#000" strokeWidth="8" strokeLinejoin="round" />
      <path d="M50 17 L85 77 L15 77 Z" fill="#f9a800" />
      <path d="M58 30 L45 52 L56 50 L47.5 66" fill="none" stroke="#000" strokeWidth="4.2" strokeLinejoin="miter" />
      <path d="M41.5 76 L43 62.5 L52 67.5 Z" fill="#000" />
    </svg>
  );
}

/** Liste du matériel : largeur des colonnes (quantité, désignation, norme, référence, repères). */
const BOM_COLS = [0.09, 0.3, 0.2, 0.15, 0.26];
/** Liste du matériel : en-tête du tableau (deux lignes), note et légende des « ? » sous le tableau (mm). */
const BOM_HEAD_H = 26;
/** Titre de catégorie de la liste du matériel (marge haute comprise), en lignes de texte. */
const BOM_CAT_LINES = 1.8;

/** Début de chaque page pour des lignes de tableau de `lines` lignes de texte, dans une hauteur de `height` mm. */
export function paginate(lines: number[], height: number): number[] {
  const budget = height / TABLE_LINE_H;
  const starts: number[] = [];
  for (let i = 0, used = Infinity; i < lines.length; i++) {
    const h = lines[i] + TABLE_ROW_PAD;
    if (used + h > budget && used > 0) {
      starts.push(i);
      used = 0;
    }
    used += h;
  }
  return starts.length ? starts : [0];
}

/** Nombre de lignes estimé d'un texte de 3 mm dans une colonne de `width` mm (marges de cellule déduites, mots entiers). */
export function textLines(text: string, width: number): number {
  const perLine = Math.max(8, Math.floor((width - 3) / (3 * 0.55)));
  let n = 1;
  let len = 0;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const l = Math.min(w.length, perLine);
    if (len && len + 1 + l > perLine) {
      n++;
      len = l;
    } else len += (len ? 1 : 0) + l;
  }
  return n;
}

/**
 * Lignes de la page des constats : titre de groupe (travaux, vérifications sur place, informations à compléter,
 * exigences documentaires) puis constats triés.
 */
export function findingRows(findings: Finding[]): ({ head: FindingGroup; f?: undefined } | { head?: undefined; f: Finding })[] {
  const sorted = [...findings].sort((a, b) => findingRank(a) - findingRank(b));
  const out: ({ head: FindingGroup; f?: undefined } | { head?: undefined; f: Finding })[] = [];
  for (const head of FINDING_GROUPS) {
    const list = sorted.filter((f) => findingGroup(f) === head);
    if (!list.length) continue;
    out.push({ head });
    for (const f of list) out.push({ f });
  }
  return out;
}

function labelText(n: ElNode, numbering: Map<string, string>, t: Ctx['t'], nameOnly = false): string {
  if (n.props.circuitName) return nameOnly ? String(n.props.circuitName) : [numbering.get(n.id), String(n.props.circuitName)].filter(Boolean).join(' ');
  if (Number(n.props.residualCurrent) > 0) return `${t('label.diff')} ${n.props.residualCurrent} mA`;
  return nameOnly ? '' : numbering.get(n.id) ?? '';
}

/** Texte de la bande d'étiquettes, coupé sur 2 lignes à la largeur de l'appareil (jamais sur le voisin). */
export function stripLines(text: string, widthMm: number, font: number): string[] {
  const max = Math.max(3, Math.floor((widthMm - 1) / (font * 0.56)));
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? cur + ' ' + w : w;
    if (cand.length <= max) cur = cand;
    else {
      if (cur) lines.push(cur);
      cur = w.length > max ? w.slice(0, max) : w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) lines.splice(1, lines.length - 1, (lines.slice(1).join(' ').slice(0, max - 1) + '…'));
  return lines.map((l) => (l.length > max ? l.slice(0, max - 1) + '…' : l));
}

function StripLabel({ x, y, w, text }: { x: number; y: number; w: number; text: string }) {
  const font = Math.min(5.5, w / 3.2);
  const lines = stripLines(text, w, font);
  const top = y + (LABEL_H - lines.length * font * 1.1) / 2 + font * 0.85;
  return (
    <text x={x + w / 2} y={top} fontSize={font} textAnchor="middle" className="label-text">
      {lines.map((l, i) => (
        <tspan key={i} x={x + w / 2} dy={i ? font * 1.1 : 0}>
          {l}
        </tspan>
      ))}
    </text>
  );
}

function fit(s: string, max: number) {
  return s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s;
}

export function PrintDocument({ ctx, format, sections }: { ctx: Ctx; format: PaperFormat; sections: PrintSections }) {
  const paper = PAPER[format];
  const pages = buildPages(ctx, format, sections);
  const landscape: CSSProperties = { width: paper.w + 'mm', height: paper.h + 'mm', padding: PAD + 'mm' };
  const portrait: CSSProperties = { ...landscape, width: paper.h + 'mm', height: paper.w + 'mm' };
  return (
    <div className="print-doc">
      {pages.map((pg, i) => (
        <section key={i} className={'print-page' + (pg.portrait ? ' portrait' : '')} style={pg.portrait ? portrait : landscape}>
          <div className="print-body">{pg.body}</div>
          {pg.noWatermark ? null : ctx.draft !== 'none' ? (
            <div className={'watermark' + (ctx.draft === 'nonCompliant' ? '' : ' light')}>{ctx.t(DRAFT_KEYS[ctx.draft])}</div>
          ) : (
            ctx.docKind === 'working' && <div className="watermark light">{ctx.t('print.workingDoc')}</div>
          )}
          <Cartouche ctx={ctx} title={pg.kind} page={i + 1} pages={pages.length} />
        </section>
      ))}
    </div>
  );
}
