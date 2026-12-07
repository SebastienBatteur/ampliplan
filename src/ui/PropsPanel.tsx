import { ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AddMenu } from './AddMenu';
import { useStore } from '../store';
import { useDerived } from './derived';
import { ALLOWED_CHILDREN, PROP_SCHEMAS, type PropDef } from '../model/schema';
import type { ElNode, PropValue } from '../model/types';
import { FindingItem } from './CheckPanel';
import { getRulePack, isSurveyPart } from '../rules';
import { ancestors } from '../model/tree';
import { confirmHistoric, confirmNodeValues, historicProps, unconfirmedProps } from '../assist/apply';
import { boardSize, boardSizeProps, isModularInBoard } from '../board/model';
import { PV_STUDY_URL } from '../brand';
import { MARK } from '../assist/marks';
import { useNodeGroup, usePlanGroup } from './nodeGroup';
import { GroupFields } from './GroupFields';
import { NodeGroupPanel } from './NodeGroupPanel';
import { SupplySelect, useSupplyChange } from './SupplyChangeDialog';
import { shownFor } from './propVisibility';
import { moveToNetwork, networkOf, networkTargets } from '../model/rcdNetwork';
import { circuitUnits, orderedCircuits, targetLabels } from './networkUi';
import { circuitOf, onLine } from '../model/circuitChoice';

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

/**
 * Circuit d'un élément de ligne (prise, interrupteur…) : celui qui l'alimente, et le choix d'un autre, aussi pour un
 * élément pas encore raccordé (le disjoncteur n'est pas sur le plan, « Raccorder sous… » ne permet pas de le cliquer).
 */
function CircuitField({ node }: { node: ElNode }) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const { labelFn } = useDerived();
  const unit = circuitUnits(project, [node.id])?.[0];
  if (!unit) return null;
  // Circuits qui alimentent déjà la même pièce en tête (proposition, rien n'est raccordé d'office)
  const { ranks, labels, room } = orderedCircuits(project, [unit]);
  if (!ranks.length) return null;
  const current = circuitOf(project.roots, unit.id);
  const opt = (c: ElNode) => (
    <option key={c.id} value={c.id}>
      {labels.get(c.id)}
    </option>
  );
  return (
    <div className="circuit-field">
      <label className="field">
        <span>{t('circuit.label')}</span>
        <select value={current?.id ?? ''} onChange={(e) => e.target.value && useStore.getState().attachTo([unit.id], e.target.value)}>
          {!current && <option value="">{t('circuit.none')}</option>}
          {current && !labels.has(current.id) && <option value={current.id}>{labelFn.title(current)}</option>}
          {ranks.some((r) => r.sameRoom) ? (
            <>
              <optgroup label={t('circuit.sameRoom', { room })}>{ranks.filter((r) => r.sameRoom).map((r) => opt(r.node))}</optgroup>
              <optgroup label={t('circuit.others')}>{ranks.filter((r) => !r.sameRoom).map((r) => opt(r.node))}</optgroup>
            </>
          ) : (
            ranks.map((r) => opt(r.node))
          )}
        </select>
      </label>
      {unit.id !== node.id && <p className="muted small">{t('circuit.withGroup', { name: [labelFn.ref(unit.id), labelFn.title(unit)].filter(Boolean).join(' ') })}</p>}
    </div>
  );
}

/**
 * Différentiel qui protège l'élément, et son changement : tout le circuit de l'élément passe sous le différentiel
 * choisi (ou directement sur le tableau). Pas affiché hors d'un tableau. Pour une prise, un interrupteur, une
 * lampe… le différentiel est seulement montré : c'est leur circuit (disjoncteur) qui se choisit.
 */
