import { TriangleExclamationPoint } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store';
import {
  answer,
  answerGroup,
  answerRowParent,
  answerUsage,
  bulkAcceptable,
  moveUnder,
  decide,
  deferQuestions,
  needsReview,
  questionReady,
  rowParentTarget,
  snapshotSurvey,
  splitGroup,
  surveyFrozen,
  type ProposalEdit,
} from '../assist/apply';
import { boardOfTempKey } from '../assist/boardDraft';
import { usagesForRating } from '../assist/usageHints';
import type { Evidence, Proposal, Question } from '../assist/evidence';
import type { ElNode, Project, PropValue } from '../model/types';
import { ancestors, findNode, findParent, walk } from '../model/tree';
import { APPLIANCE_TYPES, POLES } from '../model/schema';
import { useModalDialog } from './a11y';
import { ProjectDocuments } from './DocumentDrop';

/**
 * Assistant : parcours simple, en 4 étapes, pour un électricien qui n'aime pas l'informatique.
 *  1. accepter d'un coup ce qui est sûr ;
 *  2. vérifier une par une les propositions critiques ou incertaines (différentiels, raccordements devinés), en
 *     corrigeant au besoin la valeur proposée (calibre, courbe, usage, pièce, différentiel amont) avant d'accepter ;
 *  3. répondre aux questions (ou « je ne sais pas », ou « tout à vérifier plus tard ») ;
 *  4. figer le relevé, puis lancer le contrôle RGIE si on le souhaite.
 * Rien n'est appliqué sans un clic ; chaque clic est une seule étape d'annulation (Ctrl+Z).
 */
