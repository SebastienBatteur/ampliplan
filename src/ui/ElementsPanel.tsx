import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useDerived } from './derived';
import { ALLOWED_CHILDREN } from '../model/schema';
import { ancestors, boardGroups, createNode, walk } from '../model/tree';
import { isWallMounted, Symbol, symbolSize } from '../unifilar/symbols';
import { FurnitureCatalog } from '../plan/FurnitureCatalog';
import { kindKeywords, matches, normalize, searchFurniture, variantKeywords } from './paletteSearch';
import { variantKey, variantProps, variantsOf, type Variant } from './paletteVariants';
import { FAMILIES, PLACEABLE } from './families';
import { usePlanUi } from './planUi';
import type { ElNode, NodeKind } from '../model/types';

/** Pictogramme d'un élément de l'unifilaire (le symbole du plan de position, sans trait s'il n'est pas au mur). */
export function KindIcon({ node }: { node: ElNode }) {
  const s = symbolSize(node, 'h');
  const pad = 4;
  return (
    <svg viewBox={`${-pad} ${-16} ${s.w + 2 * pad} 32`} className="palette-icon" aria-hidden>
      <Symbol node={node} orient="h" bare={!isWallMounted(node)} />
    </svg>
  );
}

/**
 * Palette « Éléments » (colonne de gauche, sous « Propriétés ») :
 *  - les éléments de l'unifilaire par grandes familles ; un clic les ajoute sous l'élément sélectionné,
 *    ou, sur le plan, les place au prochain clic (on choisit alors où ils se branchent dans l'unifilaire) ;
 *  - sur le plan : le mobilier (même catalogue que le menu « Mobilier » de la barre du plan, où sont aussi les outils
 *    murs, portes, fenêtres et textes) et les éléments de l'unifilaire pas encore placés, rangés par circuit ;
 *  - une recherche en haut, dans toutes les langues de l'application et les variantes (« lave-linge »,
 *    « stopcontact », « Steckdose »).
 */