function NetworkField({ node }: { node: ElNode }) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const { labelFn } = useDerived();
  const net = networkOf(project.roots, node.id);
  if (!net) return null;
  const targets = networkTargets(net.board, [net.unit]);
  const labels = targetLabels(project, [...targets, ...(net.protectedBy ? [net.protectedBy] : [])], [net.unit]);
  const by = net.protectedBy ? labels.get(net.protectedBy.id) : t('network.none');
  return (
    <div className="network-field">
      <p className="small">
        <span className="muted">{t('network.label')} : </span>
        {by}
      </p>
      {!onLine(node) && (targets.length > 1 || (targets.length === 1 && targets[0].id !== net.parent.id)) ? (
        <label className="field">
          <span>{t('network.under')}</span>
          <select value={net.parent.id} onChange={(e) => useStore.getState().applyProject((p) => moveToNetwork(p, net.unit.id, e.target.value))}>
            {!targets.some((x) => x.id === net.parent.id) && <option value={net.parent.id}>{labels.get(net.parent.id) ?? '—'}</option>}
            {targets.map((x) => (
              <option key={x.id} value={x.id}>
                {labels.get(x.id)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {net.unit.id !== node.id && !onLine(node) && <p className="muted small">{t('network.wholeCircuit', { name: [labelFn.ref(net.unit.id), net.unit.props.circuitName].filter(Boolean).join(' ') || labelFn.title(net.unit) })}</p>}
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
    case 'number': {
      // Taille d'un coffret : même valeur que la page Tableau (par défaut en gris si jamais saisie), les deux gardées
      const size = node.kind === 'board' && (def.key === 'rows' || def.key === 'modulesPerRow');
      input = (
        <input
          type="number"
          step="any"
          value={value === undefined ? '' : String(value)}
          placeholder={size ? String(def.key === 'rows' ? boardSize(node).rows : boardSize(node).perRow) : undefined}
          onChange={(e) => {
            const v = e.target.value === '' ? undefined : Number(e.target.value);
            if (size && v !== undefined) setProps(node.id, boardSizeProps(node, { [def.key]: v }));
            else set(v);
          }}
        />
      );
      break;
    }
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
  const { setLocation, setView, startPlacing, insertSeries, applyProject } = useStore.getState();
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
  // Valeurs d'une photo, d'un document ou d'un import (« ? ») : confirmées d'un clic après vérification sur place
  const pending = unconfirmedProps(project, node.id);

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

      {node.kind !== 'origin' && <CircuitField node={node} />}
      {node.kind !== 'origin' && <NetworkField node={node} />}

      {showHistoric && (
        <p className="hint props-historic">
          {t('props.historic', { props: historic.map((k) => t('prop.' + k)).join(', ') })}{' '}
          <button type="button" onClick={() => applyProject((p) => confirmHistoric(p, node.id))}>
            {t('props.historic.confirm')}
          </button>
        </p>
      )}
      {pending.length > 0 && (
        <p className="hint props-historic props-unconfirmed">
          {t('props.unconfirmed', { props: pending.map((k) => t('prop.' + k)).join(', ') })}{' '}
          <button type="button" onClick={() => applyProject((p) => confirmNodeValues(p, node.id))}>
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
            {t('pv.study')} <ArrowUpRight />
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
        {node.kind === 'protection' && (
          <div className="row">
            <button onClick={() => insertSeries(node.id)} title={t('action.insertSeriesHelp')}>
              {t('action.insertSeries')}
            </button>
          </div>
        )}
        {canHaveSymbol && !placed && (
          <div className="row">
            <span className="muted small">{t('plan.notPlaced')}</span>
            <button
              onClick={() => {
                setView('plan');
                startPlacing(node.id);
              }}
            >
              {t('action.placeOnPlan')}
            </button>
          </div>
        )}
        {/* Monter, descendre, dupliquer, raccorder sous…, supprimer, voir dans l'autre vue : clic droit (nodeActions) */}
        {node.kind !== 'origin' && <p className="muted small">{t('props.menuHint')}</p>}
      </div>
    </div>
  );
}
