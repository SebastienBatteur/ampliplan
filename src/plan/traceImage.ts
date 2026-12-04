/**
 * Liaison navigateur de src/plan/trace.ts : lecture de l'image de fond, redressement, détection des murs,
 * et conversion pixels ↔ millimètres du plan (position, taille et rotation de l'image sur la page).
 */
import { aiDoors, attachedOnly, cotesInMm, doorSide, facadeOpenings, fitCotes, joinEnds, matchAiWalls, openingsOnSide, trimOvershoots, wallsForDoors, type CoteFit, type PlanHints, type SwingHint } from './cotes';
import type { PlanPage, Pt } from '../model/types';
import { I18nError } from '../i18n/error';
import { applyH, bandGaps, clipToPolygon, darkMask, density, doorsFromGaps, extractWalls, homography, insetOutline, linePairs, opening, outlineEdges, outlineQuad, quadSize, rectify, rectifyMargins, squareOutline, thinLines, toGray, wallLikeShare, type RGBA, type WallPx } from './trace';

type Bg = PlanPage['images'][number];

export async function loadRGBA(href: string): Promise<RGBA> {
  const img = new Image();
  // Référence de document (format v2) : image d'affichage, aux dimensions mémorisées dans le projet
  img.src = await (await import('../io/projectData')).resolveImageSrc(href);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { w: d.width, h: d.height, data: d.data };
}

