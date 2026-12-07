/**
 * Changement du réseau d'alimentation (onglet Projet, arrivée de ligne) : avant de changer, la fenêtre propose ce qui
 * peut suivre (src/plan/supplyChange.ts) et signale ce qui ne convient plus. Tout s'applique en une étape d'annulation ;
 * « Changer seulement le réseau » ne touche à rien d'autre.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { addMessages } from '../i18n';
import { useStore } from '../store';
import { clearProjectFields } from '../assist/evidence';
import { findNode } from '../model/tree';
import { useModalDialog } from './a11y';
import { useDerived } from './derived';
import { applySupplyChange, incompatibilities, phaseCounts, planSupplyChange, supplyKind, type SupplyOptions } from '../plan/supplyChange';

addMessages({
  fr: {
    'supply.title': 'Changer le réseau d’alimentation',
    'supply.intro': 'Ce qui peut suivre le nouveau réseau. À relire : le contrôle RGIE repasse ensuite.',
    'supply.main': 'Interrupteur général : {from} → {to}',
    'supply.spread3': 'Répartir les différentiels 30 mA et les circuits sur les trois phases',
    'supply.spreadMono': 'Retirer les phases des différentiels et des circuits (une seule phase)',
    'supply.addRcds': 'Ajouter {n} différentiel(s) 30 mA et y redistribuer des circuits',
    'supply.regroup': 'Redistribuer les circuits entre les différentiels 30 mA',
    'supply.reserve': 'Places libres à garder par 30 mA (sur 8), pour une évolution',
    'supply.reserveHelp': 'Choix de l’utilisateur, pas une exigence du RGIE. Un 30 mA n’est ajouté que si le coffret a la place.',
    'supply.polesTri': 'Disjoncteurs 1P+N ou 1P → 2P ({n}) : pas de neutre en 3 × 230 V',
    'supply.polesMono': 'Différentiels tri- ou tétrapolaires → 2P ({n})',
    'supply.after': 'Après : L1 {l1} · L2 {l2} · L3 {l3} circuit(s) monophasé(s){three}',
    'supply.afterThree': ' · {n} triphasé(s)',
    'supply.added': '{n} différentiel(s) 30 mA ajouté(s), à placer dans le tableau (onglet Tableau).',
    'supply.unchecked': 'Taille du coffret non renseignée (onglet Tableau) : la place pour les nouveaux 30 mA n’a pas été vérifiée.',
    'supply.noRoom': '{n} différentiel(s) 30 mA de plus seraient utiles, mais le coffret ({rows} rangée(s) de {perRow} modules) n’a pas la place : agrandissez-le dans l’onglet Tableau si c’est possible.',
    'supply.byCount': 'Puissances inconnues : répartition au nombre de circuits (aucune puissance n’est supposée).',
    'supply.incompatible': 'Ne conviennent plus au nouveau réseau (à remplacer ou à revoir) :',
    'supply.inc.threePhase': 'triphasé, impossible en monophasé',
    'supply.inc.needsNeutral': '3P+N : demande un neutre, absent en 3 × 230 V',
    'supply.inc.noNeutral': '1P+N ou 1P : pas de neutre en 3 × 230 V',
    'supply.apply': 'Appliquer',
    'supply.only': 'Changer seulement le réseau',
  },
  nl: {
    'supply.title': 'Voedingsnet wijzigen',
    'supply.intro': 'Wat het nieuwe net kan volgen. Na te lezen: de AREI-controle loopt daarna opnieuw.',
    'supply.main': 'Hoofdschakelaar: {from} → {to}',
    'supply.spread3': '30 mA-verliesstroomschakelaars en stroombanen over de drie fasen verdelen',
    'supply.spreadMono': 'Fasen van verliesstroomschakelaars en stroombanen weghalen (één fase)',
    'supply.addRcds': '{n} 30 mA-verliesstroomschakelaar(s) toevoegen en er stroombanen naartoe verplaatsen',
    'supply.regroup': 'Stroombanen opnieuw over de 30 mA-verliesstroomschakelaars verdelen',
    'supply.reserve': 'Vrije plaatsen per 30 mA (op 8) voor latere uitbreiding',
    'supply.reserveHelp': 'Keuze van de gebruiker, geen eis van het AREI. Een 30 mA wordt alleen toegevoegd als de kast plaats heeft.',
    'supply.polesTri': 'Automaten 1P+N of 1P → 2P ({n}): geen nulgeleider bij 3 × 230 V',
    'supply.polesMono': 'Drie- of vierpolige verliesstroomschakelaars → 2P ({n})',
    'supply.after': 'Daarna: L1 {l1} · L2 {l2} · L3 {l3} eenfasige stroomba(a)n(en){three}',
    'supply.afterThree': ' · {n} driefasig',
    'supply.added': '{n} 30 mA-verliesstroomschakelaar(s) toegevoegd, te plaatsen in het verdeelbord (tabblad Verdeelbord).',
    'supply.unchecked': 'Grootte van de kast niet ingevuld (tabblad Verdeelbord): de plaats voor de nieuwe 30 mA is niet gecontroleerd.',
    'supply.noRoom': '{n} extra 30 mA-verliesstroomschakelaar(s) zou(den) nuttig zijn, maar de kast ({rows} rij(en) van {perRow} modules) heeft geen plaats: maak ze groter in het tabblad Verdeelbord als dat kan.',
    'supply.byCount': 'Vermogens onbekend: verdeling volgens het aantal stroombanen (er wordt geen vermogen verondersteld).',
    'supply.incompatible': 'Passen niet meer bij het nieuwe net (te vervangen of na te kijken):',
    'supply.inc.threePhase': 'driefasig, onmogelijk bij eenfasig net',
    'supply.inc.needsNeutral': '3P+N: vraagt een nulgeleider, afwezig bij 3 × 230 V',
    'supply.inc.noNeutral': '1P+N of 1P: geen nulgeleider bij 3 × 230 V',
    'supply.apply': 'Toepassen',
    'supply.only': 'Alleen het net wijzigen',
  },
  en: {
    'supply.title': 'Change the supply network',
    'supply.intro': 'What can follow the new network. To be reviewed: the RGIE check runs again afterwards.',
    'supply.main': 'Main switch: {from} → {to}',
    'supply.spread3': 'Spread the 30 mA RCDs and the circuits over the three phases',
    'supply.spreadMono': 'Remove the phases from RCDs and circuits (a single phase)',
    'supply.addRcds': 'Add {n} 30 mA RCD(s) and move circuits to them',
    'supply.regroup': 'Redistribute the circuits between the 30 mA RCDs',
    'supply.reserve': 'Free places to keep per 30 mA (out of 8), for future changes',
    'supply.reserveHelp': 'User choice, not an RGIE requirement. A 30 mA device is only added if the enclosure has room.',
    'supply.polesTri': 'Breakers 1P+N or 1P → 2P ({n}): no neutral on 3 × 230 V',
    'supply.polesMono': 'Three- or four-pole RCDs → 2P ({n})',
    'supply.after': 'After: L1 {l1} · L2 {l2} · L3 {l3} single-phase circuit(s){three}',
    'supply.afterThree': ' · {n} three-phase',
    'supply.added': '{n} 30 mA RCD(s) added, to be placed in the board (Board tab).',
    'supply.unchecked': 'Enclosure size not filled in (Board tab): room for the new 30 mA devices was not checked.',
    'supply.noRoom': '{n} more 30 mA RCD(s) would help, but the enclosure ({rows} row(s) of {perRow} modules) has no room: enlarge it in the Board tab if possible.',
    'supply.byCount': 'Unknown powers: spread by number of circuits (no power is assumed).',
    'supply.incompatible': 'No longer suited to the new network (to replace or review):',
    'supply.inc.threePhase': 'three-phase, impossible on single-phase',
    'supply.inc.needsNeutral': '3P+N: needs a neutral, absent on 3 × 230 V',
    'supply.inc.noNeutral': '1P+N or 1P: no neutral on 3 × 230 V',
    'supply.apply': 'Apply',
    'supply.only': 'Change only the network',
  },
  de: {
    'supply.title': 'Versorgungsnetz ändern',
    'supply.intro': 'Was dem neuen Netz folgen kann. Zu prüfen: die A.O.E.A.-Kontrolle läuft danach erneut.',
    'supply.main': 'Hauptschalter: {from} → {to}',
    'supply.spread3': '30-mA-FI-Schalter und Stromkreise auf die drei Phasen verteilen',
    'supply.spreadMono': 'Phasen von FI-Schaltern und Stromkreisen entfernen (eine Phase)',
    'supply.addRcds': '{n} 30-mA-FI-Schalter hinzufügen und Stromkreise dorthin verlegen',
    'supply.regroup': 'Stromkreise neu auf die 30-mA-FI-Schalter verteilen',
    'supply.reserve': 'Freie Plätze je 30 mA (von 8) für spätere Erweiterungen',
    'supply.reserveHelp': 'Wahl des Benutzers, keine Anforderung der A.O.E.A. Ein 30 mA wird nur hinzugefügt, wenn der Verteiler Platz hat.',
    'supply.polesTri': 'Leitungsschutzschalter 1P+N oder 1P → 2P ({n}): kein Neutralleiter bei 3 × 230 V',
    'supply.polesMono': 'Drei- oder vierpolige FI-Schalter → 2P ({n})',
    'supply.after': 'Danach: L1 {l1} · L2 {l2} · L3 {l3} einphasige(r) Stromkreis(e){three}',
    'supply.afterThree': ' · {n} dreiphasig',
    'supply.added': '{n} 30-mA-FI-Schalter hinzugefügt, im Verteiler zu platzieren (Reiter Verteiler).',
    'supply.unchecked': 'Größe des Verteilers nicht angegeben (Reiter Verteiler): der Platz für die neuen 30 mA wurde nicht geprüft.',
    'supply.noRoom': '{n} weitere(r) 30-mA-FI-Schalter wäre(n) sinnvoll, aber der Verteiler ({rows} Reihe(n) zu {perRow} Modulen) hat keinen Platz: vergrößern Sie ihn im Reiter Verteiler, wenn möglich.',
    'supply.byCount': 'Leistungen unbekannt: Verteilung nach Anzahl der Stromkreise (es wird keine Leistung angenommen).',
    'supply.incompatible': 'Passen nicht mehr zum neuen Netz (zu ersetzen oder zu prüfen):',
    'supply.inc.threePhase': 'dreiphasig, bei einphasigem Netz unmöglich',
    'supply.inc.needsNeutral': '3P+N: braucht einen Neutralleiter, bei 3 × 230 V nicht vorhanden',
    'supply.inc.noNeutral': '1P+N oder 1P: kein Neutralleiter bei 3 × 230 V',
    'supply.apply': 'Anwenden',
    'supply.only': 'Nur das Netz ändern',
  },
});

/** Réseaux usuels : monophasé sans neutre (2 × 230 V), monophasé avec neutre (1N, raccordement monophasé d'un réseau
 * 3N × 400 V : 230 V entre phase et neutre), triphasé sans neutre, triphasé avec neutre. */
