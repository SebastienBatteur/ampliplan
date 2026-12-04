import { useEffect, useState } from 'react';
import { AddMenu } from './AddMenu';
import { useStore } from '../store';
import { useDerived } from './derived';
import { ALLOWED_CHILDREN, PROP_SCHEMAS, type PropDef } from '../model/schema';
import type { ElNode, PropValue } from '../model/types';
import { FindingItem } from './CheckPanel';
import { getRulePack, isSurveyPart } from '../rules';
import { ancestors } from '../model/tree';
import { confirmHistoric, historicProps } from '../assist/apply';
import { isModularInBoard } from '../board/model';
import { PV_STUDY_URL } from '../brand';
import { MARK } from '../assist/marks';
import { useNodeGroup, usePlanGroup } from './nodeGroup';
import { GroupFields } from './GroupFields';
import { NodeGroupPanel } from './NodeGroupPanel';
import { SupplySelect, useSupplyChange } from './SupplyChangeDialog';
import { shownFor } from './propVisibility';

/** Arrivée de ligne : réseau d'alimentation du projet (même choix que l'onglet Projet, avec la même fenêtre). */
function OriginSupply() {
  const t = useStore((s) => s.t);
  const supply = useStore((s) => s.project.meta.supply);
  const change = useSupplyChange();
  return (
    <>
      <label className="field">
        <span>{t('project.supply')}</span>
        <SupplySelect value={supply} onChange={change.request} />
      </label>
      {change.dialog}
    </>
  );
}


/** Plan : propriétés communes des éléments de l'installation de la sélection multiple. */
function PlanGroupProps({ ids }: { ids: string[] }) {
  const t = useStore((s) => s.t);
  const { find, numbering, labelFn } = useDerived();
  const nodes = ids.flatMap((id) => {
    const n = find(id);
    return n ? [n] : [];
  });
  return (
    <div className="props group-props">
      <div className="props-head">
        <strong>{t('plan.group.count', { n: nodes.length })}</strong>
      </div>
      <ul className="group-list">
        {nodes.map((n) => (
          <li key={n.id}>{[numbering.get(n.id), labelFn.title(n)].filter(Boolean).join(' ')}</li>
        ))}
      </ul>
      <GroupFields nodes={nodes} />
    </div>
  );
}

function Field({ def, node, uncertain }: { def: PropDef; node: ElNode; uncertain?: boolean }) {
  const t = useStore((s) => s.t);
  const setProps = useStore((s) => s.setProps);
  const ruleset = useStore((s) => s.project.meta.ruleset);
  const value = node.props[def.key];
  const set = (v: PropValue) => setProps(node.id, { [def.key]: v });
  const label = t('prop.' + def.key) + (def.unit ? ` (${def.unit})` : '');
  let input: JSX.Element;
  switch (def.type) {
    case 'bool':
      // « Dans le tableau » : valeur réellement utilisée (par défaut selon le type d'élément si absente)
      input = <input type="checkbox" checked={def.key === 'inBoard' ? isModularInBoard(node) : value === true} onChange={(e) => set(e.target.checked)} />;
      break;
    case 'number':
      input = (
        <input
          type="number"
          step="any"
          value={value === undefined ? '' : String(value)}
          onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
        />
      );
      break;
    case 'enum': {
      // Un référentiel national peut fournir ses propres listes (ex. désignations des câbles).
      const opts = getRulePack(ruleset).options?.[def.key] ?? def.options ?? [];
      const known = value === undefined || opts.includes(String(value));
      input = (
        <select value={value === undefined ? '' : String(value)} onChange={(e) => set(e.target.value || undefined)}>
          <option value="">—</option>
          {!known && <option value={String(value)}>{String(value)}</option>}
          {opts.filter(Boolean).map((o) => {
            const key = `enum.${def.key}.${o}`;
            const tr = t(key);
            return (
              <option key={o} value={o}>
                {tr === key ? o : tr}
              </option>
            );
          })}
        </select>
      );
      break;
    }
    default:
      input = <input type="text" value={value === undefined ? '' : String(value)} onChange={(e) => set(e.target.value)} />;
  }
  return (
    <label className={'field' + (def.type === 'bool' ? ' bool' : '') + (uncertain ? ' uncertain' : '')} title={uncertain ? t('marks.legend') : undefined}>
      <span>
        {label}
        {uncertain && <span className="mark">{MARK}</span>}
      </span>
      {input}
    </label>
  );
}

/**
 * « Raccorder sous… » : consigne pendant le choix de l'élément du dessus (Échap ou « Annuler » pour en sortir), puis
 * résultat du raccordement.
 */
function LinkBanner({ nodeId }: { nodeId: string }) {
  const t = useStore((s) => s.t);
  const linkingId = useStore((s) => s.linkingId);
  const note = useStore((s) => s.linkNote);
  const startLinking = useStore((s) => s.startLinking);
  const active = linkingId === nodeId;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && startLinking(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, startLinking]);
  if (!active && !note) return null;
  return (
    <div className={'hint link-banner' + (note?.error ? ' warn' : '')} role="status">
      {note && <p>{t(note.key, note.params)}</p>}
      {active && (
        <p>
          {t('link.hint')}{' '}
          <button type="button" onClick={() => startLinking(null)}>
            {t('link.cancel')}
          </button>
        </p>
      )}
    </div>
  );
}

