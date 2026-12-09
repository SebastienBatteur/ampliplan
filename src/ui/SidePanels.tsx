import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { STORAGE_PREFIX } from '../brand';
import { matchesNow, NARROW_QUERY, PropsSheet, useNarrow } from './PropsSheet';

const KEY = STORAGE_PREFIX + 'sidePanels';

interface Layout {
  treeOpen: boolean;
  propsOpen: boolean;
  /** Palette « Éléments » (sous « Propriétés »). */
  paletteOpen?: boolean;
  /** Part de la hauteur donnée à « Installation » quand les deux sont ouverts (0,15 … 0,85). */
  split: number;
  /** Largeur de la colonne (px). */
  width: number;
  /** Colonne masquée (une fine bande permet de la rouvrir). */
  hidden?: boolean;
  /** Téléphone, colonne masquée : panneau des propriétés sous le dessin déplié (sinon une seule ligne). */
  sheetOpen?: boolean;
  /**
   * Téléphone, colonne affichée : la seule partie dépliée (une à la fois, qui reçoit toute la hauteur de la colonne ;
   * à trois, chacune n'avait que quelques lignes, essai sur iPhone du 2026-12-09). Absent : « Propriétés ».
   */
  narrowOpen?: Part | 'none';
}

type Part = 'tree' | 'props' | 'palette';
const KEYS = { tree: 'treeOpen', props: 'propsOpen', palette: 'paletteOpen' } as const;

function load(): Layout {
  // Petit écran (téléphone) : colonne masquée par défaut pour laisser la place au schéma, au plan ou au tableau ; la
  // fine bande la rouvre, et le choix de l'utilisateur est ensuite retenu
  // (téléphone vertical ou horizontal)
  const narrow = (typeof window !== 'undefined' && window.innerWidth < 700) || matchesNow(NARROW_QUERY);
  const def: Layout = { treeOpen: true, propsOpen: true, paletteOpen: true, split: 0.5, width: 340, hidden: narrow };
  try {
    return { ...def, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Layout>) };
  } catch {
    return def;
  }
}

/**
 * Colonne de gauche : « Installation », « Propriétés » et la palette « Éléments ».
 * Chaque partie se replie en cliquant son titre ; la séparation entre les deux se fait glisser ;
 * le bord droit de la colonne aussi (largeur). La disposition est retenue sur cet appareil.
 */
export function SidePanels({ tree, props, palette }: { tree: ReactNode; props: ReactNode; palette?: ReactNode }) {
  const t = useStore((s) => s.t);
  const [l, setL] = useState<Layout>(load);
  const ref = useRef<HTMLElement>(null);
  const narrow = useNarrow();
  const drag = useRef<'split' | 'width' | null>(null);
  const selectedId = useStore((s) => s.selectedId);

  // Téléphone : toucher un élément du dessin montre ses propriétés. Pas quand « Installation » est dépliée : on y
  // sélectionne pour agir sur l'élément (menu « ＋ », menu contextuel), et la replier fermerait ces menus.
  useEffect(() => {
    if (narrow && selectedId)
      setL((x) => (x.narrowOpen === undefined || x.narrowOpen === 'props' || x.narrowOpen === 'tree' ? x : { ...x, narrowOpen: 'props' }));
  }, [narrow, selectedId]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(l));
    } catch {
      /* stockage indisponible */
    }
  }, [l]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = ref.current;
      if (!drag.current || !el) return;
      const r = el.getBoundingClientRect();
      if (drag.current === 'split') setL((x) => ({ ...x, split: Math.min(0.85, Math.max(0.15, (e.clientY - r.top) / r.height)) }));
      else setL((x) => ({ ...x, width: Math.round(Math.min(Math.max(160, e.clientX - r.left), window.innerWidth * 0.6)) }));
    };
    const up = () => {
      drag.current = null;
      document.body.classList.remove('resizing', 'resizing-v', 'resizing-h');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  const start = (what: 'split' | 'width') => (e: React.PointerEvent) => {
    e.preventDefault();
    drag.current = what;
    document.body.classList.add('resizing', what === 'split' ? 'resizing-v' : 'resizing-h');
  };

  // Grand écran : chaque partie se replie seule ; téléphone : une seule partie dépliée à la fois
  const one = narrow ? (l.narrowOpen ?? 'props') : null;
  const open = (part: Part) => (one ? one === part : !!l[KEYS[part]]);
  const toggle = (part: Part) =>
    setL((x) => {
      if (!narrow) return { ...x, [KEYS[part]]: !x[KEYS[part]] };
      return { ...x, narrowOpen: (x.narrowOpen ?? 'props') === part ? 'none' : part };
    });
  const both = open('tree') && open('props');
  const header = (part: Part, label: string) => (
    <h3>
      <button className="side-toggle" aria-expanded={open(part)} onClick={() => toggle(part)}>
        <span className="twisty">{open(part) ? <ChevronDown /> : <ChevronRight />}</span> {label}
      </button>
    </h3>
  );

  if (l.hidden)
    return (
      <>
        <button className="side-show" title={t('panel.show')} aria-label={t('panel.show')} onClick={() => setL((x) => ({ ...x, hidden: false }))}>
          ›<span className="side-show-label">{t('panel.show')}</span>
        </button>
        {narrow && (
          <PropsSheet open={!!l.sheetOpen} onToggle={() => setL((x) => ({ ...x, sheetOpen: !x.sheetOpen }))}>
            {props}
          </PropsSheet>
        )}
      </>
    );

  return (
    <aside className="side" ref={ref} style={{ width: l.width }}>
      <button className="side-hide" title={t('panel.hide')} aria-label={t('panel.hide')} onClick={() => setL((x) => ({ ...x, hidden: true }))}>
        ‹
      </button>
      <section className={'side-tree' + (open('tree') ? '' : ' folded')} style={both ? { flex: `${l.split} 1 0` } : undefined}>
        {header('tree', t('panel.tree'))}
        {open('tree') && tree}
      </section>
      {both && <div className="side-splitter" role="separator" aria-orientation="horizontal" title={t('panel.resize')} onPointerDown={start('split')} />}
      <section className={'side-props' + (open('props') ? '' : ' folded')} style={both ? { flex: `${1 - l.split} 1 0` } : undefined}>
        {header('props', t('panel.props'))}
        {open('props') && props}
      </section>
      {palette && (
        <section className={'side-palette' + (open('palette') ? '' : ' folded')}>
          {header('palette', t('panel.palette'))}
          {open('palette') && palette}
        </section>
      )}
      <div className="side-resizer" role="separator" aria-orientation="vertical" title={t('panel.resize')} onPointerDown={start('width')} />
    </aside>
  );
}
