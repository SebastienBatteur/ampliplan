/**
 * Emplacements d'enregistrement (comme draw.io) :
 *  - « Cet appareil » : fichier local (voir files.ts) ;
 *  - « Navigateur » : projets gardés dans le navigateur (IndexedDB), plus un brouillon automatique ;
 *  - « GitHub » : fichier dans un dépôt, via l'API GitHub, avec un jeton personnel chiffré localement.
 * Google Drive, OneDrive et Dropbox : voir cloud.ts (identifiant d'application OAuth à enregistrer chez chaque service).
 */
import { parseProjectText } from '../model/migrate';
import { keepCompactLayouts } from '../board/legacyCompact';
import type { Project } from '../model/types';
import { FILE_EXT, LEGACY_EXTS, STORAGE_PREFIX } from '../brand';
import type { SealedSecret } from '../ai/secureStore';
import type { CloudFile, CloudId } from './cloud';
import { checkTextSize } from './limits';
import { sanitizeProjectImages } from './sanitize';
import { I18nError } from '../i18n/error';
import { AuthError, ConflictError, FileTooLargeError, isQuotaError } from './conflict';
import type { SaveMode } from './cloud';

export type Location =
  | { kind: 'device' }
  | { kind: 'browser'; id: string; rev?: number }
  | { kind: 'github'; repo: string; branch: string; path: string; sha?: string }
  | { kind: 'cloud'; provider: CloudId; file: CloudFile }
  | FolderLocation;

/**
 * Projet en dossier (format v2, F8) : documents immuables envoyés une fois, modèle seul renvoyé. `modelPath` :
 * project.json, ou une copie de conflit dans le même dossier. `rev` : version du modèle (eTag OneDrive, rev
 * Dropbox, « version|révision » Google Drive).
 *  - OneDrive, Dropbox : `folder` est le nom du dossier dans le dossier de l'application ;
 *  - Google Drive : `folderId` désigne le dossier (plusieurs dossiers peuvent porter le même nom), `folder` est
 *    son nom affiché.
 */
export interface FolderLocation {
  kind: 'folder';
  provider: CloudId;
  folder: string;
  modelPath: string;
  rev?: string;
  /** Google Drive : identifiant du dossier de projet. */
  folderId?: string;
}

// ---------------------------------------------------------------------------
// Navigateur (IndexedDB)
// ---------------------------------------------------------------------------

export interface BrowserEntry {
  id: string;
  name: string;
  updated: string; // ISO
  size: number;
  data: string; // JSON du projet
  /** Révision, augmentée à chaque enregistrement : deux onglets ne s'écrasent pas sans le savoir. */
  rev?: number;
}

/**
 * Version locale d'un projet, gardée dans le navigateur à chaque enregistrement (où qu'il ait lieu) et à chaque
 * conflit ou enregistrement en attente : on peut toujours revenir en arrière, même si le fichier distant est perdu.
 */
export interface LocalVersion {
  vid: string;
  /** Emplacement d'origine (voir locationKey). */
  key: string;
  name: string;
  at: string; // ISO
  reason: 'save' | 'conflict' | 'pending';
  size: number;
  data: string;
}

const DB = 'voltaplan';
const STORE = 'projects';
const VERSIONS = 'versions';
/** Préfixe des brouillons automatiques (un par onglet : « __autosave__:<onglet> » ; ancien brouillon unique sans suffixe). */
export const AUTOSAVE_ID = '__autosave__';
export const isDraftId = (id: string) => id === AUTOSAVE_ID || id.startsWith(AUTOSAVE_ID + ':');
/** Versions gardées par projet, et au total. */
export const VERSIONS_PER_PROJECT = 20;
export const VERSIONS_TOTAL = 300;

/**
 * Magasins du format v2 (src/format/assetsIdb.ts) : documents originaux immuables, clé SHA-256 (un seul exemplaire
 * quel que soit le nombre de projets, versions ou brouillons qui les référencent), et cache des images dérivées.
 * Les versions et brouillons ne contiennent que le modèle (JSON avec des références « asset:<sha256> »).
 */
