import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { focusFirstItem, menuKeyDown, restoreFocus } from './a11y';
import { ALLOWED_CHILDREN } from '../model/schema';
import type { ElNode, NodeKind } from '../model/types';
import type { MenuAction } from './nodeActions';

/** Éléments proposés en premier (les plus courants), le reste ensuite. */
const COMMON: NodeKind[] = ['protection', 'cable', 'board', 'socket', 'switch', 'light', 'appliance'];

/**
 * Menu « Ajouter » : la liste des éléments permis sous `node` (règles de src/model/schema.ts).
 * Ouvert depuis le « ＋ » d'une ligne de l'arborescence, le bouton des propriétés ou un clic droit (appui long
 * au doigt) sur l'unifilaire ou l'arborescence ; l'élément ajouté est sélectionné, prêt à être rempli. Au clic
 * droit, les actions sur l'élément (`actions`, voir nodeActions) viennent en tête.
 */
export function AddMenu({ node, at, onClose, actions = [] }: { node: ElNode; at: { x: number; y: number }; onClose: () => void; actions?: MenuAction[] }) {
  const t = useStore((s) => s.t);
  const addChild = useStore((s) => s.addChild);
  const ref = useRef<HTMLDivElement>(null);
  // Sous une protection : aussi les éléments de ligne, posés sur le câble du circuit (créé au besoin, voir addChild)
  const allowed = node.kind === 'protection' ? [...new Set([...ALLOWED_CHILDREN.protection, ...ALLOWED_CHILDREN.cable])] : ALLOWED_CHILDREN[node.kind];
  const kinds = [...allowed].sort((a, b) => {
    const ia = COMMON.indexOf(a);
    const ib = COMMON.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  // Clavier : focus sur la première entrée, flèches ; à la fermeture, le focus revient d'où il venait (ligne de
  // l'arborescence).
  useEffect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const menu = ref.current;
    focusFirstItem(menu);
    return () => restoreFocus(back, menu);
  }, []);

  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close);
    };
  }, [onClose]);

  // Rester dans la fenêtre
  const rows = actions.length + kinds.length + (actions.length && kinds.length ? 1 : 0);
  const style = { left: Math.min(at.x, window.innerWidth - 230), top: Math.max(0, Math.min(at.y, window.innerHeight - 40 - rows * 30)) };
  return (
    <div className="add-menu" ref={ref} style={style} role="menu" onKeyDown={menuKeyDown}>
      {actions.map((a) => (
        <button
          key={a.label}
          role="menuitem"
          className={a.danger ? 'danger' : undefined}
          onClick={() => {
            onClose();
            a.run();
          }}
        >
          {a.label}
        </button>
      ))}
      {actions.length > 0 && kinds.length > 0 && <hr />}
      {(kinds.length > 0 || actions.length === 0) && <div className="add-menu-title">{t('action.addChild')}</div>}
      {kinds.length === 0 && actions.length === 0 && <div className="muted small">{t('add.none')}</div>}
      {kinds.map((k) => (
        <button
          key={k}
          role="menuitem"
          onClick={() => {
            addChild(node.id, k);
            onClose();
          }}
        >
          {t('kind.' + k)}
        </button>
      ))}
    </div>
  );
}
