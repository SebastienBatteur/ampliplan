import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { createNode, emptyProject, walk } from '../model/tree';
import { typicalHouseProject } from '../model/templates';
import { newExistingProject } from '../assist/project';
import { loadInstallerProfile, saveInstallerProfile } from '../io/recent';
import type { Project } from '../model/types';
import { useModalDialog } from './a11y';
import { attachDocs, DocumentDrop, releaseThumbs, type PendingDoc } from './DocumentDrop';

const SUPPLIES = ['2 x 230V ~ 50Hz', '1N x 230V ~ 50Hz', '3 x 230V ~ 50Hz', '3N x 400V ~ 50Hz'];

/**
 * Assistant de nouveau projet, en 5 étapes courtes : type d'installation, documents (plan, photos du tableau et du
 * compteur, ancien schéma), lieu et client, responsable des travaux, alimentation. Les documents viennent d'abord : le
 * réseau lu sur la photo du compteur pré-remplit l'étape Alimentation (à confirmer). Tout est facultatif et modifiable
 * ensuite (onglet Projet) ; ce qui est saisi remplit les mentions obligatoires du dossier (RGIE 3.1.2.1). Les
 * coordonnées de l'installateur sont reprises d'un projet à l'autre, sur cet appareil seulement.
 *
 * Relevé : la prise de terre n'est dessinée que si l'utilisateur la dit présente ; « absente » est retenue comme
 * constat ; sans réponse, elle reste inconnue (ADR-0010 : rien de supposé dans un relevé).
 */