export const ASSETS_STORE = 'assets';
export const DERIVED_STORE = 'derived';
const DB_VERSION = 3;

let dbPromise: Promise<IDBDatabase> | null = null;

/** Connexion partagée ; fermée si un autre onglet (plus récent) doit mettre la base à niveau. */
export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      // Mise à niveau sans perte : seuls des magasins manquants sont créés
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(VERSIONS)) d.createObjectStore(VERSIONS, { keyPath: 'vid' });
      if (!d.objectStoreNames.contains(ASSETS_STORE)) d.createObjectStore(ASSETS_STORE, { keyPath: 'sha256' });
      if (!d.objectStoreNames.contains(DERIVED_STORE)) d.createObjectStore(DERIVED_STORE, { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        dbPromise = null;
      };
      d.onclose = () => {
        dbPromise = null;
      };
      resolve(d);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    // Un autre onglet (ancienne version d’Ampliplan) garde la base ouverte : on n'attend pas indéfiniment
    // (l'enregistrement du brouillon ne doit pas bloquer « Enregistrer »). Nouvel essai au prochain appel.
    req.onblocked = () => {
      dbPromise = null;
      const e = new I18nError('storage.dbBlocked', undefined, 'Base de données bloquée par un autre onglet d’Ampliplan : fermez-le.');
      e.name = 'BlockedError';
      reject(e);
    };
  });
  return dbPromise;
}

const db = openDb;

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const r = fn(d.transaction(store, mode).objectStore(store));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export async function browserList(): Promise<Omit<BrowserEntry, 'data'>[]> {
  const all = await tx<BrowserEntry[]>('readonly', (s) => s.getAll() as IDBRequest<BrowserEntry[]>);
  return all
    .filter((e) => !isDraftId(e.id))
    .map(({ data: _d, ...rest }) => rest)
    .sort((a, b) => b.updated.localeCompare(a.updated));
}

/**
 * Enregistre dans le navigateur. `expectedRev` : révision lue à l'ouverture (ou au dernier enregistrement) ;
 * si l'entrée a changé depuis (autre onglet), ConflictError. `'any'` : sans condition (brouillons, nouvelle entrée
 * confirmée). Lecture et écriture dans la même transaction : pas de fenêtre de course entre onglets.
 * Renvoie la nouvelle révision.
 */
export async function browserSave(id: string, name: string, project: Project, expectedRev: number | 'any' = 'any'): Promise<number> {
  // Le modèle seul est enregistré ; ses documents doivent être dans le stockage de travail (et non seulement dans
  // l'archive ouverte, qui peut disparaître). Brouillons : la copie en arrière-plan suffit.
  if (!isDraftId(id)) await import('./projectData').then((m) => m.assetSession.ensureStored(project)).catch(() => undefined);
  const data = JSON.stringify(project);
  const d = await db();
  return new Promise<number>((resolve, reject) => {
    const t = d.transaction(STORE, 'readwrite');
    const s = t.objectStore(STORE);
    let rev = 0;
    let conflict: ConflictError | null = null;
    const g = s.get(id) as IDBRequest<BrowserEntry | undefined>;
    g.onsuccess = () => {
      const cur = g.result?.rev ?? (g.result ? 0 : -1);
      if (expectedRev !== 'any' && cur !== expectedRev) {
        conflict = new ConflictError(name, `révision ${expectedRev} → ${cur}`);
        t.abort();
        return;
      }
      rev = Math.max(cur, 0) + 1;
      s.put({ id, name, updated: new Date().toISOString(), size: data.length, data, rev } satisfies BrowserEntry);
    };
    t.oncomplete = () => resolve(rev);
    t.onabort = () => reject(conflict ?? t.error);
    t.onerror = () => reject(conflict ?? t.error);
  });
}

// ---------------------------------------------------------------------------
// Versions locales
// ---------------------------------------------------------------------------

/**
 * Versions à supprimer pour respecter les plafonds (fonction pure, testée) : on garde les `perKey` plus récentes de
 * chaque projet, puis les `total` plus récentes en tout.
 */
