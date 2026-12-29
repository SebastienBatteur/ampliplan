import type { ReactNode } from 'react';

/**
 * Contenu d'un bouton posé sur le dessin : texte complet sur grand écran ; sur la barre compacte (téléphone), mot
 * court ou icône, pour tenir sur une ligne. Le bouton porte le texte complet en `aria-label`.
 */
export function ToolLabel({ icon, long, short }: { icon?: ReactNode; long: string; short?: string }) {
  return (
    <>
      <span className="tool-long">{long}</span>
      <span className="tool-short">
        {icon}
        {short}
      </span>
    </>
  );
}
