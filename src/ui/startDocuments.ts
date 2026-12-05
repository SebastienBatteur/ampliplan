/**
 * Documents joints au projet (à sa création, dans l'onglet Projet ou depuis l'assistant de relevé), chacun selon son
 * type, choisi par l'utilisateur :
 *  - plan : fond de la première page du plan qui n'en a pas, sinon d'une nouvelle page (à mettre à l'échelle ensuite) ;
 *  - photo du tableau : photo du tableau principal, à caler dans la vue Tableau avant « Lire avec l'IA » ; s'il en a
 *    déjà une, la photo est gardée comme document ;
 *  - photo du compteur, ancien schéma, autre : gardés comme documents du dossier (sources de l'assistant), à ouvrir
 *    quand on en a besoin. La photo du compteur est aussi lue (lecture locale) pour proposer le réseau.
 *
 * Rien n'est lu ni déduit ici : un document ne change aucune valeur de l'installation.
 */
import type { Project } from '../model/types';
import { emptyPage, walk } from '../model/tree';
import { emptyEvidence, evidenceId, type SourceDoc, type SourceKind } from '../assist/evidence';
import { boardSize } from '../board/model';
import { MARGIN, MOD, rowTop } from './BoardView';
import { assetShaOf } from '../format/manifest';

export const DOC_TYPES = ['plan', 'boardPhoto', 'meterPhoto', 'oldSchema', 'other'] as const;
export type DocType = (typeof DOC_TYPES)[number];

/** Largeur d'un fond de plan sans échelle connue (mm) : à mettre à l'échelle ensuite. */
export const BG_DEFAULT_W = 12000;

/** Type proposé d'après le nom du fichier (l'utilisateur le confirme ou le change) ; rien si on ne sait pas. */
export function guessDocType(name: string, mime = ''): DocType | undefined {
  const n = name.toLowerCase();
  if (/compteur|meter|teller|z(?:ä|ae)hler/.test(n)) return 'meterPhoto';
  if (/unifil|eendraad|einlinien|schema|schéma|single.?line/.test(n)) return 'oldSchema';
  if (/tableau|coffret|board|verdeel|zekering|verteiler/.test(n)) return 'boardPhoto';
  if (/plan|grondplan|grundriss|floor/.test(n) || /\.dxf$/.test(n)) return 'plan';
  if (mime === 'application/pdf' || /\.pdf$/.test(n)) return 'plan';
  return undefined;
}

/** Document lu et rangé dans le magasin de fichiers, prêt à être joint. */
export interface ReadDoc {
  type: DocType;
  name: string;
  /** Référence de l'image (« asset:<sha256> », ou image intégrée si le magasin est indisponible). */
  href: string;
  sha256: string;
  mime?: string;
  size?: number;
  /** Image affichée (plan, photo du tableau) : taille en pixels ; plan DXF : largeur réelle. */
  w?: number;
  h?: number;
  widthMm?: number | null;
}

const SOURCE_KIND: Record<DocType, SourceKind> = { plan: 'planImage', boardPhoto: 'boardPhoto', meterPhoto: 'equipmentPhoto', oldSchema: 'oldSchema', other: 'other' };

/** Type d'un document gardé (pour l'afficher) ; `kindOf` : sorte de l'élément de l'arbre concerné. */
export function docTypeOf(s: SourceDoc, kindOf: (id: string) => string | undefined): DocType {
  if (s.kind === 'oldSchema') return 'oldSchema';
  if (s.kind === 'planImage' || s.kind === 'planPdf') return 'plan';
  if (s.kind === 'boardPhoto') return 'boardPhoto';
  if (s.kind === 'equipmentPhoto') {
    const k = s.about ? kindOf(s.about.nodeId) : undefined;
    return k === 'meter' ? 'meterPhoto' : k === 'board' ? 'boardPhoto' : 'other';
  }
  return 'other';
}

/** Range les documents dans le projet ; `planName(n)` : nom d'une nouvelle page de plan. */
export function placeDocuments(
  project: Project,
  docs: ReadDoc[],
  planName: (n: number) => string,
  now = new Date().toISOString(),
): { project: Project; plans: number; boardPhoto: boolean; kept: number; rejected: string[]; already: string[] } {
  let p = project;
  const rejected: string[] = [];
  // Fichier déjà joint (même empreinte : document gardé ou photo d'un tableau) : pas ajouté une seconde fois
  const already: string[] = [];
  const known = new Set([...(p.evidence?.sources ?? []).map((s) => s.sha256), ...Object.values(p.boards ?? {}).map((b) => assetShaOf(b.photo?.href))].filter(Boolean));
  let plans = 0;
  let boardPhoto = false;
  const sources: SourceDoc[] = [];
  const nodes = [...walk(p.roots)].map((x) => x.node);
  const board = nodes.find((n) => n.kind === 'board');
  const meter = nodes.find((n) => n.kind === 'meter');
  const keep = (d: ReadDoc, about?: string, kind: SourceKind = SOURCE_KIND[d.type]) => {
    // Original pas rangé dans le magasin de fichiers : rien à garder, le fichier est signalé non joint
    if (!d.sha256) {
      rejected.push(d.name);
      return;
    }
    sources.push({
      id: evidenceId('src'),
      sha256: d.sha256,
      kind,
      label: d.name,
      ...(d.mime ? { mime: d.mime } : {}),
      ...(d.size ? { size: d.size } : {}),
      addedAt: now,
      ...(about ? { about: { nodeId: about } } : {}),
    });
  };
  for (const d of docs) {
    if (d.type !== 'plan' && d.sha256) {
      if (known.has(d.sha256)) {
        already.push(d.name);
        continue;
      }
      known.add(d.sha256);
    }
    if (d.type === 'plan' && d.w && d.h) {
      const w = d.widthMm ?? BG_DEFAULT_W;
      const h = (d.h / d.w) * w;
      const image = { center: { x: w / 2, y: h / 2 }, w, h, angle: 0, href: d.href, background: true };
      const pages = [...p.plan.pages];
      const free = pages.findIndex((pg) => !pg.images.some((i) => i.background) && !pg.walls.length);
      if (free >= 0) pages[free] = { ...pages[free], images: [image, ...pages[free].images] };
      else pages.push({ ...emptyPage(planName(pages.length + 1)), images: [image] });
      p = { ...p, plan: { ...p.plan, pages } };
      plans++;
      continue;
    }
    if (d.type === 'boardPhoto' && board && d.w && d.h && !p.boards?.[board.id]?.photo) {
      const size = boardSize(board);
      const w = size.perRow * MOD;
      const layout = p.boards?.[board.id] ?? { slots: {} };
      const photo = { href: d.href, x: MARGIN, y: rowTop(0), w, h: (d.h / d.w) * w, opacity: 0.6, imgW: d.w, imgH: d.h };
      p = { ...p, boards: { ...p.boards, [board.id]: { ...layout, photo } } };
      boardPhoto = true;
      continue;
    }
    // Seconde photo du tableau : gardée comme document (pas comme photo lue : elle n'a pas de lecture)
    if (d.type === 'boardPhoto') keep(d, board?.id, 'equipmentPhoto');
    else if (d.type === 'meterPhoto') keep(d, meter?.id);
    else keep(d);
  }
  if (sources.length) {
    const ev = p.evidence ?? emptyEvidence();
    p = { ...p, evidence: { ...ev, sources: [...ev.sources, ...sources] } };
  }
  return { project: p, plans, boardPhoto, kept: sources.length, rejected, already };
}