export function versionsToDelete(list: Pick<LocalVersion, 'vid' | 'key' | 'at'>[], perKey = VERSIONS_PER_PROJECT, total = VERSIONS_TOTAL): string[] {
  const sorted = [...list].sort((a, b) => b.at.localeCompare(a.at));
  const seen = new Map<string, number>();
  const kept: string[] = [];
  const del: string[] = [];
  for (const v of sorted) {
    const n = (seen.get(v.key) ?? 0) + 1;
    seen.set(v.key, n);
    if (n > perKey || kept.length >= total) del.push(v.vid);
    else kept.push(v.vid);
  }
  return del;
}

/**
 * Rétention adaptée à l'espace disponible (fonction pure, testée) : plus le stockage du navigateur est rempli,
 * moins on garde de versions. Sans estimation possible : réglage par défaut.
 */
export function retentionFor(usage: number | null, quota: number | null): { perKey: number; total: number } {
  if (!usage || !quota) return { perKey: VERSIONS_PER_PROJECT, total: VERSIONS_TOTAL };
  const r = usage / quota;
  if (r < 0.5) return { perKey: VERSIONS_PER_PROJECT, total: VERSIONS_TOTAL };
  if (r < 0.8) return { perKey: 10, total: 150 };
  return { perKey: 3, total: 50 };
}

async function currentRetention(): Promise<{ perKey: number; total: number }> {
  try {
    const e = await navigator.storage?.estimate?.();
    return retentionFor(e?.usage ?? null, e?.quota ?? null);
  } catch {
    return retentionFor(null, null);
  }
}

const STALE = STORAGE_PREFIX + 'staleCopies';

/**
 * Fichiers de l'appareil dont la dernière version locale n'a pas pu être écrite (stockage plein, interruption) :
 * une version antérieure ne doit pas être rouverte à leur place (src/io/deviceCopy.ts).
 */
function staleCopies(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STALE) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export const isStaleCopy = (key: string) => staleCopies().includes(key);
function markStale(key: string, stale: boolean) {
  const others = staleCopies().filter((k) => k !== key);
  try {
    if (stale) localStorage.setItem(STALE, JSON.stringify([...others, key]));
    else if (others.length) localStorage.setItem(STALE, JSON.stringify(others));
    else localStorage.removeItem(STALE);
  } catch {
    /* stockage indisponible */
  }
}

/**
 * Garde une version locale. Stockage plein : les plus anciennes versions des autres projets sont supprimées (on
 * n'en garde qu'une par projet), puis on réessaie une fois. Les projets enregistrés dans le navigateur et les
 * brouillons ne sont jamais supprimés pour faire de la place.
 */