export function NewProjectWizard({ initialKind, onClose, onCreate }: { initialKind: 'new' | 'existing'; onClose: () => void; onCreate: (p: Project, note?: string) => void }) {
  const dialogRef = useModalDialog(onClose);
  const t = useStore((s) => s.t);
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState(initialKind);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [site, setSite] = useState({ street: '', number: '', postalCode: '', city: '' });
  const profile = loadInstallerProfile();
  const [inst, setInst] = useState({ name: profile.name ?? '', quality: profile.quality ?? '', vat: profile.vat ?? '' });
  const [remember, setRemember] = useState(true);
  // Relevé : réseau et courant du branchement inconnus tant que l'utilisateur ne les choisit pas (ADR-0010, décision 8 :
  // jamais un « 2 × 230 V » ni un 40 A supposés) ; conception : valeurs proposées, modifiables.
  const [supplyChoice, setSupply] = useState<string | null>(null);
  const supply = supplyChoice ?? (kind === 'existing' ? '' : SUPPLIES[0]);
  const [earthing, setEarthing] = useState<'TT' | 'TN' | 'IT'>('TT');
  const [mainCurrentChoice, setMainCurrent] = useState<string | null>(null);
  const mainCurrent = mainCurrentChoice ?? (kind === 'existing' ? '' : '40');
  const [start, setStart] = useState<'empty' | 'house'>('empty');
  const [earth, setEarth] = useState<'unknown' | 'present' | 'absent'>('unknown');
  const [docs, setDocs] = useState<PendingDoc[]>([]);
  // Réseau lu sur la photo du compteur : proposé dans l'étape Alimentation, tant que l'utilisateur n'en a pas choisi un
  const [supplyRead, setSupplyRead] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Assistant fermé pendant la lecture des fichiers : le projet n'est pas créé ; aperçus libérés à la fermeture
  const open = useRef(true);
  const kept = useRef(docs);
  kept.current = docs;
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      releaseThumbs(kept.current);
    };
  }, []);
  // Calibre du disjoncteur de branchement lu sur la photo : pré-remplit le courant du branchement s'il est encore vide
  const [breakerRead, setBreakerRead] = useState<number | null>(null);
  const onBreaker = (a: number) => {
    setBreakerRead(a);
    setMainCurrent((prev) => (prev?.trim() ? prev : String(a)));
  };
  const onSupply = (s: string, chosen = false) => {
    setSupplyRead(s);
    setSupply((prev) => (chosen ? s : (prev ?? s)));
  };

  const STEPS = ['kind', 'documents', 'site', 'installer', 'supply'] as const;
  const last = step === STEPS.length - 1;

  const create = async () => {
    const name = title.trim() || [client.trim(), site.city.trim()].filter(Boolean).join(' — ') || t(kind === 'existing' ? 'assist.newSurveyTitle' : 'wizard.defaultTitle');
    const base = kind === 'existing' ? newExistingProject(name) : start === 'house' ? typicalHouseProject(t, supply) : emptyProject();
    const amps = Number(mainCurrent);
    let p: Project = {
      ...base,
      meta: {
        ...base.meta,
        title: name,
        installationKind: kind,
        client: { ...base.meta.client, name: client.trim() || undefined, address: { ...base.meta.client.address } },
        site: { ...base.meta.site, ...Object.fromEntries(Object.entries(site).map(([k, v]) => [k, v.trim() || undefined])) },
        installer: { ...base.meta.installer, name: inst.name.trim() || undefined, quality: inst.quality.trim() || undefined, vat: inst.vat.trim() || undefined },
        supply,
        earthing,
        mainCurrent: Number.isFinite(amps) && amps > 0 ? amps : undefined,
        ...(kind === 'existing' && earth !== 'unknown' ? { survey: { ...base.meta.survey, earth } } : {}),
      },
    };
    if (kind === 'existing' && earth === 'present') p = withEarth(p);
    if (remember) saveInstallerProfile(inst);
    let note: string | undefined;
    if (docs.length) {
      setBusy(true);
      try {
        const r = await attachDocs(p, docs, t);
        p = r.project;
        note = r.note;
      } finally {
        setBusy(false);
      }
    }
    if (open.current) onCreate(p, note);
  };

  const field = (label: string, value: string, set: (v: string) => void, extra: { placeholder?: string; autoComplete?: string; inputMode?: 'numeric' | 'text' } = {}) => (
    <label className="field">
      <span>{label}</span>
      <input value={value} onChange={(e) => set(e.target.value)} {...extra} />
    </label>
  );

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wizard" role="dialog" aria-modal="true" ref={dialogRef} aria-label={t('wizard.title')}>
        <h2>{t('wizard.title')}</h2>
        <ol className="wizard-steps" aria-label={t('wizard.progress')}>
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'current' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              {t('wizard.step.' + s)}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="wizard-body">
            <div className="wizard-choice" role="radiogroup" aria-label={t('wizard.step.kind')}>
              {(['new', 'existing'] as const).map((k) => (
                <button key={k} role="radio" aria-checked={kind === k} className={'home-card' + (kind === k ? ' selected' : '')} onClick={() => setKind(k)}>
                  <strong>{t('wizard.kind.' + k)}</strong>
                  <span className="muted small">{t('wizard.kind.' + k + 'Help')}</span>
                </button>
              ))}
            </div>
            {kind === 'new' && (
              <fieldset className="wizard-start">
                <legend>{t('wizard.start')}</legend>
                {(['empty', 'house'] as const).map((k) => (
                  <label key={k} className="wizard-start-option">
                    <input type="radio" name="wizard-start" checked={start === k} onChange={() => setStart(k)} />
                    <span>
                      <strong>{t('wizard.start.' + k)}</strong>
                      <span className="muted small"> — {t('wizard.start.' + k + 'Help')}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {field(t('wizard.projectTitle'), title, setTitle, { placeholder: t('wizard.projectTitleHint') })}
          </div>
        )}

        {step === 2 && (
          <div className="wizard-body">
            <p className="muted small">{t('wizard.siteHelp')}</p>
            {field(t('wizard.client'), client, setClient, { autoComplete: 'name' })}
            {field(t('addr.street'), site.street, (v) => setSite({ ...site, street: v }), { autoComplete: 'address-line1' })}
            {field(t('addr.number'), site.number, (v) => setSite({ ...site, number: v }))}
            {field(t('addr.postalCode'), site.postalCode, (v) => setSite({ ...site, postalCode: v }), { autoComplete: 'postal-code', inputMode: 'numeric' })}
            {field(t('addr.city'), site.city, (v) => setSite({ ...site, city: v }), { autoComplete: 'address-level2' })}
          </div>
        )}

        {step === 3 && (
          <div className="wizard-body">
            <p className="muted small">{t('wizard.installerHelp')}</p>
            {field(t('addr.name'), inst.name, (v) => setInst({ ...inst, name: v }), { autoComplete: 'organization' })}
            {field(t('project.installerQuality'), inst.quality, (v) => setInst({ ...inst, quality: v }), { placeholder: t('wizard.qualityHint') })}
            {field(t('project.installerVat'), inst.vat, (v) => setInst({ ...inst, vat: v }), { placeholder: 'BE0123.456.789' })}
            <label className="field bool">
              <span>{t('wizard.remember')}</span>
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="wizard-body">
            <p className="muted small">{t('wizard.documentsHelp')}</p>
            <DocumentDrop items={docs} onChange={setDocs} onSupply={onSupply} onBreaker={onBreaker} />
          </div>
        )}

        {step === 4 && (
          <div className="wizard-body">
            <p className="muted small">{t('wizard.supplyHelp')}</p>
            {supplyRead && <p className="small" role="status">{t('wizard.supplyFromMeter', { supply: supplyRead })}</p>}
            <label className="field">
              <span>{t('project.supply')}</span>
              <select value={supply} onChange={(e) => setSupply(e.target.value)}>
                {kind === 'existing' && <option value="">{t('wizard.supplyUnknown')}</option>}
                {SUPPLIES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('project.earthing')}</span>
              <select value={earthing} onChange={(e) => setEarthing(e.target.value as 'TT' | 'TN' | 'IT')}>
                <option>TT</option>
                <option>TN</option>
                <option>IT</option>
              </select>
            </label>
            {field(t('wizard.mainCurrent'), mainCurrent, setMainCurrent, { inputMode: 'numeric' })}
            {breakerRead && <p className="small" role="status">{t('wizard.breakerFromMeter', { a: breakerRead })}</p>}
            {kind === 'existing' && (
              <label className="field">
                <span>{t('wizard.earth')}</span>
                <select value={earth} onChange={(e) => setEarth(e.target.value as 'unknown' | 'present' | 'absent')}>
                  <option value="unknown">{t('wizard.earth.unknown')}</option>
                  <option value="present">{t('wizard.earth.present')}</option>
                  <option value="absent">{t('wizard.earth.absent')}</option>
                </select>
              </label>
            )}
          </div>
        )}

        <div className="row wizard-nav">
          {step > 0 ? <button onClick={() => setStep(step - 1)}>{t('wizard.back')}</button> : <button onClick={onClose}>{t('wizard.cancel')}</button>}
          <span className="grow" />
          {!last && (
            <button className="link-button" disabled={busy} onClick={() => void create()}>
              {t('wizard.createNow')}
            </button>
          )}
          {last ? (
            <button className="primary" disabled={busy} onClick={() => void create()}>
              {t('wizard.create')}
            </button>
          ) : (
            <button className="primary" onClick={() => setStep(step + 1)}>
              {t('wizard.next')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Relevé : barrette et prise de terre au tableau principal, dites présentes par l'utilisateur. */
function withEarth(p: Project): Project {
  const board = [...walk(p.roots)].find((x) => x.node.kind === 'board')?.node;
  if (!board || board.children.some((c) => c.kind === 'earthBar')) return p;
  const bar = createNode('earthBar');
  bar.children.push(createNode('earth'));
  const add = (nodes: Project['roots']): Project['roots'] => nodes.map((n) => (n.id === board.id ? { ...n, children: [...n.children, bar] } : { ...n, children: add(n.children) }));
  return { ...p, roots: add(p.roots) };
}
