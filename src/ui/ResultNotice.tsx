import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { Notice } from './Notice';

/** Au-delà, les remarques sont repliées (une longue liste d'import cacherait le dessin). */
export const OPEN_UP_TO = 3;
/** Durée d'un avis passager (ms) : le temps de lire deux lignes. */
export const BRIEF_MS = 10000;

/**
 * Avis de fin d'ouverture ou d'import, avec ses remarques. Peu de remarques : dépliées, pour qu'un avis important
 * (projet au format 1 converti) soit lu ; essai réel du 2026-12-09 : replié, il passait inaperçu. Un clic sur l'avis
 * le ferme, sauf dans les remarques : toucher leur titre fermait tout au lieu de les déplier.
 * `brief` : simple information, qui se ferme seule (au téléphone, elle réduisait le dessin jusqu'au clic) ; jamais
 * quand il y a des remarques à lire.
 */
export function ResultNotice({ text, warnings, brief, onClose }: { text: string; warnings?: string[]; brief?: boolean; onClose: () => void }) {
  const t = useStore((s) => s.t);
  const close = useRef(onClose);
  close.current = onClose;
  const passing = !!brief && !warnings?.length;
  useEffect(() => {
    if (!passing) return;
    const timer = window.setTimeout(() => close.current(), BRIEF_MS);
    return () => window.clearTimeout(timer);
  }, [passing, text]);
  return (
    <Notice onClick={onClose}>
      <div>{text}</div>
      {warnings && warnings.length > 0 && (
        <details open={warnings.length <= OPEN_UP_TO} onClick={(e) => e.stopPropagation()}>
          <summary>
            {t('import.warnings')} ({warnings.length})
          </summary>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </Notice>
  );
}
