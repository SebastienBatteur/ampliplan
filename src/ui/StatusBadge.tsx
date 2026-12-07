import type { ReactNode } from 'react';
import {
  Ban,
  CircleCheck,
  CircleExclamationPoint,
  CircleMinus,
  CircleQuestionMark,
  Eye,
  FileCheck,
  Lightbulb,
  OctagonX,
  TriangleExclamationPoint,
  type LucideIcon,
} from 'lucide-react';
import type { FindingStatus } from '../rules/types';

export type Tone = 'error' | 'warning' | 'info' | 'neutral' | 'ok';

/**
 * Pastille de résultat (charte § 3.4) : contour, fond teinté, icône et libellé ; jamais l'émeraude des boutons.
 * Chaque résultat a sa forme, pour rester lisible sans la couleur (niveaux de gris, daltonisme) :
 *  - non-conformité : croix dans un octogone (erreur) ;
 *  - information manquante : point d'interrogation dans un cercle (avertissement) ;
 *  - règle non évaluée : tiret dans un cercle (neutre) ;
 *  - aucun constat parmi les règles vérifiées : coche dans un cercle (succès), voir CheckPanel.
 */
export const STATUS_LOOK: Record<FindingStatus | 'compliant', { icon: LucideIcon; tone: Tone }> = {
  compliant: { icon: CircleCheck, tone: 'ok' },
  nonCompliant: { icon: OctagonX, tone: 'error' },
  insufficientData: { icon: CircleQuestionMark, tone: 'warning' },
  notEvaluated: { icon: CircleMinus, tone: 'neutral' },
  warning: { icon: TriangleExclamationPoint, tone: 'warning' },
  potential: { icon: TriangleExclamationPoint, tone: 'warning' },
  contradictory: { icon: CircleExclamationPoint, tone: 'warning' },
  manualCheck: { icon: Eye, tone: 'info' },
  recommendation: { icon: Lightbulb, tone: 'info' },
  derogation: { icon: FileCheck, tone: 'neutral' },
  notApplicable: { icon: Ban, tone: 'neutral' },
};

export function StatusBadge({ status, children }: { status: FindingStatus | 'compliant'; children: ReactNode }) {
  const { icon: Icon, tone } = STATUS_LOOK[status];
  return (
    <span className={'badge tone-' + tone} data-status={status}>
      <Icon />
      <span>{children}</span>
    </span>
  );
}
