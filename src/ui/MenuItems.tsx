import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { MenuAction } from './nodeActions';

/**
 * Entrées d'un menu contextuel. Une entrée avec des sous-choix (`sub`, ex. « Mettre sur le différentiel… ») les
 * déplie en dessous au clic au lieu de fermer le menu ; un sous-choix ferme le menu et agit.
 */
export function MenuItems({ actions, onClose, itemClass = '' }: { actions: MenuAction[]; onClose: () => void; itemClass?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const cls = (a: MenuAction, extra = '') => [itemClass, extra, a.danger ? 'danger' : '', a.highlight ? 'menu-highlight' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <>
      {actions.map((a) => (
        <Fragment key={a.label}>
          <button
            type="button"
            role="menuitem"
            aria-expanded={a.sub ? open === a.label : undefined}
            className={cls(a)}
            onClick={() => {
              if (a.sub) return setOpen(open === a.label ? null : a.label);
              onClose();
              a.run();
            }}
          >
            {a.label}
            {a.sub && <> {open === a.label ? <ChevronDown /> : <ChevronRight />}</>}
          </button>
          {a.sub &&
            open === a.label &&
            a.sub.map((s, i) => (
              <button
                key={i}
                type="button"
                role="menuitem"
                className={cls(s, 'menu-sub')}
                onClick={() => {
                  onClose();
                  s.run();
                }}
              >
                {s.label}
              </button>
            ))}
        </Fragment>
      ))}
    </>
  );
}