export function AssistPanel({ onClose }: { onClose: () => void }) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const { applyProject, setView } = useStore.getState();
  const ev = project.evidence;
  const bulk = bulkAcceptable(ev);
  const review = needsReview(ev);
  // Probables et non critiques (ex. usage déduit d'une étiquette) : acceptables ensemble, mais restent « non confirmées »
  const probable = review.filter((p) => !p.critical && p.confidence >= 0.5);
  const pendingTotal = ev?.proposals.filter((p) => p.status === 'pending').length ?? 0;
  const pendingIds = new Set(ev?.proposals.filter((p) => p.status === 'pending').map((p) => p.id));
  // Valeur déjà donnée ailleurs (propriétés, correction) : la question n'est plus posée
  const filled = (q: Question) => {
    const prop = q.about.prop;
    if (q.kind !== 'unknown' || q.members || !prop || prop.startsWith('@') || !q.about.nodeId) return false;
    const v = findNode(project.roots, q.about.nodeId)?.props[prop];
    return v !== undefined && v !== null && v !== '';
  };
  const open = (ev?.questions ?? []).filter((q) => q.status === 'open' && !filled(q));
  const deferred = open.filter((q) => q.deferred);
  // Question liée à une proposition encore à vérifier : réglée par cette vérification, pas posée deux fois
  const answerable = open
    .filter((q) => !q.deferred && questionReady(project, q) && !(q.about.proposalId && pendingIds.has(q.about.proposalId)))
    .sort((a, b) => rank(a) - rank(b) || (b.members?.length ?? 1) - (a.members?.length ?? 1));
  const waiting = open.length - deferred.length - answerable.length;
  const frozen = surveyFrozen(project);

  const tr = useTr();
  const text = (p: Proposal) => tr(p.text.key, p.text.params);
  const bulkRead = ev ? bulk.map((p) => ({ p, read: readSummary(p, ev, t) })).filter((x) => x.read) : [];
  // Appareils déjà acceptés : leurs valeurs (celles de l'arbre, corrections comprises) restent visibles
  const accepted = (ev?.proposals ?? [])
    .filter((p) => p.status === 'accepted' && p.change.op === 'createNode' && p.change.kind === 'protection' && p.createdNodeId)
    .map((p) => ({ p, node: findNode(project.roots, p.createdNodeId!) }))
    .filter((x): x is { p: Proposal; node: ElNode } => !!x.node);

  if (!ev || (!pendingTotal && !open.length && frozen)) {
    return (
      <Shell t={t} onClose={onClose}>
        <p>{ev ? t('assist.allDone') : t('assist.empty')}</p>
        <ProjectDocuments />
        {ev && (
          <button className="primary" onClick={() => (setView('check'), onClose())}>
            {t('assist.runCheck')}
          </button>
        )}
      </Shell>
    );
  }

  return (
    <Shell t={t} onClose={onClose}>
      <p className="muted small">{t('assist.intro')}</p>
      <ProjectDocuments />

      <h3>1. {t('assist.step.bulk')}</h3>
      {bulk.length ? (
        <>
          <p>
            {t('assist.bulkCount', { n: bulk.length })}{' '}
            <button className="primary" onClick={() => applyProject((p) => decide(p, { accept: bulk.map((x) => x.id) }))}>
              {t('assist.acceptAll', { n: bulk.length })}
            </button>
          </p>
          {/* Ce qui a été lu pour les appareils acceptés d'un coup : visible avant d'accepter (rien : pas de liste) */}
          {bulkRead.length > 0 && (
            <ul className="assist-list assist-bulk">
              {bulkRead.map(({ p, read }) => (
                <li key={p.id}>
                  {text(p)} <div className="assist-read">{read}</div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="muted small">{review.length ? t('assist.bulkAfterReview') : t('assist.bulkNone')}</p>
      )}

      <h3>2. {t('assist.step.review')}</h3>
      {probable.length > 1 && (
        <p>
          {t('assist.probableCount', { n: probable.length })}{' '}
          <button onClick={() => applyProject((p) => decide(p, { accept: probable.map((x) => x.id) }))}>{t('assist.acceptProbable', { n: probable.length })}</button>
        </p>
      )}
      {review.length ? (
        <ul className="assist-list">
          {review.map((p) => (
            <ProposalRow key={p.id} p={p} ev={ev} text={text(p)} />
          ))}
        </ul>
      ) : (
        <p className="muted small">{t('assist.reviewNone')}</p>
      )}
      {/* Déjà acceptés : toujours visibles (ils ne disparaissent pas à l'acceptation), corrigeables sur place */}
      {accepted.length > 0 && (
        <div className="assist-accepted">
          <h4>{t('assist.acceptedCount', { n: accepted.length })}</h4>
          <ul className="assist-list">
            {accepted.map(({ p, node }) => (
              <AcceptedRow key={p.id} p={p} node={node} ev={ev} text={text(p)} onClose={onClose} />
            ))}
          </ul>
        </div>
      )}

      <h3>3. {t('assist.step.questions')}</h3>
      {answerable.length ? (
        <>
          <ul className="assist-list">
            {answerable.slice(0, 30).map((q) => (
              <QuestionRow key={q.id} q={q} ev={ev} />
            ))}
          </ul>
          <p>
            <button onClick={() => applyProject((p) => deferQuestions(p))} title={t('assist.deferHelp')}>
              {t('assist.deferAll')}
            </button>
          </p>
        </>
      ) : (
        <p className="muted small">{t('assist.questionsNone')}</p>
      )}
      {answerable.length > 30 && <p className="muted small">{t('assist.moreQuestions', { n: answerable.length - 30 })}</p>}
      {waiting > 0 && <p className="muted small">{t('assist.questionsWaiting', { n: waiting })}</p>}
      {deferred.length > 0 && (
        <p className="muted small">
          {t('assist.deferredCount', { n: deferred.length })}{' '}
          <button className="link" onClick={() => applyProject((p) => deferQuestions(p, true))}>
            {t('assist.resume')}
          </button>
        </p>
      )}

      <h3>4. {t('assist.step.freeze')}</h3>
      <p className="muted small">{t('assist.freezeHelp')}</p>
      <div className="row">
        <button
          disabled={frozen}
          onClick={() => applyProject((p) => snapshotSurvey(p, t('assist.surveyDesc', { date: new Date().toLocaleDateString() })))}
          title={pendingTotal ? t('assist.freezePending', { n: pendingTotal }) : undefined}
        >
          {frozen ? t('assist.frozen') : t('assist.freeze')}
        </button>
        <button className="primary" onClick={() => (setView('check'), onClose())}>
          {t('assist.runCheck')}
        </button>
      </div>
    </Shell>
  );
}

const rank = (q: Question) => (q.priority === 'high' ? 0 : q.priority === 'normal' ? 1 : 2);
const DEVICES = ['mcb', 'rcd', 'rcbo', 'fuse', 'switch'];
const USAGE_KINDS = ['socket', 'light', 'bell', 'motor', 'board'];

/** Traduction des textes de l'assistant (paramètres : types d'appareils, usages, propriétés traduits). */
function useTr() {
  const t = useStore((s) => s.t);
  const what = (k: string) => (DEVICES.includes(k) ? t('enum.device.' + k) : t('assist.kind.' + k));
  const usage = (u: string) => (USAGE_KINDS.includes(u) ? t('kind.' + u) : t('enum.applianceType.' + u));
  return (key: string, p?: Record<string, string | number>) => {
    const params = { ...(p ?? {}) } as Record<string, string | number>;
    if (typeof params.what === 'string') params.what = what(params.what);
    if (typeof params.usage === 'string') params.usage = usage(params.usage);
    if (typeof params.prop === 'string') params.prop = t('prop.' + params.prop);
    return t(key, params);
  };
}

/** Photos d'où vient une proposition (« Photo du tableau, Photo du tableau 2 »). */
function sourcesOf(ev: Evidence, obsIds: string[]): string {
  const src = new Set(ev.observations.filter((o) => obsIds.includes(o.id) && o.kind === 'reading').map((o) => o.region.sourceId));
  return ev.sources
    .filter((s) => src.has(s.id))
    .map((s) => s.label)
    .join(', ');
}

/** Différentiels du même tableau vers lesquels un circuit peut être déplacé (proposés ou déjà acceptés). */
function rcdChoices(ev: Evidence, p: Proposal): { ref: { tempKey: string } | { nodeId: string }; label: string }[] {
  if (p.change.op !== 'createNode') return [];
  const self = p.change.tempKey;
  const board = boardOfTempKey(self);
  const out: { ref: { tempKey: string } | { nodeId: string }; label: string }[] = [];
  for (const x of ev.proposals) {
    if (x.change.op !== 'createNode' || x.change.kind !== 'protection' || x.change.props.device !== 'rcd' || boardOfTempKey(x.change.tempKey) !== board) continue;
    // Pour un différentiel : jamais lui-même, ni un différentiel déjà placé sous lui (boucle)
    if (x.change.tempKey === self || ('tempKey' in x.change.parent && x.change.parent.tempKey === self)) continue;
    if (x.status === 'pending') out.push({ ref: { tempKey: x.change.tempKey }, label: rcdLabel(x) });
    else if (x.status === 'accepted' && x.createdNodeId) out.push({ ref: { nodeId: x.createdNodeId }, label: rcdLabel(x) });
  }
  if (board) out.push({ ref: { nodeId: board }, label: '' });
  return out;
}
const rcdLabel = (x: Proposal, props?: Record<string, PropValue>) => {
  if (x.change.op !== 'createNode') return '';
  const c = props ?? x.change.props;
  const at = x.text.params?.where ?? '';
  return [c.residualCurrent ? `${c.residualCurrent} mA` : '', c.ratedCurrent ? `${c.ratedCurrent} A` : '', at ? `(${at})` : ''].filter(Boolean).join(' ');
};

/** Valeur d'après la référence (catalogue, par l'IA) dans les lectures d'une proposition ; jamais appliquée d'office. */
function refValue(p: Proposal, ev: Evidence, k: string): PropValue | undefined {
  return ev.observations
    .filter((o) => p.observations.includes(o.id) && o.kind === 'reading')
    .map((o) => o.facts['ref:' + k]?.value)
    .find((x): x is PropValue => x !== undefined && x !== null && x !== '');
}

/**
 * Caractéristiques d'une protection à corriger ou confirmer : pôles, calibre, courbe, sensibilité, type. Une valeur
 * d'après la référence est proposée dans la liste (« 2P d'après la référence ») mais jamais choisie d'office.
 */
function ProtFields({
  device,
  val,
  setProp,
  fromRef,
}: {
  device: string;
  val: (k: string) => PropValue | undefined | null;
  setProp: (k: string, v: PropValue | null) => void;
  fromRef: (k: string) => PropValue | undefined;
}) {
  const t = useStore((s) => s.t);
  const num = (k: string, unit: string) => (
    <label className="inline">
      {t('prop.' + k)}{' '}
      <input
        type="number"
        min={0}
        inputMode="decimal"
        style={{ width: 70 }}
        value={val(k) === undefined || val(k) === null ? '' : String(val(k))}
        onChange={(e) => setProp(k, e.target.value === '' ? null : Number(e.target.value))}
      />{' '}
      {unit}
    </label>
  );
  const choice = (k: string, options: readonly string[]) => {
    const r = fromRef(k);
    return (
      <label className="inline">
        {t('prop.' + k)}{' '}
        <select value={String(val(k) ?? '')} onChange={(e) => setProp(k, e.target.value || null)}>
          <option value="">—</option>
          {options.map((v) => (
            <option key={v} value={v}>
              {v}
              {r === v ? ' ' + t('assist.fromRefOption') : ''}
            </option>
          ))}
        </select>
      </label>
    );
  };
  const residual = device === 'rcd' || device === 'rcbo';
  return (
    <>
      {choice('poles', POLES)}
      {device !== 'switch' && num('ratedCurrent', 'A')}
      {(device === 'mcb' || device === 'rcbo') && choice('curve', ['B', 'C', 'D'])}
      {residual && num('residualCurrent', 'mA')}
      {residual && choice('rcdType', ['AC', 'A', 'F', 'B'])}
    </>
  );
}

/**
 * Appareil déjà accepté : ses valeurs retenues restent visibles, et se corrigent ou se confirment sur place (même
 * formulaire qu'avant d'accepter), sans quitter l'assistant.
 */
function AcceptedRow({ p, node, ev, text, onClose }: { p: Proposal; node: ElNode; ev: Evidence; text: string; onClose: () => void }) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const [edit, setEdit] = useState<Record<string, PropValue | null> | null>(null);
  const [upstream, setUpstream] = useState<string | null>(null);
  const device = String(node.props.device ?? '');
  const choices = upstreamChoices(project, node, t);
  const parentId = findParent(project.roots, node.id)?.id ?? '';
  const val = (k: string) => (edit && k in edit ? edit[k] : node.props[k]);
  const setProp = (k: string, v: PropValue | null) => setEdit((e) => ({ ...(e ?? {}), [k]: v }));
  const save = () => {
    const patch: Record<string, PropValue> = {};
    for (const [k, v] of Object.entries(edit ?? {})) if (v !== node.props[k]) patch[k] = v === null ? '' : v;
    if (Object.keys(patch).length) useStore.getState().setProps(node.id, patch);
    if (upstream && upstream !== parentId) useStore.getState().applyProject((x) => moveUnder(x, node.id, upstream));
    setEdit(null);
    setUpstream(null);
  };
  const up = parentLabel(project, node, t);
  return (
    <li>
      {text}
      {up && <span className="muted small"> — {up}</span>}
      <div className="assist-read">{readSummary(p, ev, t, node.props)}</div>
      {edit && (
        <div className="row">
          <ProtFields device={device} val={val} setProp={setProp} fromRef={(k) => refValue(p, ev, k)} />
          {choices.length > 1 && (
            <label className="inline">
              {t('assist.parentRcd')}{' '}
              <select value={upstream ?? parentId} onChange={(e) => setUpstream(e.target.value)}>
                {choices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="row">
        {edit ? (
          <>
            <button onClick={save}>{t('assist.saveEdit')}</button>
            <button className="link" onClick={() => (setEdit(null), setUpstream(null))}>
              {t('assist.cancelEdit')}
            </button>
          </>
        ) : (
          <button onClick={() => setEdit({})}>{t('assist.edit')}</button>
        )}
        <button className="link" onClick={() => (useStore.getState().select(node.id), onClose())}>
          {t('assist.editInProps')}
        </button>
      </div>
    </li>
  );
}

/**
 * Différentiel (ou tableau) désigné par un nœud de l'arbre, pour l'affichage : « Différentiel 30 mA 40 A (1/3) »
 * d'après ses valeurs actuelles (corrections comprises) et sa place lue sur la photo.
 */
function nodeShort(project: Project, id: string, t: (k: string) => string): string {
  const node = findNode(project.roots, id);
  if (!node) return '';
  if (node.kind === 'board') return t('assist.rowParentBoard');
  const p = project.evidence?.proposals.find((x) => x.createdNodeId === id);
  const device = String(node.props.device ?? '');
  const what = DEVICES.includes(device) ? t('enum.device.' + device) : t('kind.' + node.kind);
  return [what, p ? rcdLabel(p, node.props) : ''].filter(Boolean).join(' ');
}

/** Texte de « directement sous le tableau » : ligne d'entrée pour un différentiel ou l'appareil de tête. */
const boardText = (node: ElNode, t: (k: string) => string) =>
  ['rcd', 'rcbo', 'switch'].includes(String(node.props.device ?? '')) ? t('assist.boardIncoming') : t('assist.rowParentBoard');

/** Amont d'un appareil accepté : différentiel, ou tableau (ligne d'entrée pour un différentiel). */
function parentLabel(project: Project, node: ElNode, t: (k: string, params?: Record<string, string | number>) => string): string {
  const parent = findParent(project.roots, node.id);
  if (!parent) return '';
  return t('assist.upstream', { what: parent.kind === 'board' ? boardText(node, t) : nodeShort(project, parent.id, t) });
}

/**
 * Amonts possibles d'un appareil accepté : le tableau où il se trouve, ou un différentiel de ce tableau (jamais
 * lui-même ni un appareil qu'il alimente).
 */
function upstreamChoices(project: Project, node: ElNode, t: (k: string) => string): { id: string; label: string }[] {
  const board = [...ancestors(project.roots, node.id)].reverse().find((a) => a.kind === 'board');
  if (!board) return [];
  const below = new Set([...walk([node])].map((x) => x.node.id));
  const out = [{ id: board.id, label: boardText(node, t) }];
  for (const { node: n } of walk(board.children))
    if (n.kind === 'protection' && n.props.device === 'rcd' && !below.has(n.id)) out.push({ id: n.id, label: nodeShort(project, n.id, t) });
  return out;
}

/**
 * Ce qui a été lu pour une protection proposée, sur une ligne (pour accepter ou corriger sans ouvrir « Corriger ») :
 * pôles, calibre, courbe, sensibilité, type, référence, étiquette, lettre. Une valeur attendue mais illisible est
 * marquée « ? » (une question suivra), avec la valeur d'après la référence quand l'IA en donne une. `props` : les
 * valeurs actuelles de l'appareil une fois accepté (corrections comprises), à la place de celles proposées.
 */
export function readSummary(
  p: Proposal,
  ev: Evidence,
  t: (k: string, params?: Record<string, string | number>) => string,
  props?: Record<string, PropValue>,
): string {
  if (p.change.op !== 'createNode' || p.change.kind !== 'protection') return '';
  const v = props ?? p.change.props;
  const d = String(v.device ?? '');
  const has = (k: string) => v[k] !== undefined && v[k] !== null && v[k] !== '';
  // Valeur d'après la référence (catalogue, par l'IA) dans les lectures de cette proposition
  const obs = ev.observations.filter((o) => p.observations.includes(o.id) && o.kind === 'reading');
  const fromRef = (k: string): PropValue | undefined => obs.map((o) => o.facts['ref:' + k]?.value).find((x): x is PropValue => x !== undefined && x !== null && x !== '');
  const missing = (k: string, show: (x: PropValue) => string) => {
    const r = fromRef(k);
    return r === undefined ? t('prop.' + k) + ' ?' : t('prop.' + k) + ' ? (' + t('assist.fromRefShort', { value: show(r) }) + ')';
  };
  const amps = (x: PropValue) => `${x} A`;
  const mA = (x: PropValue) => `${x} mA`;
  const out: string[] = [];
  if (has('poles')) out.push(String(v.poles));
  else if (fromRef('poles') !== undefined) out.push(missing('poles', String));
  if (has('ratedCurrent')) out.push(amps(v.ratedCurrent));
  else if (d !== 'switch') out.push(missing('ratedCurrent', amps));
  if (d === 'mcb' || d === 'rcbo') out.push(has('curve') ? `${t('prop.curve')} ${v.curve}` : missing('curve', String));
  if (d === 'rcd' || d === 'rcbo') {
    out.push(has('residualCurrent') ? mA(v.residualCurrent) : missing('residualCurrent', mA));
    if (has('rcdType')) out.push(`${t('prop.rcdType')} ${v.rcdType}`);
    else if (fromRef('rcdType') !== undefined) out.push(missing('rcdType', String));
  }
  if (has('reference')) out.push(String(v.reference));
  // Étiquette : nom du circuit ; pour un différentiel, les circuits protégés lus sur l'étiquette (« A-C »)
  const label = has('circuitName') ? v.circuitName : obs.map((o) => o.facts.label?.value).find((x) => typeof x === 'string' && x.trim());
  if (label) out.push(`« ${label} »`);
  if (has('fixedLetter')) out.push(`${t('prop.fixedLetter')} ${v.fixedLetter}`);
  return out.join(' · ');
}

/** Une proposition à vérifier : accepter tel quel, corriger puis accepter, ou refuser. */
function ProposalRow({ p, ev, text }: { p: Proposal; ev: Evidence; text: string }) {
  const t = useStore((s) => s.t);
  const { applyProject } = useStore.getState();
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<ProposalEdit>({});
  const c = p.change;
  const src = sourcesOf(ev, p.observations);
  const tr = useTr();
  // Position sur le rail : l'appareil placé (son texte et ses valeurs) est montré avec la position
  const owner =
    c.op === 'place' && 'tempKey' in c.target ? ev.proposals.find((x) => x.change.op === 'createNode' && 'tempKey' in c.target && x.change.tempKey === c.target.tempKey) : undefined;
  const ownerNode = owner?.createdNodeId ? findNode(useStore.getState().project.roots, owner.createdNodeId) : undefined;
  const summary = owner ? [tr(owner.text.key, owner.text.params), readSummary(owner, ev, t, ownerNode?.props)].filter(Boolean).join(' · ') : readSummary(p, ev, t);
  const isProt = c.op === 'createNode' && c.kind === 'protection';
  const isUse = c.op === 'createNode' && c.kind !== 'protection' && c.kind !== 'cable';
  const editable = isProt || isUse || c.op === 'setProp' || c.op === 'place';
  // Accepter un appareil accepte aussi sa position sur le rail (lue sur la même photo)
  const places = c.op === 'createNode' ? ev.proposals.filter((x) => x.status === 'pending' && x.change.op === 'place' && 'tempKey' in x.change.target && x.change.target.tempKey === c.tempKey).map((x) => x.id) : [];
  const device = c.op === 'createNode' ? String(c.props.device ?? '') : '';
  const val = (k: string) => (edit.props && k in edit.props ? edit.props[k] : c.op === 'createNode' ? c.props[k] : undefined);
  const setProp = (k: string, v: PropValue | null) => setEdit((e) => ({ ...e, props: { ...e.props, [k]: v } }));
  const parentKey = JSON.stringify(edit.parent ?? (c.op === 'createNode' ? c.parent : null));
  // Disjoncteur : le différentiel qui le protège ; différentiel : celui en amont, ou la ligne d'entrée du tableau
  const choices = isProt && (device === 'mcb' || device === 'fuse' || device === 'rcd' || device === 'rcbo') ? rcdChoices(ev, p) : [];
  const noRcd = device === 'rcd' || device === 'rcbo' ? t('assist.boardIncoming') : t('assist.noRcd');
  const current = choices.find((o) => JSON.stringify(o.ref) === parentKey);
  const accept = () =>
    applyProject((x) =>
      c.op === 'setProp' && edit.props && 'value' in edit.props
        ? decide(x, { accept: [p.id], values: { [p.id]: edit.props.value ?? undefined } })
        : decide(x, { accept: [p.id, ...places], confirm: [p.id], ...(editing && Object.keys(edit).length ? { edits: { [p.id]: edit } } : {}) }),
    );
  return (
    <li>
      <span className={p.critical ? 'assist-critical' : undefined}>
        {p.critical ? <><TriangleExclamationPoint />{' '}</> : ''}
        {text}
      </span>
      <span className="muted small">
        {' '}
        — {t('assist.confidence.' + (p.confidence >= 0.8 ? 'high' : p.confidence >= 0.5 ? 'medium' : 'low'))}
        {src ? ` · ${src}` : ''}
      </span>
      {summary && <div className="assist-read">{summary}</div>}
      {current && choices.length > 1 && !editing && (
        <div className="muted small">
          {t('assist.parentRcd')} : {current.label ? `${t('enum.device.rcd')} ${current.label}` : noRcd}
        </div>
      )}
      {editing && (
        <div className="row">
          {isProt && <ProtFields device={device} val={val} setProp={setProp} fromRef={(k) => refValue(p, ev, k)} />}
          {choices.length > 1 && (
            <label className="inline">
              {t('assist.parentRcd')}{' '}
              <select value={parentKey} onChange={(e) => setEdit((x) => ({ ...x, parent: JSON.parse(e.target.value) }))}>
                {choices.map((o) => (
                  // Différentiel encore à vérifier : à accepter d'abord (sinon l'acceptation attendrait sans rien dire)
                  <option key={JSON.stringify(o.ref)} value={JSON.stringify(o.ref)} disabled={'tempKey' in o.ref && JSON.stringify(o.ref) !== parentKey}>
                    {o.label ? `${t('enum.device.rcd')} ${o.label}` : noRcd}
                    {'tempKey' in o.ref && JSON.stringify(o.ref) !== parentKey ? ` (${t('assist.rcdNotAccepted')})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {isUse && c.op === 'createNode' && c.kind !== 'board' && (
            <select
              value={edit.kind === 'appliance' || (!edit.kind && c.kind === 'appliance') ? 'appliance:' + String(val('applianceType') ?? 'other') : (edit.kind ?? c.kind)}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('appliance:')) setEdit((x) => ({ ...x, kind: 'appliance', props: { ...x.props, applianceType: v.slice(10) } }));
                else setEdit((x) => ({ ...x, kind: v }));
              }}
            >
              {['socket', 'light', 'bell', 'motor'].map((k) => (
                <option key={k} value={k}>
                  {t('kind.' + k)}
                </option>
              ))}
              {APPLIANCE_TYPES.map((a) => (
                <option key={a} value={'appliance:' + a}>
                  {t('enum.applianceType.' + a)}
                </option>
              ))}
            </select>
          )}
          {isUse && c.op === 'createNode' && c.kind === 'board' && (
            <input
              placeholder={t('prop.name')}
              value={String(val('name') ?? '')}
              onChange={(e) => setProp('name', e.target.value || null)}
              style={{ width: 160 }}
            />
          )}
          {isUse && c.op === 'createNode' && (
            <input
              placeholder={t('assist.room')}
              value={edit.location !== undefined ? (edit.location ?? '') : (c.location ?? '')}
              onChange={(e) => setEdit((x) => ({ ...x, location: e.target.value || null }))}
              style={{ width: 130 }}
            />
          )}
          {c.op === 'place' &&
            (['row', 'col'] as const).map((k) => (
              <label key={k} className="inline">
                {t(k === 'row' ? 'assist.placeRow' : 'assist.placeModule')}{' '}
                <input
                  type="number"
                  min={1}
                  style={{ width: 60 }}
                  value={(edit.place ?? { row: c.row, col: c.col })[k] + 1}
                  onChange={(e) => {
                    const n = Math.max(1, Math.round(Number(e.target.value) || 1)) - 1;
                    setEdit((x) => ({ ...x, place: { ...(x.place ?? { row: c.row, col: c.col }), [k]: n } }));
                  }}
                />
              </label>
            ))}
          {c.op === 'setProp' && (
            <input
              value={String(edit.props && 'value' in edit.props ? (edit.props.value ?? '') : (c.value ?? ''))}
              onChange={(e) => setEdit({ props: { value: e.target.value === '' ? null : isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value) } })}
              style={{ width: 90 }}
            />
          )}
        </div>
      )}
      <div className="row">
        <button onClick={accept}>{editing && Object.keys(edit).length ? t('assist.acceptEdited') : t('assist.accept')}</button>
        {editable && !editing && <button onClick={() => setEditing(true)}>{t('assist.edit')}</button>}
        {editing && (
          <button
            className="link"
            onClick={() => {
              setEditing(false);
              setEdit({});
            }}
          >
            {t('assist.cancelEdit')}
          </button>
        )}
        <button onClick={() => applyProject((x) => decide(x, { reject: [p.id] }))}>{t('assist.reject')}</button>
      </div>
    </li>
  );
}

function Shell({ t, onClose, children }: { t: (k: string) => string; onClose: () => void; children: React.ReactNode }) {
  const dialogRef = useModalDialog(onClose);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal assist-panel" role="dialog" aria-modal="true" ref={dialogRef} aria-label={t('assist.title')}>
        <h2>{t('assist.title')}</h2>
        {children}
        <div className="row end">
          <button onClick={onClose}>{t('sync.ok')}</button>
        </div>
      </div>
    </div>
  );
}

/** Une question, avec la saisie adaptée (nombre, choix, oui/non, options sourcées) et toujours « je ne sais pas ». */
function QuestionRow({ q, ev }: { q: Question; ev: Evidence }) {
  const t = useStore((s) => s.t);
  const tr = useTr();
  const { applyProject } = useStore.getState();
  const [v, setV] = useState('');
  const [room, setRoom] = useState('');
  const group = !!q.members;
  const prop = q.about.prop ?? '';
  const send = (value: PropValue | null) =>
    applyProject((p) => (prop === '@rowParent' ? answerRowParent(p, q.id, value) : group ? answerGroup(p, q.id, value) : answer(p, q.id, value)));
  const label = tr(q.text.key, q.text.params);
  const unit = prop === 'section' ? 'mm²' : prop === 'ratedCurrent' ? 'A' : prop === 'residualCurrent' ? 'mA' : '';
  const unknown = (
    <button className="link" onClick={() => send(null)}>
      {t('assist.dontKnow')}
    </button>
  );
  const numberInput = (
    <>
      <input type="number" inputMode="decimal" min={0} value={v} onChange={(e) => setV(e.target.value)} style={{ width: 80 }} />{' '}
      <button disabled={!(Number(v) > 0)} onClick={() => send(Number(v))}>
        {t('assist.ok')}
      </button>
    </>
  );
  // Valeur tirée du catalogue d'après la marque et la référence lues (IA) : réponse proposée, jamais appliquée d'office
  const refOptions = q.kind === 'unknown' && !group ? (q.options ?? []).filter((o) => o.label === 'reference') : [];
  const refButtons = refOptions.map((o, i) => (
    <button key={'ref' + i} onClick={() => send(o.value)} title={t('assist.fromReferenceHelp')}>
      {String(o.value).replace('.', ',')}
      {unit ? ' ' + unit : ''} <span className="muted small">({q.text.params?.ref ? t('assist.fromReference', { ref: String(q.text.params.ref) }) : t('assist.fromReferenceNoRef')})</span>
    </button>
  ));
  let input: React.ReactNode;
  if (q.kind === 'contradiction' && q.options?.length) {
    // Une option par valeur lue, avec ses photos ; ou une autre valeur saisie
    input = (
      <>
        {q.options.map((o, i) => (
          <button key={i} onClick={() => send(o.value)}>
            {prop === 'device' && DEVICES.includes(String(o.value)) ? t('enum.device.' + o.value) : String(o.value)}
            {unit ? ' ' + unit : ''} <span className="muted small">({o.label === 'current' ? t('assist.currentValue') : sourcesOf(ev, o.observations) || t('assist.unknownSource')})</span>
          </button>
        ))}
        {(unit || prop === 'modules') && numberInput}
      </>
    );
  } else if (prop === '@rowParent') {
    // Un bouton par différentiel du tableau (valeurs actuelles), ou « aucun » ; un différentiel encore à vérifier
    // (étape 2) doit être accepté d'abord
    const project = useStore.getState().project;
    input = (q.options ?? []).map((o, i) => {
      const id = rowParentTarget(project, o.value);
      const pending = ev.proposals.find((x) => x.status === 'pending' && x.change.op === 'createNode' && x.change.tempKey === o.value);
      if (!id && !pending) return null;
      return (
        <button key={i} disabled={!id} title={id ? undefined : t('assist.rcdNotAccepted')} onClick={() => send(o.value)}>
          {id ? nodeShort(project, id, t) : `${t('enum.device.rcd')} ${rcdLabel(pending!)}`}
        </button>
      );
    });
  } else if (group) {
    input = (
      <>
        {(q.options ?? []).map((o, i) => (
          <button key={i} onClick={() => send(o.value)}>
            {String(o.value).replace('.', ',')} {unit}
          </button>
        ))}
        {numberInput}
        <button className="link" onClick={() => applyProject((p) => splitGroup(p, q.id))}>
          {t('assist.eachSeparately')}
        </button>
      </>
    );
  } else if (prop === 'poles' || prop === 'rcdType') {
    // Demandés seulement avec une valeur d'après la référence (boutons ci-dessus)
    input = null;
  } else if (prop === 'ratedCurrent' || prop === 'residualCurrent' || prop === 'section') {
    input = numberInput;
  } else if (prop === 'curve') {
    input = ['B', 'C', 'D'].map((c) => (
      <button key={c} onClick={() => send(c)}>
        {c}
      </button>
    ));
  } else if (prop === '@parent' || q.kind === 'confirm') {
    input = (
      <>
        <button onClick={() => send(true)}>{t('assist.yes')}</button>{' '}
        <button onClick={() => send(null)} title={t('assist.noHelp')}>
          {t('assist.no')}
        </button>
      </>
    );
  } else if (prop === '@usage') {
    // Usages fréquents pour le calibre du circuit en tête (classement seulement, rien n'est choisi d'office)
    const circuit = q.about.nodeId ? findNode(useStore.getState().project.roots, q.about.nodeId) : undefined;
    const rated = circuit?.props.ratedCurrent;
    const likely = usagesForRating(rated);
    const usageValues = ['socket', 'light', ...APPLIANCE_TYPES.filter((a) => a !== 'other').map((a) => 'appliance:' + a), 'other'];
    const usageName = (u: string) => (u === 'other' ? t('assist.other') : u.startsWith('appliance:') ? t('enum.applianceType.' + u.slice(10)) : t('kind.' + u));
    input = (
      <>
        <select value={v} onChange={(e) => setV(e.target.value)}>
          <option value="">—</option>
          {likely.length > 0 && (
            <optgroup label={t('assist.usageLikely', { a: String(rated) })}>
              {likely.map((u) => (
                <option key={u} value={u}>
                  {usageName(u)}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={likely.length ? t('assist.usageOthers') : t('assist.usageAll')}>
            {usageValues.filter((u) => !likely.includes(u)).map((u) => (
              <option key={u} value={u}>
                {usageName(u)}
              </option>
            ))}
          </optgroup>
        </select>{' '}
        <input placeholder={t('assist.room')} value={room} onChange={(e) => setRoom(e.target.value)} style={{ width: 120 }} />{' '}
        <button
          disabled={!v}
          onClick={() =>
            applyProject((p) =>
              answerUsage(p, q.id, v.startsWith('appliance:') ? { kind: 'appliance', applianceType: v.slice(10), room: room || undefined } : { kind: v as 'socket' | 'light' | 'other', room: room || undefined }),
            )
          }
        >
          {t('assist.ok')}
        </button>
      </>
    );
  } else input = <button onClick={() => send(true)}>{t('assist.ok')}</button>;
  return (
    <li className={q.priority === 'high' ? 'assist-high' : undefined}>
      <div>{label}</div>
      {group && <div className="muted small">{q.members!.map((m) => m.label).filter(Boolean).join(' · ')}</div>}
      <div className="row">
        {refButtons}
        {input} {unknown}
      </div>
    </li>
  );
}