export const SUPPLIES = ['2 x 230V ~ 50Hz', '1N x 230V ~ 50Hz', '3 x 230V ~ 50Hz', '3N x 400V ~ 50Hz'];

/** Liste des réseaux usuels (et la valeur actuelle si elle n'en fait pas partie). */
export function SupplySelect({ value, onChange }: { value: string; onChange: (supply: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {Array.from(new Set([...SUPPLIES, value])).map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}

const setSupplyOnly = (supply: string) => useStore.getState().setMeta({ supply });

/**
 * Demande de changement de réseau : `request(supply)` ouvre la fenêtre si quelque chose peut suivre ou ne convient plus ;
 * sinon le réseau change directement. `dialog` est à rendre dans le composant.
 */
export function useSupplyChange(): { request: (supply: string) => void; dialog: ReactNode } {
  const [target, setTarget] = useState<string | null>(null);
  const request = (supply: string) => {
    const project = useStore.getState().project;
    if (supply === project.meta.supply) return;
    const plan = planSupplyChange(project, supply, 1);
    const trial = applySupplyChange(project, supply, {}).project;
    const nothing = !plan.main && !plan.spread && !plan.regroup && !plan.poles.length && !incompatibilities(trial).length;
    if (!plan.to || plan.to === supplyKind(project.meta.supply) || nothing) setSupplyOnly(supply);
    else setTarget(supply);
  };
  return { request, dialog: target ? <SupplyChangeDialog supply={target} onClose={() => setTarget(null)} /> : null };
}

export function SupplyChangeDialog({ supply, onClose }: { supply: string; onClose: () => void }) {
  const dialogRef = useModalDialog(onClose);
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const { labelFn, numbering } = useDerived();
  const [reserve, setReserve] = useState(1);
  const plan = useMemo(() => planSupplyChange(project, supply, reserve), [project, supply, reserve]);
  const [opts, setOpts] = useState<SupplyOptions>({ main: true, spread: true, addRcds: true, poles: true });
  const full = useMemo(() => ({ ...opts, reserve }), [opts, reserve]);
  const result = useMemo(() => applySupplyChange(project, supply, full), [project, supply, full]);
  const counts = phaseCounts(result.project);
  const issues = incompatibilities(result.project);
  const mono = plan.to === 'mono';
  const check = (key: keyof SupplyOptions, label: string) => (
    <label className="check">
      <input type="checkbox" checked={!!opts[key]} onChange={(e) => setOpts({ ...opts, [key]: e.target.checked })} /> {label}
    </label>
  );
  const name = (id: string) => {
    const n = findNode(project.roots, id);
    if (!n) return id;
    const ref = numbering.get(id);
    return (ref ? ref + ' · ' : '') + labelFn.title(n);
  };
  const apply = () => {
    useStore.getState().applyProject((p) => clearProjectFields(applySupplyChange(p, supply, full).project, ['meta.supply']));
    onClose();
  };
  const only = () => {
    setSupplyOnly(supply);
    onClose();
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal supply-dialog" role="dialog" aria-modal="true" ref={dialogRef} aria-label={t('supply.title')}>
        <h2>{t('supply.title')}</h2>
        <p>
          <strong>{project.meta.supply || '—'}</strong> → <strong>{supply}</strong>
        </p>
        <p className="small muted">{t('supply.intro')}</p>
        {plan.main && check('main', t('supply.main', { from: plan.main.from || '?', to: plan.main.to }))}
        {plan.spread && check('spread', t(mono ? 'supply.spreadMono' : 'supply.spread3'))}
        {plan.poles.length > 0 && check('poles', t(mono ? 'supply.polesMono' : 'supply.polesTri', { n: plan.poles.length }))}
        {plan.rcds > 0 && (
          <>
            <label className="field">
              <span>{t('supply.reserve')}</span>
              <select value={reserve} onChange={(e) => setReserve(Number(e.target.value))}>
                {[0, 1, 2].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <p className="small muted">{t('supply.reserveHelp')}</p>
            {plan.regroup && check('addRcds', plan.addRcds ? t('supply.addRcds', { n: plan.addRcds }) : t('supply.regroup'))}
          </>
        )}
        {!mono && (
          <p>{t('supply.after', { l1: counts.L1, l2: counts.L2, l3: counts.L3, three: counts.three ? t('supply.afterThree', { n: counts.three }) : '' })}</p>
        )}
        {opts.addRcds && result.added > 0 && <p className="small">{t('supply.added', { n: result.added })}</p>}
        {opts.addRcds && result.unchecked && <p className="small warn-text">{t('supply.unchecked')}</p>}
        {opts.addRcds && result.noRoom > 0 && <p className="small warn-text">{t('supply.noRoom', { n: result.noRoom, rows: result.size?.rows ?? '?', perRow: result.size?.perRow ?? '?' })}</p>}
        {!mono && opts.spread && result.byCount && <p className="small muted">{t('supply.byCount')}</p>}
        {issues.length > 0 && (
          <div className="supply-issues">
            <p className="warn-text">{t('supply.incompatible')}</p>
            <ul>
              {issues.map((x) => (
                <li key={x.id + x.code}>
                  <strong>{name(x.id)}</strong> : {t('supply.inc.' + x.code)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="row end">
          <button onClick={onClose}>{t('action.cancel')}</button>
          <button onClick={only}>{t('supply.only')}</button>
          <button className="primary" onClick={apply} autoFocus>
            {t('supply.apply')}
          </button>
        </div>
      </div>
    </div>
  );
}
