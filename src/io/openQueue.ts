/**
 * File des ouvertures de projet.
 *
 * Bureau : une ouverture à la fois, de la lecture à l'affichage. La lecture fixe le fichier cible de
 * « Enregistrer » (src/io/files.ts) ; deux ouvertures mêlées (double-clics rapprochés sur macOS) pourraient
 * laisser le projet B affiché avec le fichier A pour cible. La boîte « Ouvrir » du bureau répond toujours.
 *
 * Navigateur : pas de file. Le sélecteur de fichiers ne signale pas toujours sa fermeture (iPhone : menu
 * « Photothèque / Prendre une photo / Choisir le fichier » refermé sans choix) ; l'ouverture restait alors en
 * attente et toutes les suivantes derrière elle (essai réel du 10/12/2026 : « Ouvrir » ne faisait plus rien).
 * Lancée tout de suite, l'ouverture garde aussi le geste de l'utilisateur, dont Safari a besoin pour ouvrir
 * le sélecteur. Deux ouvertures peuvent alors se chevaucher : voir createLatestOpen.
 */
export function createOpenQueue(serial: boolean): (task: () => Promise<void>) => Promise<void> {
  if (!serial) return (task) => task();
  let queue: Promise<void> = Promise.resolve();
  return (task) => {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
  };
}

/**
 * Seule la dernière ouverture commencée s'affiche. Navigateur : un projet lent à lire (A), puis un second ouvert
 * pendant la lecture (B) ; A ne doit pas remplacer B, ni les modifications faites sur B, à la fin de sa lecture.
 * `begin()` à l'appeler une fois le fichier choisi ; la fonction rendue dit si cette ouverture est toujours la
 * dernière.
 */
export function createLatestOpen(): () => () => boolean {
  let seq = 0;
  return () => {
    const mine = ++seq;
    return () => mine === seq;
  };
}