export function toDataUrl(img: RGBA): string {
  const c = document.createElement('canvas');
  c.width = img.w;
  c.height = img.h;
  const ctx = c.getContext('2d')!;
  // createImageData + set plutôt que new ImageData(img.data) : accepté quel que soit le tampon sous-jacent (TS 5.7+).
  const d = ctx.createImageData(img.w, img.h);
  d.data.set(img.data);
  ctx.putImageData(d, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

/** Point de la page (mm) → pixel de l'image. */
function pageToPx(bg: Bg, p: Pt, pw: number, ph: number): Pt {
  const a = (-bg.angle * Math.PI) / 180;
  const dx = p.x - bg.center.x;
  const dy = p.y - bg.center.y;
  const x = dx * Math.cos(a) - dy * Math.sin(a);
  const y = dx * Math.sin(a) + dy * Math.cos(a);
  return { x: ((x + bg.w / 2) / bg.w) * pw, y: ((y + bg.h / 2) / bg.h) * ph };
}

/** Pixel de l'image → point de la page (mm). */
export function pxToPage(bg: Bg, p: Pt, pw: number, ph: number): Pt {
  const x = (p.x / pw) * bg.w - bg.w / 2;
  const y = (p.y / ph) * bg.h - bg.h / 2;
  const a = (bg.angle * Math.PI) / 180;
  return { x: bg.center.x + x * Math.cos(a) - y * Math.sin(a), y: bg.center.y + x * Math.sin(a) + y * Math.cos(a) };
}

/**
 * Redresse le fond : `clicked` = coins (sur la page) d'un rectangle du plan, dans n'importe quel ordre, ou tous les
 * coins extérieurs du bâtiment, dans l'ordre du tour (voir `outlineQuad`) ; `size` = dimensions réelles hors tout
 * (mm). Sans dimensions, le rectangle hors tout garde ses proportions sur la photo : le fond est droit mais reste à
 * mettre à l'échelle. Toute la photo est gardée autour (rien n'est rogné) ; le rectangle hors tout est placé à partir
 * de son coin haut-gauche. Les coins cliqués, redressés, sont gardés comme contour du bâtiment (`outline`) pour
 * « Tracer les murs » ; un rectangle (4 coins) est aussi gardé comme cadre (`frame`, anciens fichiers).
 */
export async function rectifyBackground(bg: Bg, clicked: Pt[], size: { w: number; h: number } | null): Promise<Bg> {
  const corners = outlineQuad(clicked);
  if (!corners) throw new I18nError('imp.trace.outline', undefined, 'Contour non reconnu : cliquez les coins extérieurs dans l’ordre du tour.');
  const src = await loadRGBA(bg.href);
  const cpx = corners.map((p) => pageToPx(bg, p, src.w, src.h));
  const real = size ?? quadSize(corners);
  const mg = rectifyMargins(cpx, src.w, src.h, real);
  // Résolution : environ 2000 px pour le rectangle, 4000 px au plus pour l'ensemble
  const k = Math.min(2000 / Math.max(real.w, real.h), 4000 / Math.max(real.w + mg.l + mg.r, real.h + mg.t + mg.b)); // px par mm
  const { img, origin } = rectify(src, cpx, { w: real.w * k, h: real.h * k }, { l: mg.l * k, t: mg.t * k, r: mg.r * k, b: mg.b * k });
  const w = img.w / k;
  const h = img.h / k;
  const tl = corners[0];
  // Coins cliqués → image redressée (pixels) → page : contour du bâtiment
  const fwd = homography(cpx, [
    { x: origin.x, y: origin.y },
    { x: origin.x + real.w * k, y: origin.y },
    { x: origin.x + real.w * k, y: origin.y + real.h * k },
    { x: origin.x, y: origin.y + real.h * k },
  ]);
  const toPage = (p: Pt) => {
    const q = applyH(fwd, pageToPx(bg, p, src.w, src.h));
    return { x: tl.x + (q.x - origin.x) / k, y: tl.y + (q.y - origin.y) / k };
  };
  return {
    ...bg,
    href: toDataUrl(img),
    w,
    h,
    angle: 0,
    center: { x: tl.x - origin.x / k + w / 2, y: tl.y - origin.y / k + h / 2 },
    frame: clicked.length === 4 ? { x: tl.x, y: tl.y, w: real.w, h: real.h } : undefined,
    outline: clicked.map(toPage),
  };
}

/** Contour des façades d'un fond redressé (page, mm), d'équerre ; rien si le fond n'est pas droit. */
export function facadeOutline(bg: Bg): Pt[] | null {
  if (Math.abs(bg.angle) > 0.01) return null;
  if (bg.outline) return squareOutline(bg.outline);
  const f = bg.frame;
  if (!f) return null;
  return [
    { x: f.x, y: f.y },
    { x: f.x + f.w, y: f.y },
    { x: f.x + f.w, y: f.y + f.h },
    { x: f.x, y: f.y + f.h },
  ];
}

/**
 * Détection des murs sur le fond de plan → murs de la page (mm).
 * Fond redressé (contour du bâtiment ou rectangle des façades connu) : les façades sont posées d'après le contour,
 * et la détection se limite à l'intérieur (les cotes et textes autour du plan sont ignorés).
 */
/** Résultat du tracé ; `cotes` présent quand des cotes lues ont servi (épaisseurs tirées des cotes ou par défaut). */
export interface TraceResult {
  walls: PlanPage['walls'];
  openings: PlanPage['openings'];
  cotes?: { used: number; tExt: number; tInt: number; fromCotes: boolean };
  /** Murs intérieurs lus par l'IA ayant servi (tri des traits vus sur l'image). */
  aiWalls?: number;
}

export async function tracePlan(bg: Bg, hints?: PlanHints): Promise<TraceResult> {
  return traceWalls(await loadRGBA(bg.href), bg, hints);
}

/** Détection des murs sur l'image du fond déjà chargée (pixels) ; voir `tracePlan`. */
export function traceWalls(src: RGBA, bg: Bg, hints?: Partial<PlanHints>): TraceResult {
  const pxPerMm = src.w / bg.w;
  const px = (mm: number) => Math.max(1, Math.round(mm * pxPerMm));
  const gray = toGray(src);
  // Murs intérieurs lus par l'IA : on cherche large sur l'image (cloisons fines) et l'IA fait le tri ; sans elle, on ne
  // garde que les traits nettement épais (moins de cloisons trouvées, mais pas de meubles).
  const aiWalls = (hints?.walls?.length ?? 0) >= 2 ? hints!.walls! : null;
  const { raw, mask } = wallMask(gray, px, aiWalls ? 20 : 40);
  const q = (v: number) => Math.round(v / 10) * 10;
  const outline = facadeOutline(bg);
  // Masques limités à l'intérieur du contour (avec 2 px de marge)
  if (outline) {
    const poly = insetOutline(outline.map((p) => pageToPx(bg, p, src.w, src.h)), -2);
    clipToPolygon(mask, src.w, src.h, poly);
    clipToPolygon(raw, src.w, src.h, poly);
  }
  // Murs pleins ou hachurés (densité de trait), sauf les traits seuls épais (lit, placard, plan de travail)
  const dense = extractWalls(mask, src.w, src.h, px(500), px(600)).filter(
    (w) => wallLikeShare(raw, src.w, src.h, w, px(60), Math.max(px(60), Math.round(w.thickness / 2)) + 2, !aiWalls) >= 0.5,
  );
  // Cloisons en double trait (deux traits fins parallèles distants de 6 à 22 cm), si pas déjà trouvées
  const sameWall = (p: WallPx, o: WallPx) => {
    const hp = Math.abs(p.b.y - p.a.y) < Math.abs(p.b.x - p.a.x);
    const ho = Math.abs(o.b.y - o.a.y) < Math.abs(o.b.x - o.a.x);
    if (hp !== ho) return false;
    const cp = hp ? p.a.y : p.a.x;
    const co = ho ? o.a.y : o.a.x;
    const [p0, p1] = [Math.min(hp ? p.a.x : p.a.y, hp ? p.b.x : p.b.y), Math.max(hp ? p.a.x : p.a.y, hp ? p.b.x : p.b.y)];
    const [o0, o1] = [Math.min(ho ? o.a.x : o.a.y, ho ? o.b.x : o.b.y), Math.max(ho ? o.a.x : o.a.y, ho ? o.b.x : o.b.y)];
    return Math.abs(cp - co) < px(150) && Math.min(p1, o1) - Math.max(p0, o0) > 0.5 * Math.min(p1 - p0, o1 - o0);
  };
  const doubles: WallPx[] = [];
  for (const d of linePairs(thinLines(raw, src.w, src.h, px(600), 2, Math.max(2, px(30))), px(60), px(220), px(600)))
    if (!dense.some((w) => sameWall(d, w)) && !doubles.some((w) => sameWall(d, w))) doubles.push(d);
  let walls = [...dense, ...doubles]
    .map((w) => {
      const a = pxToPage(bg, w.a, src.w, src.h);
      const b = pxToPage(bg, w.b, src.w, src.h);
      return { a: { x: q(a.x), y: q(a.y) }, b: { x: q(b.x), y: q(b.y) }, thickness: Math.max(50, q(w.thickness / pxPerMm)) };
    })
    .filter((w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) >= 300);
  if (!outline) return { walls, openings: [] };

  const sides = outlineEdges(outline);
  // Morceaux de façade détectés (parallèles et collés à un côté du contour) : on les remplace par l'enveloppe.
  const band = 450;
  const facade = (w: PlanPage['walls'][number]) => {
    const horiz = w.a.y === w.b.y;
    const c = horiz ? w.a.y : w.a.x;
    const lo = Math.min(horiz ? w.a.x : w.a.y, horiz ? w.b.x : w.b.y);
    const hi = Math.max(horiz ? w.a.x : w.a.y, horiz ? w.b.x : w.b.y);
    return sides.some((e) => e.horiz === horiz && Math.abs(c - e.c) < band && lo < e.to && hi > e.from);
  };
  const pieces = walls.filter(facade).map((w) => w.thickness).sort((a, b) => a - b);
  // Épaisseur des façades : mesurée si possible (le remplissage gris des photos est souvent pâle, d'où le minimum de 25 cm).
  let t = Math.min(500, Math.max(250, pieces.length ? pieces[Math.floor(pieces.length / 2)] : 250));
  walls = walls.filter((w) => !facade(w));
  // Murs de l'IA : traits vus confirmés (les autres, meubles et sanitaires, écartés), murs manquants ajoutés
  if (aiWalls) walls = matchAiWalls(walls, aiWalls);
  // Cotes lues : épaisseurs et cloisons placées d'après leurs valeurs ; murs non cotés gardés s'ils touchent un mur
  let fit: CoteFit | null = null;
  const inMm = hints?.cotes?.length ? cotesInMm(hints.cotes) : [];
  if (inMm.length) {
    fit = fitCotes(outline, walls, inMm);
    if (!fit.used) fit = null;
  }
  if (fit) {
    // Cloison déplacée par les cotes sur du papier blanc alors que l'image la montre à sa place (cote mal lue ou
    // rattachée au mauvais mur) : gardée à la place vue, avec l'épaisseur des cotes
    const before = walls;
    fit.walls = fit.walls.map((w, i) => {
      const o = before[i];
      if (!o || isHorizontal(o) !== isHorizontal(w)) return w;
      const c = (x: PlanPage['walls'][number]) => (isHorizontal(x) ? x.a.y : x.a.x);
      if (Math.abs(c(w) - c(o)) < 80) return w;
      if (inkAlong(raw, src.w, src.h, bg, w) >= 0.25 || inkAlong(raw, src.w, src.h, bg, o) < 0.5) return w;
      return isHorizontal(w) ? { ...w, a: { ...w.a, y: c(o) }, b: { ...w.b, y: c(o) } } : { ...w, a: { ...w.a, x: c(o) }, b: { ...w.b, x: c(o) } };
    });
  }
  if (fit) t = fit.tExt;
  const axis = insetOutline(outline, t / 2).map((p) => ({ x: q(p.x), y: q(p.y) }));
  const envelope = axis.map((a, i) => ({ a, b: axis[(i + 1) % axis.length], thickness: t }));
  if (fit) {
    const confirmed = aiWalls ? new Set(fit.walls.map((_, i) => i)) : fit.confirmed;
    const kept = attachedOnly(fit.walls, confirmed, envelope).filter((w) => w.thickness <= 300);
    walls = joinEnds(kept, envelope);
  } else if (aiWalls) walls = joinEnds(walls.filter((w) => w.thickness <= 300), envelope);
  else walls = interiorOnly(walls, envelope);
  // Bouts qui dépassent d'un mur sans rien toucher (boisseau, conduit) : coupés au mur traversé
  if (aiWalls || fit) walls = trimOvershoots(walls, envelope);
  // Portes intérieures : lues par l'IA si elle a lu les murs ; sinon cloisons interrompues de 60 à 130 cm (y compris
  // face à une façade)
  if (aiWalls) walls = wallsForDoors(walls, hints?.doors ?? [], envelope);
  const found = aiWalls ? { walls, doors: aiDoors(walls, hints?.doors ?? []) } : doorsFromGaps([...envelope, ...walls]);
  walls = found.walls.filter((w) => !envelope.some((e) => same(e, w)));
  // Les cloisons qui s'arrêtent à moins de 60 cm d'une façade la rejoignent (façade perpendiculaire qui passe là).
  const axes = outlineEdges(axis);
  const snapEnd = (p: Pt, horiz: boolean): Pt => {
    let best: { d: number; c: number } | null = null;
    for (const e of axes) {
      if (e.horiz === horiz) continue;
      const along = horiz ? p.y : p.x;
      if (along < e.from - 1 || along > e.to + 1) continue;
      const d = Math.abs((horiz ? p.x : p.y) - e.c);
      if (d < 600 + t / 2 && (!best || d < best.d)) best = { d, c: e.c };
    }
    if (!best) return p;
    return horiz ? { ...p, x: best.c } : { ...p, y: best.c };
  };
  walls = walls.map((w) => {
    const horiz = w.a.y === w.b.y;
    return { ...w, a: snapEnd(w.a, horiz), b: snapEnd(w.b, horiz) };
  });
  // Sens des portes : lu par l'IA (charnière, pièce où s'ouvre le battant), sinon charnière en a, côté 'left'
  const openings: PlanPage['openings'] = found.doors.map((d) => {
    const swing = (d as { swing?: SwingHint }).swing;
    const side = swing ? doorSide(d.a, d.b, swing) : { hinge: 'left' as const, mirrored: false };
    return { kind: 'door', a: d.a, b: d.b, width: d.width, hinge: side.hinge, ...(side.mirrored ? { mirrored: true } : {}) };
  });

  // Ouvertures des façades : parties claires dans l'épaisseur (hors angles), réunies de part et d'autre d'un montant ;
  // type lu par l'IA (porte, porte-fenêtre, porte de garage…), fenêtre sinon
  const P = (x: number, y: number) => pageToPx(bg, { x, y }, src.w, src.h);
  for (const [i, e] of sides.entries()) {
    if (e.to - e.from <= 2 * t) continue;
    const inner = e.c + e.inward * t;
    const c0 = Math.min(e.c, inner);
    const c1 = Math.max(e.c, inner);
    const from = e.horiz ? P(e.from + t, c0) : P(c0, e.from + t);
    const to = e.horiz ? P(e.to - t, c1) : P(c1, e.to - t);
    const ax = axes[i].c;
    const along = (g: number) => {
      const p = e.horiz ? pxToPage(bg, { x: g, y: from.y }, src.w, src.h) : pxToPage(bg, { x: from.x, y: g }, src.w, src.h);
      return q(e.horiz ? p.x : p.y);
    };
    // Papier de référence : bande de 50 cm dans la pièce, à 15 cm de la face intérieure du mur
    const p0 = e.c + e.inward * (t + 150);
    const p1 = e.c + e.inward * (t + 650);
    const pa = e.horiz ? P(e.from + t, p0) : P(p0, e.from + t);
    const pb = e.horiz ? P(e.to - t, p1) : P(p1, e.to - t);
    const gaps = bandGaps(gray, { x0: from.x, y0: from.y, x1: to.x, y1: to.y }, e.horiz, px(400), px(4000), {
      paper: { x0: pa.x, y0: pa.y, x1: pb.x, y1: pb.y },
      reach: px(400),
      dip: px(150),
    }).map(([g0, g1]) => [along(g0), along(g1)] as [number, number]);
    const ai = openingsOnSide(hints?.openings ?? [], e).map((o) => ({ ...o, lo: Math.max(o.lo, e.from + t), hi: Math.min(o.hi, e.to - t) })).filter((o) => o.hi - o.lo >= 400);
    for (const o of facadeOpenings(gaps, ai)) {
      const a = e.horiz ? { x: o.lo, y: ax } : { x: ax, y: o.lo };
      const b = e.horiz ? { x: o.hi, y: ax } : { x: ax, y: o.hi };
      if (o.kind === 'window' || o.kind === 'garageDoor' || o.kind === 'slidingDoor') {
        openings.push({ kind: o.kind, a, b, width: t });
        continue;
      }
      // Porte de façade : sens lu par l'IA ; sinon elle s'ouvre vers l'intérieur
      const inside = e.horiz ? { x: (a.x + b.x) / 2, y: ax + e.inward * 1000 } : { x: ax + e.inward * 1000, y: (a.y + b.y) / 2 };
      const side = doorSide(a, b, o.swing ?? { hinge: a, into: inside });
      openings.push({ kind: o.kind, a, b, width: t, hinge: side.hinge, ...(side.mirrored ? { mirrored: true } : {}) });
    }
  }
  const cotes = fit ? { used: fit.used, tExt: fit.tExt, tInt: fit.tInt, fromCotes: fit.fromCotes } : undefined;
  return { walls: [...envelope, ...walls], openings, cotes, aiWalls: aiWalls?.length };
}

/**
 * Cloisons plausibles à l'intérieur : pas plus de 30 cm d'épaisseur (au-delà : meuble ou texte noirci), et un morceau
 * court (moins de 1,2 m) seulement s'il touche un autre mur ou une façade (à 30 cm près) ; un morceau isolé est le
 * plus souvent une chaise, un lit ou un nom de pièce.
 */
export function interiorOnly(walls: PlanPage['walls'], envelope: PlanPage['walls']): PlanPage['walls'] {
  const thin = walls.filter((w) => w.thickness <= 300);
  const len = (w: PlanPage['walls'][number]) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  const near = (p: Pt, w: PlanPage['walls'][number], d: number) => {
    const vx = w.b.x - w.a.x;
    const vy = w.b.y - w.a.y;
    const l2 = vx * vx + vy * vy || 1;
    const s = Math.max(0, Math.min(1, ((p.x - w.a.x) * vx + (p.y - w.a.y) * vy) / l2));
    return Math.hypot(p.x - (w.a.x + s * vx), p.y - (w.a.y + s * vy)) <= d + w.thickness / 2;
  };
  return thin.filter((w) => len(w) >= 1200 || [...thin, ...envelope].some((o) => o !== w && (near(w.a, o, 300) || near(w.b, o, 300))));
}

/**
 * Pixels de mur : zones foncées (seuil local) et denses sur 10 cm, ce qui garde les murs pleins comme les murs hachurés
 * (deux traits et des hachures) ; les traits isolés (cotes, textes, contours de meubles) sont retirés.
 */
const isHorizontal = (w: PlanPage['walls'][number]) => w.a.y === w.b.y;

/**
 * Part de la longueur d'un mur (droit) où l'image montre un trait : un point foncé du masque à moins de la
 * demi-épaisseur (6 cm au moins) de son axe. Les 10 % de chaque bout ne comptent pas.
 */
export function inkAlong(mask: Uint8Array, w: number, h: number, bg: Bg, wall: PlanPage['walls'][number]): number {
  const horiz = isHorizontal(wall);
  const reach = Math.max(60, wall.thickness / 2);
  const lo = Math.min(horiz ? wall.a.x : wall.a.y, horiz ? wall.b.x : wall.b.y);
  const hi = Math.max(horiz ? wall.a.x : wall.a.y, horiz ? wall.b.x : wall.b.y);
  const c = horiz ? wall.a.y : wall.a.x;
  const n = 40;
  let hit = 0;
  for (let i = 0; i < n; i++) {
    const along = lo + (hi - lo) * (0.1 + (0.8 * (i + 0.5)) / n);
    let found = false;
    for (let d = -reach; d <= reach && !found; d += 20) {
      const p = pageToPx(bg, horiz ? { x: along, y: c + d } : { x: c + d, y: along }, w, h);
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]) found = true;
    }
    if (found) hit++;
  }
  return hit / n;
}

function wallMask(gray: ReturnType<typeof toGray>, px: (mm: number) => number, open: number): { raw: Uint8Array; mask: Uint8Array } {
  const raw = darkMask(gray, px(3000), 0.85);
  const dense = density(raw, gray.w, gray.h, px(50), 0.4);
  return { raw, mask: opening(dense, gray.w, gray.h, px(open)) };
}

const same = (p: PlanPage['walls'][number], q: PlanPage['walls'][number]) =>
  (p.a.x === q.a.x && p.a.y === q.a.y && p.b.x === q.b.x && p.b.y === q.b.y) || (p.a.x === q.b.x && p.a.y === q.b.y && p.b.x === q.a.x && p.b.y === q.a.y);
