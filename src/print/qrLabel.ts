/**
 * Contenu du QR code de l'étiquette du coffret, sans serveur Voltaplan :
 *  - le lien vers le dossier PDF partagé par l'installateur depuis son propre cloud, s'il est renseigné (https) ;
 *  - sinon un court texte lisible hors ligne par n'importe quel lecteur de QR code : dossier, adresse, installateur,
 *    téléphone.
 */
import type { ElNode, Project, ProjectMeta } from '../model/types';
import { ancestors } from '../model/tree';

type T = (k: string, p?: Record<string, string | number>) => string;

export function isHttpsUrl(s: string | undefined): s is string {
  if (!s) return false;
  try {
    return new URL(s.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

const addr = (a: ProjectMeta['site']) =>
  [[a?.street, a?.number].filter(Boolean).join(' '), [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

export function qrLabelPayload(meta: ProjectMeta, t: T): string {
  if (isHttpsUrl(meta.dossierUrl)) return meta.dossierUrl!.trim();
  const lines = [
    t('qr.textTitle', { n: meta.docNumber?.trim() || '—' }),
    addr(meta.site),
    [meta.installer?.name, meta.installer?.phone].filter(Boolean).join(' — '),
    meta.installer?.email,
  ];
  return lines.filter((l) => l && l.trim()).join('\n');
}

/**
 * Alimentation d'un tableau pour son étiquette. Tableau principal : réseau du projet. Sous-tableau d'une installation
 * triphasée : selon les pôles de sa protection d'alimentation (tri- ou tétrapolaire : réseau du projet ; sinon
 * monophasé 230 V) ; pôles inconnus : `undefined` (à compléter à la main, jamais supposé).
 */
export function boardSupply(project: Project, board: ElNode, main: boolean, t: T): string | undefined {
  const supply = project.meta.supply?.trim() || undefined;
  if (main || !supply || !/^\s*3/.test(supply)) return supply;
  const feeder = ancestors(project.roots, board.id)
    .reverse()
    .find((n) => n.kind === 'protection');
  const poles = String(feeder?.props.poles ?? '');
  if (!poles) return undefined;
  return /^[34]/.test(poles) ? supply : t('print.boardLabel.mono');
}

/**
 * Icc présumé (kA) saisi au tableau le plus proche en amont d'un sous-tableau. L'Icc au sous-tableau ne le dépasse pas
 * (le câble entre les deux ne fait que le réduire) : une borne haute, jamais l'Icc lui-même. Le pouvoir de coupure du
 * disjoncteur d'arrivée n'en est pas une (filiation admise par le RGIE 4.4.1.3, disjoncteur sous-dimensionné).
 */
export function upstreamBoardIcc(project: Project, board: ElNode): number | undefined {
  for (const n of ancestors(project.roots, board.id).reverse()) {
    const icc = n.kind === 'board' ? n.props.icc : undefined;
    if (typeof icc === 'number' && Number.isFinite(icc) && icc >= 0) return icc;
  }
  return undefined;
}
