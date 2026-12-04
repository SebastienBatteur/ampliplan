/**
 * Sélection multiple : propriétés communes aux éléments sélectionnés (même clé dans le schéma de chacun, affichée pour
 * chacun). Valeur identique partout : elle est affichée ; sinon le champ est vide (« valeurs différentes ») et l'info-bulle
 * donne les valeurs de la sélection. Une modification s'applique à tous, en une étape d'annulation.
 */
import { useEffect, useRef } from 'react';
import { addMessages } from '../i18n';
import { useStore } from '../store';
import { PROP_SCHEMAS, type PropDef } from '../model/schema';
import type { ElNode, PropValue } from '../model/types';
import { getRulePack } from '../rules';
import { isModularInBoard } from '../board/model';
import { shownFor } from './propVisibility';

addMessages({
  fr: { 'group.common': 'Propriétés communes', 'group.mixed': 'Valeurs différentes', 'group.values': 'Valeurs : {list}', 'group.noCommon': 'Aucune propriété commune.' },
  nl: { 'group.common': 'Gemeenschappelijke eigenschappen', 'group.mixed': 'Verschillende waarden', 'group.values': 'Waarden: {list}', 'group.noCommon': 'Geen gemeenschappelijke eigenschappen.' },
  en: { 'group.common': 'Shared properties', 'group.mixed': 'Different values', 'group.values': 'Values: {list}', 'group.noCommon': 'No shared property.' },
  de: { 'group.common': 'Gemeinsame Eigenschaften', 'group.mixed': 'Unterschiedliche Werte', 'group.values': 'Werte: {list}', 'group.noCommon': 'Keine gemeinsame Eigenschaft.' },
});

/** Propres à un seul élément : jamais modifiées en groupe (lettre imposée, code EAN, marque d'estimation). */
const NOT_SHARED = new Set(['fixedLetter', 'ean', 'lengthEstimated']);

/** Définitions communes à tous les nœuds (dans l'ordre du premier). */
export function commonDefs(nodes: ElNode[]): PropDef[] {
  if (!nodes.length) return [];
  const shown = nodes.map((n) => (PROP_SCHEMAS[n.kind] ?? []).filter((d) => shownFor(d, n) && !NOT_SHARED.has(d.key)));
  return shown[0].filter((d) => shown.every((defs) => defs.some((x) => x.key === d.key && x.type === d.type)));
}

/** Valeur réellement utilisée (« Dans le tableau » : selon le type d'élément si absente). */
const valueOf = (d: PropDef, n: ElNode): PropValue => (d.key === 'inBoard' ? isModularInBoard(n) : d.type === 'bool' ? n.props[d.key] === true : n.props[d.key]);
const same = (a: PropValue, b: PropValue) => (a === undefined || a === '' ? '' : String(a)) === (b === undefined || b === '' ? '' : String(b));

function GroupField({ def, nodes }: { def: PropDef; nodes: ElNode[] }) {
  const t = useStore((s) => s.t);
  const ruleset = useStore((s) => s.project.meta.ruleset);
  const values = nodes.map((n) => valueOf(def, n));
  const mixed = values.some((v) => !same(v, values[0]));
  const value = mixed ? undefined : values[0];
  const set = (v: PropValue) => useStore.getState().setPropsMany(nodes.map((n) => n.id), { [def.key]: v });
  const label = t('prop.' + def.key) + (def.unit ? ` (${def.unit})` : '');
  const show = (v: PropValue) => {
    if (v === undefined || v === '') return '—';
    if (def.type === 'bool') return t(v ? 'yes' : 'no');
    if (def.type === 'enum') {
      const key = `enum.${def.key}.${v}`;
      const tr = t(key);
      return tr === key ? String(v) : tr;
    }
    return String(v) + (def.unit ? ' ' + def.unit : '');
  };
  // Info-bulle : chaque valeur distincte, avec le nombre d'éléments qui l'ont
  const counts = new Map<string, number>();
  for (const v of values) counts.set(show(v), (counts.get(show(v)) ?? 0) + 1);
  const tip = mixed ? t('group.values', { list: [...counts].map(([v, n]) => `${v} (${n})`).join(', ') }) : undefined;
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = def.type === 'bool' && mixed;
  });
  let input: JSX.Element;
  switch (def.type) {
    case 'bool':
      input = <input ref={box} type="checkbox" checked={!mixed && value === true} onChange={(e) => set(e.target.checked)} />;
      break;
    case 'number':
      input = (
        <input
          type="number"
          step="any"
          value={value === undefined ? '' : String(value)}
          placeholder={mixed ? t('group.mixed') : undefined}
          onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
        />
      );
      break;
    case 'enum': {
      const opts = getRulePack(ruleset).options?.[def.key] ?? def.options ?? [];
      const current = mixed ? '\u0000mixed' : value === undefined ? '' : String(value);
      input = (
        <select value={current} onChange={(e) => set(e.target.value || undefined)}>
          {mixed && (
            <option value={'\u0000mixed'} disabled>
              {t('group.mixed')}
            </option>
          )}
          <option value="">—</option>
          {!mixed && value !== undefined && value !== '' && !opts.includes(String(value)) && <option value={String(value)}>{String(value)}</option>}
          {opts.filter(Boolean).map((o) => (
            <option key={o} value={o}>
              {show(o)}
            </option>
          ))}
        </select>
      );
      break;
    }
    default:
      input = <input type="text" value={value === undefined ? '' : String(value)} placeholder={mixed ? t('group.mixed') : undefined} onChange={(e) => set(e.target.value)} />;
  }
  return (
    <label className={'field' + (def.type === 'bool' ? ' bool' : '') + (mixed ? ' mixed' : '')} title={tip}>
      <span>{label}</span>
      {input}
    </label>
  );
}

/** Propriétés communes d'une sélection multiple (unifilaire, tableau, plan). */
export function GroupFields({ nodes }: { nodes: ElNode[] }) {
  const t = useStore((s) => s.t);
  const defs = commonDefs(nodes);
  return (
    <div className="group-fields">
      <h4>{t('group.common')}</h4>
      {defs.length ? defs.map((d) => <GroupField key={d.key} def={d} nodes={nodes} />) : <p className="muted small">{t('group.noCommon')}</p>}
    </div>
  );
}