export function PropsPanel() {
  const selectedId = useStore((s) => s.selectedId);
  const project = useStore((s) => s.project);
  const t = useStore((s) => s.t);
  const view = useStore((s) => s.view);
  const { setLocation, remove, duplicate, move, setView, startPlacing, insertSeries, applyProject, startLinking } = useStore.getState();
  const linking = useStore((s) => s.linkingId);
  const { find, numbering, byNode, labelFn } = useDerived();
  const node = selectedId ? find(selectedId) : undefined;
  const [adding, setAdding] = useState<{ x: number; y: number } | null>(null);
  // Sélection multiple de l'unifilaire ou du tableau : liste et actions sur le groupe
  const group = useNodeGroup((g) => g.ids);
  const planGroup = usePlanGroup((g) => g.ids);
  if (!node && group.length > 1 && view !== 'plan') return <NodeGroupPanel />;
  if (!node && view === 'plan' && planGroup.length > 0) return <PlanGroupProps ids={planGroup} />;
  if (!node) return <div className="props empty">{t('panel.nothingSelected')}</div>;

  const placed = project.plan.pages.some((p) => p.symbols.some((s) => s.nodeId === node.id));
  const ref = numbering.get(node.id);
  const findings = byNode.get(node.id) ?? [];
  const canHaveSymbol = node.kind !== 'cable' && node.kind !== 'origin';
  // Valeurs reprises d'un ancien enregistrement (relevé) : à confirmer sur place, par l'utilisateur seulement (ADR-0010)
  const historic = historicProps(project, node.id);
  const showHistoric = historic.length > 0 && isSurveyPart(project, [...ancestors(project.roots, node.id), node]);

  return (
    <div className="props">
      <div className="props-head">
        {ALLOWED_CHILDREN[node.kind].length > 0 && (
          <button
            className="primary add-btn"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setAdding({ x: r.left, y: r.bottom + 4 });
            }}
          >
            ＋ {t('add.button')}
          </button>
        )}
        {adding && <AddMenu node={node} at={adding} onClose={() => setAdding(null)} />}
        <strong>{t('kind.' + node.kind)}</strong>
        {ref && <span className="ref">{ref}</span>}
        {node.kind !== 'protection' && labelFn.title(node) !== t('kind.' + node.kind) && <span className="title">{labelFn.title(node)}</span>}
      </div>
      <LinkBanner nodeId={node.id} />

      {findings.length > 0 && (
        <div className="props-findings">
          {findings.map((f, i) => (
            <FindingItem key={i} f={f} compact />
          ))}
        </div>
      )}

      {showHistoric && (
        <p className="hint props-historic">
          {t('props.historic', { props: historic.map((k) => t('prop.' + k)).join(', ') })}{' '}
          <button type="button" onClick={() => applyProject((p) => confirmHistoric(p, node.id))}>
            {t('props.historic.confirm')}
          </button>
        </p>
      )}

      {node.kind === 'origin' && <OriginSupply />}
      {(PROP_SCHEMAS[node.kind] ?? []).filter((d) => shownFor(d, node)).map((d) => (
        <Field key={d.key} def={d} node={node} uncertain={labelFn.marks?.(node.id)?.has(d.key)} />
      ))}
      {(node.kind === 'solarPanel' || node.kind === 'inverter' || node.kind === 'battery') && (
        <p className="hint pv-study">
          <a href={PV_STUDY_URL} target="_blank" rel="noopener noreferrer">
            {t('pv.study')} ↗
          </a>
          <br />
          <span className="muted small">{t('pv.studyHelp')}</span>
          <br />
          <span className="muted small">{t('pv.requestSoon')}</span>
        </p>
      )}
      {node.kind !== 'origin' && (
        <label className="field">
          <span>{t('field.location')}</span>
          <input type="text" value={node.location ?? ''} onChange={(e) => setLocation(node.id, e.target.value)} />
        </label>
      )}

      <div className="props-actions">
        <div className="row">
          <button onClick={() => move(node.id, -1)} title={t('action.moveUp')}>
            ↑
          </button>
          <button onClick={() => move(node.id, 1)} title={t('action.moveDown')}>
            ↓
          </button>
          {node.kind !== 'origin' && <button onClick={() => duplicate(node.id)}>{t('action.duplicate')}</button>}
          {node.kind !== 'origin' && (
            <button className={linking === node.id ? 'active' : ''} aria-pressed={linking === node.id} onClick={() => startLinking(linking === node.id ? null : node.id)} title={t('action.attachUnderHelp')}>
              {t('action.attachUnder')}
            </button>
          )}
          {node.kind === 'protection' && (
            <button onClick={() => insertSeries(node.id)} title={t('action.insertSeriesHelp')}>
              {t('action.insertSeries')}
            </button>
          )}
          {node.kind !== 'origin' && (
            <button className="danger" onClick={() => remove(node.id)}>
              {t('action.delete')}
            </button>
          )}
        </div>
        {canHaveSymbol && (
          <div className="row">
            {placed ? (
              view !== 'plan' ? (
                <button onClick={() => setView('plan')}>{t('action.showOnPlan')}</button>
              ) : (
                <button onClick={() => setView('unifilar')}>{t('action.showOnUnifilar')}</button>
              )
            ) : (
              <>
                <span className="muted small">{t('plan.notPlaced')}</span>
                <button
                  onClick={() => {
                    setView('plan');
                    startPlacing(node.id);
                  }}
                >
                  {t('action.placeOnPlan')}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