export function ElementsPanel() {
  const t = useStore((s) => s.t);
  const view = useStore((s) => s.view);
  const project = useStore((s) => s.project);
  const selectedId = useStore((s) => s.selectedId);
  const placingId = useStore((s) => s.placingId);
  const { addChild, startPlacing } = useStore.getState();
  const { numbering, labelFn, find } = useDerived();
  const tool = usePlanUi((u) => u.tool);
  const furnKind = usePlanUi((u) => u.furnKind);
  const elementKind = usePlanUi((u) => u.elementKind);
  const elementVariant = usePlanUi((u) => u.elementVariant);
  const [msg, setMsg] = useState<string | null>(null);
  const onPlan = view === 'plan';
  const selected = selectedId ? find(selectedId) : undefined;
  const [query, setQuery] = useState('');
  const keywords = useMemo(() => new Map(FAMILIES.flatMap((f) => f.kinds).map((k) => [k, kindKeywords(k)] as const)), []);
  const furnitureHits = useMemo(() => searchFurniture(query), [query]);
  /** Variantes de chaque élément (types d'appareil, d'éclairage…), avec leurs mots-clés et leur pictogramme. */
  const variants = useMemo(
    () => new Map(FAMILIES.flatMap((f) => f.kinds).map((k) => [k, variantsOf(k).map((v) => ({ v, words: variantKeywords(v), sample: createNode(k, variantProps(v)) }))] as const)),
    [],
  );
  const kindShown = (k: NodeKind) => (!onPlan || PLACEABLE.has(k)) && matches(query, keywords.get(k) ?? '');
  const variantsShown = (k: NodeKind) => ((!onPlan || PLACEABLE.has(k)) ? (variants.get(k) ?? []).filter((x) => matches(query, x.words)) : []);
  const noHit = (!onPlan || furnitureHits.size === 0) && !FAMILIES.some((f) => f.kinds.some((k) => kindShown(k) || variantsShown(k).length > 0));

  /** Un exemplaire de chaque type, pour dessiner son pictogramme. */
  const samples = useMemo(() => {
    const m = new Map<NodeKind, ElNode>();
    for (const f of FAMILIES) for (const k of f.kinds) m.set(k, createNode(k));
    return m;
  }, []);

  /** Éléments pas encore sur le plan, par circuit (lettre et nom du circuit). */
  const unplaced = useMemo(() => {
    if (!onPlan) return [];
    // Un groupe « 30 mA » n'est pas un élément du plan : jamais proposé à placer
    const placed = new Set([...project.plan.pages.flatMap((p) => p.symbols.map((s) => s.nodeId)), ...boardGroups(project.roots)]);
    const groups = new Map<string, { title: string; nodes: ElNode[] }>();
    for (const { node } of walk(project.roots)) {
      if (!PLACEABLE.has(node.kind) || placed.has(node.id)) continue;
      // Recherche : aussi sur les éléments à placer (repère, nom, type, pièce)
      if (query.trim() && !matches(query, normalize([numbering.get(node.id), labelFn.title(node), node.location].filter(Boolean).join(' ')) + ' ' + (keywords.get(node.kind) ?? ''))) continue;
      const circuit = [...ancestors(project.roots, node.id)].reverse().find((a) => a.kind === 'protection' && numbering.has(a.id));
      const key = circuit?.id ?? '';
      if (!groups.has(key)) groups.set(key, { title: circuit ? `${numbering.get(circuit.id)} ${labelFn.title(circuit)}` : t('palette.noCircuit'), nodes: [] });
      groups.get(key)!.nodes.push(node);
    }
    return [...groups.values()];
  }, [onPlan, project, numbering, labelFn, t, query, keywords]);

  const clickKind = (k: NodeKind, v: Variant | null = null) => {
    setMsg(null);
    if (onPlan) {
      usePlanUi.getState().pickElement(k, v);
      return;
    }
    if (!selected) {
      setMsg(t('palette.selectFirst'));
      return;
    }
    if (!ALLOWED_CHILDREN[selected.kind].includes(k)) {
      setMsg(t('palette.notHere', { kind: t('kind.' + k) }));
      return;
    }
    const parentName = [numbering.get(selected.id), labelFn.title(selected)].filter(Boolean).join(' ');
    addChild(selected.id, k, variantProps(v));
    setMsg(t('palette.added', { kind: v ? t(`enum.${v.prop}.${v.value}`) : t('kind.' + k), parent: parentName }));
  };

  return (
    <div className="palette">
      <input
        type="search"
        className="palette-search"
        placeholder={t('palette.search')}
        aria-label={t('palette.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {onPlan && furnitureHits.size > 0 && (
        <details key={query ? 'furniture-q' : 'furniture'} className="palette-group" open={!!query.trim()}>
          <summary>{t('plan.tool.furniture')}</summary>
          <div className="palette-catalog">
            <FurnitureCatalog t={t} active={tool === 'furniture' ? furnKind : null} only={furnitureHits} onPick={(k) => usePlanUi.getState().pickFurniture(k)} />
          </div>
        </details>
      )}

      <div className="palette-title" title={onPlan ? t('palette.placeHelp') : undefined}>
        {t('palette.unifilar')}
      </div>
      {FAMILIES.map((f) => {
        const kinds = f.kinds.filter(kindShown);
        const withVariants = f.kinds.map((k) => ({ k, list: variantsShown(k) })).filter((x) => x.list.length);
        if (!kinds.length && !withVariants.length) return null;
        const button = (k: NodeKind, v: Variant | null, sample: ElNode, name: string) => {
          const ok = onPlan || (selected ? ALLOWED_CHILDREN[selected.kind].includes(k) : false);
          const title = onPlan
            ? t('palette.placeHelp')
            : !selected
              ? t('palette.selectFirst')
              : ok
                ? t('palette.addHelp', { name: [numbering.get(selected.id), labelFn.title(selected)].filter(Boolean).join(' ') })
                : t('palette.notHere', { kind: t('kind.' + k) });
          const active = onPlan && tool === 'element' && elementKind === k && (v ? !!elementVariant && variantKey(elementVariant) === variantKey(v) : !elementVariant);
          return (
            <button key={v ? variantKey(v) : k} className={(ok ? '' : 'dim ') + (active ? 'active' : '')} title={title} onClick={() => clickKind(k, v)}>
              <KindIcon node={sample} />
              <span>{name}</span>
            </button>
          );
        };
        return (
          <details key={f.key + (query ? '-q' : '')} className="palette-group" open={!!query.trim() || f.key === 'lighting' || f.key === 'outlets' || f.key === 'controls'}>
            <summary>{t('family.' + f.key)}</summary>
            {kinds.length > 0 && <div className="palette-items icons">{kinds.map((k) => button(k, null, samples.get(k)!, t('kind.' + k)))}</div>}
            {/* Un pictogramme par type (chauffage électrique, boiler, applique…) : ajouté avec ce type déjà choisi */}
            {withVariants.map(({ k, list }) => (
              <details key={k + (query ? '-q' : '')} className="palette-sub" open>
                <summary>{t('palette.variants', { kind: t('kind.' + k) })}</summary>
                <div className="palette-items icons">{list.map((x) => button(k, x.v, x.sample, t(`enum.${x.v.prop}.${x.v.value}`)))}</div>
              </details>
            ))}
          </details>
        );
      })}
      {query.trim() && noHit && <p className="muted small">{t('palette.noMatch')}</p>}
      {msg && <p className="muted small">{msg}</p>}

      {onPlan && (
        <>
          <div className="palette-title">{t('palette.unplaced')}</div>
          {unplaced.length === 0 && !query.trim() && <p className="muted small">{t('palette.noUnplaced')}</p>}
          {unplaced.map((g) => (
            <details key={g.title} className="palette-group" open>
              <summary>
                {g.title} <span className="muted">({g.nodes.length})</span>
              </summary>
              <div className="palette-list">
                {g.nodes.map((n) => (
                  <button key={n.id} className={placingId === n.id ? 'active' : ''} title={t('action.placeOnPlan')} onClick={() => {
                      usePlanUi.getState().setTool('select');
                      startPlacing(n.id);
                    }}
                  >
                    <KindIcon node={n} />
                    <span>{[numbering.get(n.id), labelFn.title(n)].filter(Boolean).join(' ')}</span>
                  </button>
                ))}
              </div>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
