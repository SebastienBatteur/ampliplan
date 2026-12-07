/**
 * Nom et identifiants de l'application, réunis ici pour qu'un changement de nom se fasse en un seul endroit
 * (plus package.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml, index.html et les workflows).
 */
export const APP_NAME = 'Ampliplan';
/** Extension des fichiers de projet. */
export const FILE_EXT = '.ampliplan';
/** Extensions des anciennes versions, toujours lisibles. */
export const LEGACY_EXTS = ['.voltaplan', '.openrgie'];
/** Valeur du champ `format` des fichiers de projet. Les anciens formats restent lisibles. */
export const FILE_FORMAT = 'ampliplan';
export const LEGACY_FORMATS = ['voltaplan', 'openrgie'];
/** Type MIME de l'archive (premier fichier du ZIP) ; l'ancien reste accepté à la lecture. */
export const ARCHIVE_MIMETYPE = 'application/vnd.ampliplan+zip';
export const LEGACY_ARCHIVE_MIMETYPES = ['application/vnd.voltaplan+zip'];
/**
 * Préfixe des réglages enregistrés localement. Ancien nom gardé exprès (décision du 7 décembre 2026), comme la base
 * IndexedDB `voltaplan`, le marqueur Google Drive `appProperties.voltaplan` et les événements internes : ces noms
 * sont invisibles, et les garder évite toute migration des brouillons et réglages.
 */
export const STORAGE_PREFIX = 'voltaplan.';
const LEGACY_STORAGE_PREFIXES = ['openrgie.'];

/** Reprend une seule fois les réglages enregistrés sous l'ancien nom (langue, réglages de l'IA). */
export function migrateStorage() {
  try {
    for (const old of LEGACY_STORAGE_PREFIXES)
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith(old)) continue;
        const nk = STORAGE_PREFIX + k.slice(old.length);
        if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k) ?? '');
        localStorage.removeItem(k);
      }
  } catch {
    /* stockage indisponible */
  }
}
migrateStorage();

/**
 * Demande de simulation photovoltaïque détaillée (formulaire de SBG Energy, site de l'auteur), hors d’Ampliplan.
 * Ouvert seulement au clic, dans un nouvel onglet, sans aucune donnée du projet dans l'adresse.
 */
export const PV_STUDY_URL = 'https://sbg-energy.com/sim/new/';
