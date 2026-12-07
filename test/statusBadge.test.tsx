/** Pastilles de résultat (charte § 3.4) : une forme par résultat, lisible sans la couleur ; jamais l'émeraude. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { STATUS_LOOK, StatusBadge } from '../src/ui/StatusBadge';
import type { FindingStatus } from '../src/rules/types';

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

function render(status: FindingStatus | 'compliant') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<StatusBadge status={status}>Libellé</StatusBadge>));
  return host.querySelector('.badge')!;
}

describe('pastilles de résultat', () => {
  it('les quatre résultats de la charte ont leur forme et leur couleur', () => {
    const cases: [FindingStatus | 'compliant', string, string][] = [
      ['compliant', 'lucide-circle-check', 'tone-ok'],
      ['nonCompliant', 'lucide-octagon-x', 'tone-error'],
      ['insufficientData', 'lucide-circle-question-mark', 'tone-warning'],
      ['notEvaluated', 'lucide-circle-minus', 'tone-neutral'],
    ];
    for (const [status, icon, tone] of cases) {
      const b = render(status);
      expect(b.classList.contains(tone)).toBe(true);
      expect(b.querySelector('.' + icon)).toBeTruthy();
      expect(b.textContent).toBe('Libellé');
      act(() => root?.unmount());
      host.remove();
    }
  });

  it('chaque statut a une icône ; la non-conformité est seule à porter l’octogone', () => {
    const statuses = Object.keys(STATUS_LOOK) as (keyof typeof STATUS_LOOK)[];
    expect(statuses).toHaveLength(11);
    const octagon = statuses.filter((s) => STATUS_LOOK[s].icon === STATUS_LOOK.nonCompliant.icon);
    expect(octagon).toEqual(['nonCompliant']);
    expect(statuses.filter((s) => STATUS_LOOK[s].tone === 'ok')).toEqual(['compliant']);
  });
});
