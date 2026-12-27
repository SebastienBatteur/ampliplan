/**
 * Reprise du projet ouvert après une mise à jour demandée par l'utilisateur (src/ui/UpdateBanner.tsx).
 *
 * Avant le rechargement, le projet est gardé dans le navigateur (même brouillon que l'enregistrement automatique)
 * et une note est laissée dans `sessionStorage` : elle survit au rechargement, pas à la fermeture de l'application.
 * Au démarrage, le projet noté est rouvert sans rien demander. Sans note, ou si le brouillon est illisible, la
 * récupération habituelle (« Travail non enregistré retrouvé ») reste proposée par App.tsx.
 */
import { STORAGE_PREFIX } from '../brand';
import type { Project } from '../model/types';
import type { View } from '../store';
import { browserDelete, browserLoad, browserSave, draftId, parseProject, type Location } from './storage';

const KEY = STORAGE_PREFIX + 'updateResume';

export interface UpdateResume {
  /** Brouillon qui contient le projet, et sa révision au moment de la note. */
  id: string;
  rev: number;
  /** Nom du fichier ouvert (vide : projet jamais enregistré). */
  fileName: string;
  dirty: boolean;
  view: View;
  /** Où « Enregistrer » écrivait. Fichier de l'appareil : l'accès est perdu, l'emplacement est redemandé. */
  loc: Location;
}

interface OpenState {
  project: Project;
  fileName: string;
  dirty: boolean;
  view: View;
}

/** Garde le projet ouvert et note de le rouvrir. Rien à faire si aucun projet n'est ouvert ; échec : lève l'erreur. */
export async function keepForUpdate(st: OpenState, loc: Location): Promise<void> {
  if (!st.dirty && !st.fileName) return;
  // Photos et plans : dans l'archive ouverte seulement, ils disparaîtraient au rechargement
  const missing = await import('./projectData')
    .then(async (m) => {
      await m.assetSession.ensureStored(st.project);
      return m.assetSession.notStored(st.project);
    })
    .catch(() => null);
  const lost = missing?.some((d) => d.readable) ?? false;
  // Projet déjà enregistré, documents non copiés : ne pas le rouvrir incomplet, son fichier est intact
  if (!st.dirty && (!missing || lost || missing.some((d) => d.ref.kind !== 'source'))) return;
  // Projet modifié : recharger perdrait ces documents, il faut d'abord l'enregistrer
  if (lost) throw new Error('documents non copiés');
  try {
    const rev = await browserSave(draftId(), st.fileName || st.project.meta.title, st.project, 'any');
    const note: UpdateResume = { id: draftId(), rev, fileName: st.fileName, dirty: st.dirty, view: st.view, loc };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(note));
    } catch {
      /* stockage indisponible : la récupération habituelle proposera le brouillon */
    }
  } catch (e) {
    // Sans modification, rien ne peut être perdu : la mise à jour continue
    if (st.dirty) throw e;
  }
}

/**
 * Oublie la note : un autre projet a été ouvert avant le rechargement. Le brouillon de l'onglet peut alors contenir
 * cet autre projet, qui ne doit pas reprendre le nom et l'emplacement d'enregistrement du premier.
 */
export function dropUpdateResume(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible : aucune note */
  }
}

/** Note laissée avant le rechargement ; lue une seule fois. */
export function takeUpdateResume(): UpdateResume | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const n = JSON.parse(raw ?? 'null') as UpdateResume | null;
    return n && typeof n.id === 'string' && typeof n.loc?.kind === 'string' ? n : null;
  } catch {
    return null;
  }
}

/** Projet à rouvrir ; `null` si le brouillon manque. Lève une erreur s'il est illisible (il reste en place). */
export async function loadUpdateResume(n: UpdateResume): Promise<{ project: Project; dirty: boolean } | null> {
  const e = await browserLoad(n.id);
  if (!e) return null;
  // Brouillon réécrit après la note : une modification faite juste avant le rechargement
  return { project: parseProject(e.data), dirty: n.dirty || e.rev !== n.rev };
}

/** Projet rouvert : son brouillon devient celui de cet onglet (modifications), ou n'est plus utile. */
export async function settleUpdateResume(n: UpdateResume, project: Project, dirty: boolean): Promise<void> {
  if (dirty) await browserSave(draftId(), n.fileName || project.meta.title, project, 'any');
  if (n.id !== draftId()) await browserDelete(n.id);
}
