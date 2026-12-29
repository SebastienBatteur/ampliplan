/**
 * Projets récents enregistrés sur « Cet appareil », au téléphone : un navigateur ne garde pas l'accès au fichier,
 * il fallait donc le rechercher à chaque fois (essais réels iPhone et Android, décembre 2026). La dernière version
 * locale, gardée à chaque enregistrement et à chaque ouverture, est rouverte à la place.
 *
 * Sur ordinateur, rien de tel : le fichier est souvent dans un dossier synchronisé et modifié ailleurs.
 */
import type { MigrationWarning } from '../model/migrate';
import type { Project } from '../model/types';
import { locationKey } from './saveFlow';
import { addVersion, isStaleCopy, listVersions, loadVersion, parseProjectChecked } from './storage';

export interface DeviceCopy {
  project: Project;
  warnings: MigrationWarning[];
  /** Date de la copie (ISO) : elle peut être plus ancienne que le fichier s'il a été modifié ailleurs. */
  at: string;
}

const keyOf = (name: string) => locationKey({ kind: 'device' }, name);

/** Dernière version enregistrée ou ouverte ; ni un envoi en attente, ni la version écartée d'un conflit. */
async function latestCopy(name: string) {
  if (isStaleCopy(keyOf(name))) return undefined;
  const v = (await listVersions()).find((x) => x.key === keyOf(name) && x.reason === 'save');
  return v ? loadVersion(v.vid) : undefined;
}

/** Fichier ouvert : sa copie devient la plus récente (sinon « Projets récents » rouvrirait une version antérieure). */
export async function rememberDeviceCopy(project: Project, name: string): Promise<void> {
  const last = await latestCopy(name);
  if (last?.data === JSON.stringify(project)) return;
  await addVersion(keyOf(name), name, project, 'save');
}

/** Copie à rouvrir ; `null` si elle manque, est illisible ou incomplète (photo absente) : le fichier est redemandé. */
export async function loadDeviceCopy(name: string): Promise<DeviceCopy | null> {
  try {
    const v = await latestCopy(name);
    if (!v) return null;
    const { project, warnings } = parseProjectChecked(v.data, name);
    const { assetSession } = await import('./projectData');
    // Photos dans le stockage du navigateur, et pas seulement dans un fichier encore ouvert
    await assetSession.ensureStored(project);
    if ((await assetSession.notStored(project)).some((d) => d.ref.kind !== 'source')) return null;
    return { project, warnings, at: v.at };
  } catch {
    return null;
  }
}