export async function addVersion(key: string, name: string, project: Project, reason: LocalVersion['reason']): Promise<void> {
  const data = JSON.stringify(project);
  const at = new Date().toISOString();
  const vid = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  const put = () => tx('readwrite', (s) => s.put({ vid, key, name, at, reason, size: data.length, data } satisfies LocalVersion), VERSIONS);
  // Marquée avant l'écriture, démarquée après : un échec ou une fermeture au milieu laisse la marque
  const copy = reason === 'save' && key.startsWith('device:');
  if (copy) markStale(key, true);
  try {
    await put();
  } catch (e) {
    if (!isQuotaError(e)) throw e;
    const others = (await listVersions()).filter((v) => v.key !== key);
    for (const v of versionsToDelete(others, 1, Number.MAX_SAFE_INTEGER)) await tx('readwrite', (s) => s.delete(v), VERSIONS);
    await put();
  }
  if (copy) markStale(key, false);
  const { perKey, total } = await currentRetention();
  for (const v of versionsToDelete(await listVersions(), perKey, total)) await tx('readwrite', (s) => s.delete(v), VERSIONS);
  // Puis, selon l'espace : images dérivées, et documents qu'aucun modèle gardé ne référence (jamais un document
  // référencé par un projet, un brouillon ou une version). En arrière-plan, sans bloquer l'enregistrement.
  void import('../format/assetsIdb').then((m) => m.reclaimWorkingSpace()).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Enregistrements en attente (pas de réseau, reconnexion nécessaire) : gardés après fermeture
// ---------------------------------------------------------------------------

/** Enregistrement à reprendre : emplacement visé et version locale à envoyer (jamais le contenu ici). */
export interface PendingSave {
  key: string;
  loc: Location;
  fileName: string;
  name: string;
  at: string;
  reason: 'offline' | 'auth';
}

const PENDING = STORAGE_PREFIX + 'pendingSaves';

export function listPending(read: (k: string) => string | null = (k) => localStorage.getItem(k)): PendingSave[] {
  try {
    const v = JSON.parse(read(PENDING) ?? '[]') as PendingSave[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writePending(list: PendingSave[]) {
  try {
    if (list.length) localStorage.setItem(PENDING, JSON.stringify(list));
    else localStorage.removeItem(PENDING);
  } catch {
    /* stockage indisponible : l'attente reste en mémoire pour cette session */
  }
}

/** Mémorise (ou remplace, pour le même emplacement) un enregistrement à reprendre. */
export function setPending(p: PendingSave) {
  writePending([...listPending().filter((x) => x.key !== p.key), p]);
}

export function clearPending(key: string) {
  writePending(listPending().filter((x) => x.key !== key));
}

/** Dernière version locale d'un emplacement (pour une reprise). */
export async function latestVersion(key: string): Promise<LocalVersion | undefined> {
  const v = (await listVersions()).find((x) => x.key === key);
  return v ? loadVersion(v.vid) : undefined;
}

/** Versions locales, des plus récentes aux plus anciennes (sans le contenu). */
export async function listVersions(): Promise<Omit<LocalVersion, 'data'>[]> {
  const all = await tx<LocalVersion[]>('readonly', (s) => s.getAll() as IDBRequest<LocalVersion[]>, VERSIONS);
  return all.map(({ data: _d, ...rest }) => rest).sort((a, b) => b.at.localeCompare(a.at));
}

export async function loadVersion(vid: string): Promise<LocalVersion | undefined> {
  return tx<LocalVersion | undefined>('readonly', (s) => s.get(vid) as IDBRequest<LocalVersion | undefined>, VERSIONS);
}

export async function deleteVersion(vid: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(vid), VERSIONS);
}

// ---------------------------------------------------------------------------
// Brouillons automatiques (un par onglet) et récupération après interruption
// ---------------------------------------------------------------------------

/** Identifiant de cet onglet (brouillon et signal de vie). */
export const TAB_ID = Math.random().toString(36).slice(2, 10);
export const draftId = (tab = TAB_ID) => `${AUTOSAVE_ID}:${tab}`;
const BEAT = STORAGE_PREFIX + 'tab.';
/** Un onglet sans signal de vie depuis ce délai est considéré comme fermé (ou planté). */
export const TAB_STALE_MS = 45_000;

/** Signal de vie de cet onglet (toutes les 10 s) : ses brouillons ne sont pas proposés aux autres onglets. */
export function startTabHeartbeat(): () => void {
  const beat = () => {
    try {
      localStorage.setItem(BEAT + TAB_ID, String(Date.now()));
    } catch {
      /* stockage indisponible */
    }
  };
  beat();
  const id = setInterval(beat, 10_000);
  const bye = () => {
    try {
      localStorage.removeItem(BEAT + TAB_ID);
    } catch {
      /* stockage indisponible */
    }
  };
  window.addEventListener('pagehide', bye);
  return () => {
    clearInterval(id);
    window.removeEventListener('pagehide', bye);
    bye();
  };
}

/** Vrai si le brouillon appartient à un onglet encore ouvert (autre que celui-ci). */
export function draftIsLive(id: string, now = Date.now(), read: (k: string) => string | null = (k) => localStorage.getItem(k)): boolean {
  const tab = id.slice(AUTOSAVE_ID.length + 1);
  if (!tab || tab === TAB_ID) return false;
  const t = Number(read(BEAT + tab));
  return Number.isFinite(t) && now - t < TAB_STALE_MS;
}

/** Brouillons d'onglets fermés ou interrompus, à proposer à la récupération (plus récent d'abord). */
export async function orphanDrafts(): Promise<BrowserEntry[]> {
  const all = await tx<BrowserEntry[]>('readonly', (s) => s.getAll() as IDBRequest<BrowserEntry[]>);
  return all.filter((e) => isDraftId(e.id) && e.id !== draftId() && !draftIsLive(e.id)).sort((a, b) => b.updated.localeCompare(a.updated));
}

export async function browserLoad(id: string): Promise<BrowserEntry | undefined> {
  return tx<BrowserEntry | undefined>('readonly', (s) => s.get(id) as IDBRequest<BrowserEntry | undefined>);
}

export async function browserDelete(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

// ---------------------------------------------------------------------------
// GitHub (API REST « contents »)
// ---------------------------------------------------------------------------

export interface GithubSettings {
  repo: string; // propriétaire/nom
  branch: string;
  folder: string;
  token?: SealedSecret;
}

const GH_KEY = STORAGE_PREFIX + 'github';
export function loadGithubSettings(): GithubSettings {
  try {
    return { repo: '', branch: 'main', folder: 'ampliplan', ...JSON.parse(localStorage.getItem(GH_KEY) ?? '{}') };
  } catch {
    return { repo: '', branch: 'main', folder: 'ampliplan' };
  }
}
export function saveGithubSettings(s: GithubSettings) {
  try {
    localStorage.setItem(GH_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}
let ghToken: string | null = null;
export const getGithubToken = () => ghToken;
export const setGithubToken = (t: string | null) => {
  ghToken = t;
};

/** Base64 d'un texte UTF-8 (accents, symboles). */
export function utf8ToBase64(s: string): string {
  return bytesToBase64(new TextEncoder().encode(s));
}

/** Base64 d'octets (archive v2), par tranches : pas de dépassement de pile. */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const ghHeaders = (token: string, raw = false) => ({
  Authorization: `Bearer ${token}`,
  Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

function ghUrl(repo: string, path: string, branch?: string) {
  const p = path.split('/').map(encodeURIComponent).join('/');
  return `https://api.github.com/repos/${repo}/contents/${p}${branch ? `?ref=${encodeURIComponent(branch)}` : ''}`;
}

async function ghError(r: Response): Promise<Error> {
  // Jeton expiré, révoqué ou sans droit sur le dépôt : à saisir de nouveau (la version reste dans le navigateur)
  if (r.status === 401) return new AuthError('GitHub');
  let msg = `${r.status}`;
  try {
    msg += ' ' + ((await r.json()) as { message?: string }).message;
  } catch {
    /* pas de corps JSON */
  }
  return new Error('GitHub : ' + msg);
}

export async function githubList(token: string, s: GithubSettings): Promise<{ name: string; path: string; size: number }[]> {
  const r = await fetch(ghUrl(s.repo, s.folder, s.branch), { headers: ghHeaders(token) });
  if (r.status === 404) return [];
  if (!r.ok) throw await ghError(r);
  const items = (await r.json()) as { name: string; path: string; size: number; type: string }[];
  return items.filter((i) => i.type === 'file' && (i.name.endsWith(FILE_EXT) || LEGACY_EXTS.some((e) => i.name.endsWith(e)))).map(({ name, path, size }) => ({ name, path, size }));
}

/** SHA actuel du fichier (undefined s'il n'existe pas). */
async function githubSha(token: string, s: GithubSettings, path: string): Promise<string | undefined> {
  const head = await fetch(ghUrl(s.repo, path, s.branch), { headers: ghHeaders(token) });
  if (head.status === 404) return undefined;
  if (!head.ok) throw await ghError(head);
  return ((await head.json()) as { sha?: string }).sha;
}

/**
 * Lecture : texte et SHA du fichier. Le SHA est lu d'abord : si le fichier change entre les deux appels,
 * l'enregistrement suivant sera refusé (prudent), jamais l'inverse.
 */
export async function githubLoad(token: string, s: GithubSettings, path: string): Promise<{ data: Blob; sha?: string }> {
  const sha = await githubSha(token, s, path);
  // Format « raw » : fonctionne aussi pour les fichiers de plus de 1 Mo (photos de fond). Contenu brut : archive
  // v2 ou JSON v1, reconnu par sa signature (src/io/projectData.ts).
  const r = await fetch(ghUrl(s.repo, path, s.branch), { headers: ghHeaders(token, true) });
  if (!r.ok) throw await ghError(r);
  return { data: await r.blob(), sha };
}

/** Taille maximale d'un fichier envoyé par l'API « contents » de GitHub (100 Mo, documentation GitHub). */
export const GITHUB_MAX_FILE = 100 * 1024 * 1024;

/**
 * Enregistrement (voir SaveMode de cloud.ts) :
 *  - `update` : avec le SHA mémorisé à l'ouverture ; GitHub refuse (409) si le fichier a changé depuis ;
 *  - `create` : sans SHA ; GitHub refuse (422) si un fichier existe déjà à ce chemin ;
 *  - `overwrite` : SHA relu juste avant (remplacement confirmé par l'utilisateur).
 * Renvoie le nouveau SHA.
 */
export async function githubSave(token: string, s: GithubSettings, path: string, project: Project, mode: SaveMode = 'overwrite', expectedSha?: string): Promise<string | undefined> {
  if (mode === 'update' && !expectedSha) throw new ConflictError('GitHub : ' + path, 'version inconnue');
  // Archive v2 (documents compris) assemblée d'abord : trop grosse pour l'API « contents » (100 Mo par fichier
  // [à vérifier avec un vrai compte]) → FileTooLargeError, sans rien envoyer.
  const archive = (await (await import('./projectData')).serializeProject(project))!;
  if (archive.size > GITHUB_MAX_FILE) throw new FileTooLargeError('GitHub', archive.size, GITHUB_MAX_FILE);
  const sha = mode === 'update' ? expectedSha : mode === 'overwrite' ? await githubSha(token, s, path) : undefined;
  const body = {
    message: `Ampliplan : ${project.meta.title || path}`,
    content: bytesToBase64(await (await import('../format/sha256')).blobBytes(archive)),
    branch: s.branch,
    ...(sha ? { sha } : {}),
  };
  const r = await fetch(ghUrl(s.repo, path), { method: 'PUT', headers: { ...ghHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // 409 : SHA périmé (modifié ailleurs) ; 422 « sha wasn't supplied » : un fichier existe déjà (création sur un nom pris)
  if (r.status === 409) throw new ConflictError('GitHub : ' + path, '409');
  // 413, ou 422 « too large » : fichier refusé par sa taille [à vérifier avec un vrai compte]
  if (r.status === 413) throw new FileTooLargeError('GitHub', archive.size, GITHUB_MAX_FILE);
  if (r.status === 422) {
    const msg = await r.text();
    if (/too (large|big)|exceeds|file size/i.test(msg)) throw new FileTooLargeError('GitHub', archive.size, GITHUB_MAX_FILE);
    if (/sha/i.test(msg)) throw new ConflictError('GitHub : ' + path, '422');
    throw new Error('GitHub : 422 ' + msg.slice(0, 200));
  }
  if (!r.ok) throw await ghError(r);
  try {
    return ((await r.json()) as { content?: { sha?: string } }).content?.sha;
  } catch {
    return undefined;
  }
}

/**
 * Lecture d'un projet (texte JSON) quelle que soit sa provenance : taille bornée, structure validée et migrée
 * (src/model/migrate.ts), images limitées aux images intégrées (sanitize.ts). `removed` : images retirées.
 */
export function parseProjectChecked(text: string, name?: string): ReturnType<typeof parseProjectText> & { removed: number } {
  checkTextSize(text, name);
  const r = parseProjectText(text);
  const removed = sanitizeProjectImages(r.project);
  // Ancien tableau rangé avec des disjoncteurs 1P+N d'un module : gamme compacte cochée (src/board/legacyCompact.ts)
  const compact = keepCompactLayouts(r.project);
  return { ...r, warnings: [...r.warnings, ...compact], removed };
}

export function parseProject(text: string, name?: string): Project {
  return parseProjectChecked(text, name).project;
}

export function safeName(name: string): string {
  return (name || 'projet').replace(/[\\/:*?"<>|]/g, '_').trim() || 'projet';
}
