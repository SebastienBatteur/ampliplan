/**
 * Barre de chargement d'un traitement long (tracé des murs, lecture du plan par l'IA) : texte de l'étape, secondes
 * écoulées et barre animée sans pourcentage (la durée de la réponse de l'IA n'est pas connue d'avance).
 */
import { useEffect, useState } from 'react';
import { useStore } from '../store';

/** Attend que la page soit redessinée (avant un calcul qui la bloque). */
export const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export function BusyBar({ label }: { label: string }) {
  const t = useStore((s) => s.t);
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor((now - start) / 1000);
  return (
    <div className="busy-bar" role="status" aria-live="polite">
      <span className="busy-bar-text">
        {label}
        {s >= 2 && <span className="muted"> {t('busy.elapsed', { s })}</span>}
      </span>
      <span className="busy-bar-track" aria-hidden="true">
        <span className="busy-bar-fill" />
      </span>
    </div>
  );
}
