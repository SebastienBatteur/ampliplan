/**
 * « Réorganiser les circuits » (unifilaire) : proposition calculée d'après le plan (src/plan/reorganize.ts), montrée
 * avant / après, appliquée en une seule étape d'annulation.
 */
import { useMemo, useState } from 'react';
import { addMessages } from '../i18n';
import { useStore } from '../store';
import { useModalDialog } from './a11y';
import { useDerived } from './derived';
import { fmtNum } from './labels';
import { roundTo } from '../calc/electrical';
import { realBoards } from '../plan/roomWiring';
import { boardOnPlan, reorganize, type ReorgNote, type ReorgResult, type ReorgSummary } from '../plan/reorganize';

addMessages({
  fr: {
    'reorg.button': 'Réorganiser les circuits…',
    'reorg.short': 'Réorganiser',
    'reorg.title': 'Réorganiser les circuits d’après le plan',
    'reorg.intro':
      'Proposition de découpage des circuits d’éclairage et de prises posés sur le plan : trajet le plus court depuis le tableau, au plus 8 points par circuit de prises (RGIE 5.3.5.2 b), chute de tension sous la limite du contrôle, 30 mA (RGIE 4.2.4.3 b) et, en triphasé, phases équilibrées. À relire : le contrôle RGIE repasse ensuite.',
    'reorg.board': 'Tableau',
    'reorg.lightingDrop': 'Limiter aussi la chute de tension de l’éclairage (3 %, calculée au calibre) : plus de circuits',
    'reorg.before': 'Avant',
    'reorg.after': 'Après',
    'reorg.sum.circuits': 'Circuits',
    'reorg.sum.length': 'Câble estimé (m)',
    'reorg.sum.overDrop': 'Au-delà de la chute de tension',
    'reorg.sum.imbalance': 'Déséquilibre des phases (puissances connues)',
    'reorg.col.circuit': 'Circuit',
    'reorg.col.points': 'Points',
    'reorg.col.length': 'L (m)',
    'reorg.col.drop': 'ΔU %',
    'reorg.col.phase': 'Phase',
    'reorg.status.kept': 'inchangé',
    'reorg.status.changed': 'modifié',
    'reorg.status.new': 'nouveau',
    'reorg.status.moved': 'déplacé : autre 30 mA ou autre phase',
    'reorg.sum.rcds30': 'Différentiels 30 mA',
    'reorg.note.noBoard': 'Le tableau n’est pas posé sur le plan : les trajets partent du premier point, les longueurs et les chutes de tension sont sous-estimées. Posez le tableau sur le plan pour une proposition juste.',
    'reorg.note.notPlaced': '{n} point(s) pas encore posé(s) sur le plan reste(nt) dans leur circuit.',
    'reorg.note.survey': '{n} circuit(s) d’une partie existante relevée ne sont pas modifiés.',
    'reorg.note.complex': '{n} circuit(s) à plusieurs câbles ou à boîtes de dérivation ne sont pas modifiés.',
    'reorg.note.unitDrop': '{name} : même seul sur son circuit, ce point dépasse la limite de chute de tension (section plus grande à prévoir).',
    'reorg.note.manualLength': 'Longueur saisie à la main à revoir : {names}.',
    'reorg.note.removed': 'Disjoncteurs retirés (plus rien à alimenter) : {names}.',
    'reorg.note.newRcd': '{n} nouveau(x) différentiel(s) 30 mA type A (RGIE 4.2.4.3 b) : intensité nominale et pôles à compléter.',
    'reorg.reserve': 'Places libres à garder par 30 mA (sur 8), pour une évolution',
    'reorg.reserveHelp': 'Choix de l’utilisateur, pas une exigence du RGIE : des 30 mA sont ajoutés s’il le faut, seulement si le coffret a la place.',
    'reorg.note.rcdAdded': '{n} différentiel(s) 30 mA ajouté(s) (réserve gardée, et trois phases occupées en triphasé) ; des circuits y passent.',
    'reorg.note.rcdUnchecked': '{n} différentiel(s) 30 mA ajouté(s) ; la taille du coffret n’est pas renseignée (onglet Tableau) : la place n’a pas été vérifiée.',
    'reorg.note.rcdNoRoom': '{n} différentiel(s) 30 mA de plus seraient utiles, mais le coffret ({rows} rangée(s) de {perRow} modules) n’a pas la place : agrandissez-le dans l’onglet Tableau si c’est possible.',
    'reorg.note.phaseUnknown': '{n} circuit(s) sans puissance connue répartis en nombre sur les phases (aucune puissance n’est supposée).',
    'reorg.nothing': 'Rien à changer : le découpage actuel est déjà celui proposé.',
    'reorg.apply': 'Appliquer',
    'reorg.placeFirst': 'Posez d’abord le tableau à sa place sur le plan, dans le bâtiment (la colonne « à placer » à gauche du plan ne compte pas) : les trajets, les longueurs et les chutes de tension partent de lui. La réorganisation sera possible ensuite.',
  },
  nl: {
    'reorg.button': 'Stroombanen herschikken…',
    'reorg.short': 'Herschikken',
    'reorg.title': 'Stroombanen herschikken volgens het plan',
    'reorg.intro':
      'Voorstel voor de indeling van de verlichtings- en stopcontactstroombanen die op het plan staan: kortste traject vanaf het bord, ten hoogste 8 punten per stopcontactstroombaan (AREI 5.3.5.2 b), spanningsval onder de grens van de controle, 30 mA (AREI 4.2.4.3 b) en, bij driefasig, evenwichtige fasen. Na te lezen: de AREI-controle loopt daarna opnieuw.',
    'reorg.board': 'Bord',
    'reorg.lightingDrop': 'Ook de spanningsval van de verlichting beperken (3 %, berekend op het kaliber): meer stroombanen',
    'reorg.before': 'Voor',
    'reorg.after': 'Na',
    'reorg.sum.circuits': 'Stroombanen',
    'reorg.sum.length': 'Geschatte kabel (m)',
    'reorg.sum.overDrop': 'Boven de spanningsvalgrens',
    'reorg.sum.imbalance': 'Onevenwicht van de fasen (gekende vermogens)',
    'reorg.col.circuit': 'Stroombaan',
    'reorg.col.points': 'Punten',
    'reorg.col.length': 'L (m)',
    'reorg.col.drop': 'ΔU %',
    'reorg.col.phase': 'Fase',
    'reorg.status.kept': 'ongewijzigd',
    'reorg.status.changed': 'gewijzigd',
    'reorg.status.new': 'nieuw',
    'reorg.status.moved': 'verplaatst: andere 30 mA of andere fase',
    'reorg.sum.rcds30': '30 mA-verliesstroomschakelaars',
    'reorg.note.noBoard': 'Het bord staat niet op het plan: de trajecten vertrekken vanaf het eerste punt, lengtes en spanningsvallen zijn onderschat. Plaats het bord op het plan voor een juist voorstel.',
    'reorg.note.notPlaced': '{n} punt(en) nog niet op het plan blijft/blijven in hun stroombaan.',
    'reorg.note.survey': '{n} stroombaan/stroombanen van een opgenomen bestaand deel worden niet gewijzigd.',
    'reorg.note.complex': '{n} stroombaan/stroombanen met meerdere kabels of aftakdozen worden niet gewijzigd.',
    'reorg.note.unitDrop': '{name}: zelfs alleen op zijn stroombaan overschrijdt dit punt de spanningsvalgrens (grotere doorsnede nodig).',
    'reorg.note.manualLength': 'Handmatig ingevoerde lengte na te kijken: {names}.',
    'reorg.note.removed': 'Verwijderde automaten (niets meer te voeden): {names}.',
    'reorg.note.newRcd': '{n} nieuwe differentieelschakelaar(s) 30 mA type A (AREI 4.2.4.3 b): nominale stroom en polen aan te vullen.',
    'reorg.reserve': 'Vrije plaatsen per 30 mA (op 8) voor latere uitbreiding',
    'reorg.reserveHelp': 'Keuze van de gebruiker, geen eis van het AREI: zo nodig worden 30 mA-schakelaars toegevoegd, alleen als de kast plaats heeft.',
    'reorg.note.rcdAdded': '{n} 30 mA-verliesstroomschakelaar(s) toegevoegd (reserve behouden, en drie fasen bezet bij driefasig); er gaan stroombanen naartoe.',
    'reorg.note.rcdUnchecked': '{n} 30 mA-verliesstroomschakelaar(s) toegevoegd; de grootte van de kast is niet ingevuld (tabblad Verdeelbord): de plaats is niet gecontroleerd.',
    'reorg.note.rcdNoRoom': '{n} extra 30 mA-verliesstroomschakelaar(s) zou(den) nuttig zijn, maar de kast ({rows} rij(en) van {perRow} modules) heeft geen plaats: maak ze groter in het tabblad Verdeelbord als dat kan.',
    'reorg.note.phaseUnknown': '{n} stroombaan/stroombanen zonder gekend vermogen in aantal over de fasen verdeeld (er wordt geen vermogen verondersteld).',
    'reorg.nothing': 'Niets te wijzigen: de huidige indeling is al de voorgestelde.',
    'reorg.apply': 'Toepassen',
    'reorg.placeFirst': 'Plaats eerst het bord op zijn plaats op het plan, in het gebouw (de kolom „te plaatsen” links van het plan telt niet): trajecten, lengtes en spanningsvallen vertrekken ervan. Daarna kan de herschikking.',
  },
  en: {
    'reorg.button': 'Reorganise circuits…',
    'reorg.short': 'Reorganise',
    'reorg.title': 'Reorganise circuits from the plan',
    'reorg.intro':
      'Proposed split of the lighting and socket circuits placed on the plan: shortest route from the board, at most 8 points per socket circuit (RGIE 5.3.5.2 b), voltage drop under the check’s limit, 30 mA (RGIE 4.2.4.3 b) and, on three-phase, balanced phases. To review: the RGIE check runs again afterwards.',
    'reorg.board': 'Board',
    'reorg.lightingDrop': 'Also limit the lighting voltage drop (3 %, computed at the rating): more circuits',
    'reorg.before': 'Before',
    'reorg.after': 'After',
    'reorg.sum.circuits': 'Circuits',
    'reorg.sum.length': 'Estimated cable (m)',
    'reorg.sum.overDrop': 'Above the voltage drop limit',
    'reorg.sum.imbalance': 'Phase imbalance (known powers)',
    'reorg.col.circuit': 'Circuit',
    'reorg.col.points': 'Points',
    'reorg.col.length': 'L (m)',
    'reorg.col.drop': 'ΔU %',
    'reorg.col.phase': 'Phase',
    'reorg.status.kept': 'unchanged',
    'reorg.status.changed': 'changed',
    'reorg.status.new': 'new',
    'reorg.status.moved': 'moved: other 30 mA or other phase',
    'reorg.sum.rcds30': '30 mA RCDs',
    'reorg.note.noBoard': 'The board is not placed on the plan: routes start at the first point, lengths and voltage drops are underestimated. Place the board on the plan for an accurate proposal.',
    'reorg.note.notPlaced': '{n} point(s) not yet placed on the plan stay in their circuit.',
    'reorg.note.survey': '{n} circuit(s) of a surveyed existing part are not changed.',
    'reorg.note.complex': '{n} circuit(s) with several cables or junction boxes are not changed.',
    'reorg.note.unitDrop': '{name}: even alone on its circuit, this point exceeds the voltage drop limit (a larger cross-section is needed).',
    'reorg.note.manualLength': 'Manually entered length to review: {names}.',
    'reorg.note.removed': 'Breakers removed (nothing left to supply): {names}.',
    'reorg.note.newRcd': '{n} new 30 mA type A RCD(s) (RGIE 4.2.4.3 b): rated current and poles to complete.',
    'reorg.reserve': 'Free places to keep per 30 mA (out of 8), for future changes',
    'reorg.reserveHelp': 'User choice, not an RGIE requirement: 30 mA devices are added if needed, only if the enclosure has room.',
    'reorg.note.rcdAdded': '{n} 30 mA RCD(s) added (reserve kept, and three phases used on a three-phase supply); circuits move to them.',
    'reorg.note.rcdUnchecked': '{n} 30 mA RCD(s) added; the enclosure size is not filled in (Board tab): room was not checked.',
    'reorg.note.rcdNoRoom': '{n} more 30 mA RCD(s) would help, but the enclosure ({rows} row(s) of {perRow} modules) has no room: enlarge it in the Board tab if possible.',
    'reorg.note.phaseUnknown': '{n} circuit(s) without a known power spread by count over the phases (no power is assumed).',
    'reorg.nothing': 'Nothing to change: the current split is already the proposed one.',
    'reorg.apply': 'Apply',
    'reorg.placeFirst': 'Place the board at its spot on the plan first, inside the building (the “to place” column left of the plan does not count): routes, lengths and voltage drops start from it. Reorganising will then be possible.',
  },
  de: {
    'reorg.button': 'Stromkreise neu ordnen…',
    'reorg.short': 'Neu ordnen',
    'reorg.title': 'Stromkreise nach dem Plan neu ordnen',
    'reorg.intro':
      'Vorschlag zur Aufteilung der auf dem Plan platzierten Beleuchtungs- und Steckdosenstromkreise: kürzester Weg vom Verteiler, höchstens 8 Punkte je Steckdosenstromkreis (A.O.E.A. 5.3.5.2 b), Spannungsfall unter der Grenze der Prüfung, 30 mA (A.O.E.A. 4.2.4.3 b) und bei Drehstrom ausgeglichene Phasen. Zu prüfen: die A.O.E.A.-Prüfung läuft danach erneut.',
    'reorg.board': 'Verteiler',
    'reorg.lightingDrop': 'Auch den Spannungsfall der Beleuchtung begrenzen (3 %, beim Nennstrom berechnet): mehr Stromkreise',
    'reorg.before': 'Vorher',
    'reorg.after': 'Nachher',
    'reorg.sum.circuits': 'Stromkreise',
    'reorg.sum.length': 'Geschätztes Kabel (m)',
    'reorg.sum.overDrop': 'Über der Spannungsfallgrenze',
    'reorg.sum.imbalance': 'Phasenunsymmetrie (bekannte Leistungen)',
    'reorg.col.circuit': 'Stromkreis',
    'reorg.col.points': 'Punkte',
    'reorg.col.length': 'L (m)',
    'reorg.col.drop': 'ΔU %',
    'reorg.col.phase': 'Phase',
    'reorg.status.kept': 'unverändert',
    'reorg.status.changed': 'geändert',
    'reorg.status.new': 'neu',
    'reorg.status.moved': 'verlegt: anderer 30 mA oder andere Phase',
    'reorg.sum.rcds30': '30-mA-FI-Schalter',
    'reorg.note.noBoard': 'Der Verteiler ist nicht auf dem Plan platziert: die Wege beginnen am ersten Punkt, Längen und Spannungsfälle sind unterschätzt. Platzieren Sie den Verteiler auf dem Plan für einen genauen Vorschlag.',
    'reorg.note.notPlaced': '{n} noch nicht auf dem Plan platzierte(r) Punkt(e) bleibt/bleiben in seinem Stromkreis.',
    'reorg.note.survey': '{n} Stromkreis(e) eines aufgenommenen bestehenden Teils werden nicht geändert.',
    'reorg.note.complex': '{n} Stromkreis(e) mit mehreren Kabeln oder Abzweigdosen werden nicht geändert.',
    'reorg.note.unitDrop': '{name}: selbst allein im Stromkreis überschreitet dieser Punkt die Spannungsfallgrenze (größerer Querschnitt nötig).',
    'reorg.note.manualLength': 'Von Hand eingegebene Länge zu prüfen: {names}.',
    'reorg.note.removed': 'Entfernte Leitungsschutzschalter (nichts mehr zu versorgen): {names}.',
    'reorg.note.newRcd': '{n} neue(r) Fehlerstromschutzschalter 30 mA Typ A (A.O.E.A. 4.2.4.3 b): Nennstrom und Pole zu ergänzen.',
    'reorg.reserve': 'Freie Plätze je 30 mA (von 8) für spätere Erweiterungen',
    'reorg.reserveHelp': 'Wahl des Benutzers, keine Anforderung der A.O.E.A.: Bei Bedarf werden 30-mA-Schalter hinzugefügt, nur wenn der Verteiler Platz hat.',
    'reorg.note.rcdAdded': '{n} 30-mA-FI-Schalter hinzugefügt (Reserve gewahrt, bei Drehstrom drei Phasen belegt); Stromkreise werden dorthin verlegt.',
    'reorg.note.rcdUnchecked': '{n} 30-mA-FI-Schalter hinzugefügt; die Größe des Verteilers ist nicht angegeben (Reiter Verteiler): der Platz wurde nicht geprüft.',
    'reorg.note.rcdNoRoom': '{n} weitere(r) 30-mA-FI-Schalter wäre(n) sinnvoll, aber der Verteiler ({rows} Reihe(n) zu {perRow} Modulen) hat keinen Platz: vergrößern Sie ihn im Reiter Verteiler, wenn möglich.',
    'reorg.note.phaseUnknown': '{n} Stromkreis(e) ohne bekannte Leistung nach Anzahl auf die Phasen verteilt (es wird keine Leistung angenommen).',
    'reorg.nothing': 'Nichts zu ändern: die jetzige Aufteilung ist bereits die vorgeschlagene.',
    'reorg.apply': 'Anwenden',
    'reorg.placeFirst': 'Platzieren Sie zuerst den Verteiler an seinem Ort auf dem Plan, im Gebäude (die Spalte „zu platzieren“ links vom Plan zählt nicht): Wege, Längen und Spannungsfälle gehen von ihm aus. Danach ist die Neuordnung möglich.',
  },
});

export function ReorganizeDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useModalDialog(onClose);
  const t = useStore((s) => s.t);
  const lang = useStore((s) => s.lang);
  const project = useStore((s) => s.project);
  const { labelFn } = useDerived();
  const boards = realBoards(project);
  const [boardId, setBoardId] = useState(boards[0]?.id ?? '');
  const [lightingDrop, setLightingDrop] = useState(false);
  const [reserve, setReserve] = useState(1);
  // Sans tableau posé sur le plan, les trajets n'auraient pas de départ : la réorganisation attend qu'il le soit
  const placed = !!boardOnPlan(project, boardId);
  const r = useMemo(() => (placed ? reorganize(project, boardId, t, { lightingDrop, reserve }) : null), [placed, project, boardId, t, lightingDrop, reserve]);
  const three = /^\s*3/.test(String(project.meta.supply ?? ''));
  const f = (v: number | undefined, d = 1) => (v === undefined ? '—' : fmtNum(roundTo(v, d), lang));

  const noteText = (n: ReorgNote) => {
    switch (n.code) {
      case 'noBoard':
        return t('reorg.note.noBoard');
      case 'unitDrop':
        return t('reorg.note.unitDrop', { name: n.name });
      case 'manualLength':
      case 'removed':
        return t('reorg.note.' + n.code, { names: n.names.join(', ') });
      case 'rcdNoRoom':
        return t('reorg.note.rcdNoRoom', { n: n.count, rows: n.rows ?? '?', perRow: n.perRow ?? '?' });
      default:
        return t('reorg.note.' + n.code, { n: n.count });
    }
  };
  const row = (res: ReorgResult, key: string, pick: (s: ReorgSummary) => string) => (
    <tr>
      <th scope="row">{t(key)}</th>
      <td>{pick(res.before)}</td>
      <td>{pick(res.after)}</td>
    </tr>
  );
  const placeBoard = () => {
    onClose();
    useStore.getState().setView('plan');
    useStore.getState().startPlacing(boardId);
  };
  const apply = () => {
    useStore.getState().applyProject((p) => reorganize(p, boardId, t, { lightingDrop, reserve }).project);
    onClose();
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal reorg-dialog" role="dialog" aria-modal="true" ref={dialogRef} aria-label={t('reorg.title')}>
        <h2>{t('reorg.title')}</h2>
        <p className="small muted">{t('reorg.intro')}</p>
        {boards.length > 1 && (
          <label className="field">
            <span>{t('reorg.board')}</span>
            <select value={boardId} onChange={(e) => setBoardId(e.target.value)}>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {labelFn.title(b)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!r && (
          <>
            <p className="warn-text">{t('reorg.placeFirst')}</p>
            <div className="row end">
              <button onClick={onClose}>{t('action.cancel')}</button>
              <button className="primary" onClick={placeBoard} autoFocus>
                {t('action.placeOnPlan')}
              </button>
            </div>
          </>
        )}
        {r && (
          <>
            <label className="check">
              <input type="checkbox" checked={lightingDrop} onChange={(e) => setLightingDrop(e.target.checked)} /> {t('reorg.lightingDrop')}
            </label>
            <label className="field">
              <span>{t('reorg.reserve')}</span>
              <select value={reserve} onChange={(e) => setReserve(Number(e.target.value))}>
                {[0, 1, 2].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <p className="small muted">{t('reorg.reserveHelp')}</p>
            <table className="bom-table reorg-sum">
              <thead>
                <tr>
                  <th />
                  <th scope="col">{t('reorg.before')}</th>
                  <th scope="col">{t('reorg.after')}</th>
                </tr>
              </thead>
              <tbody>
                {row(r, 'reorg.sum.circuits', (s) => String(s.circuits))}
                {row(r, 'reorg.sum.length', (s) => f(s.lengthM, 0))}
                {row(r, 'reorg.sum.overDrop', (s) => String(s.overDrop))}
                {row(r, 'reorg.sum.rcds30', (s) => String(s.rcds30))}
                {three && row(r, 'reorg.sum.imbalance', (s) => (s.imbalancePct === undefined ? '—' : f(s.imbalancePct) + ' %'))}
              </tbody>
            </table>
            {r.changed ? (
              <table className="bom-table reorg-list">
                <thead>
                  <tr>
                    <th scope="col">{t('reorg.col.circuit')}</th>
                    <th scope="col">{t('reorg.col.points')}</th>
                    <th scope="col">{t('reorg.col.length')}</th>
                    <th scope="col">{t('reorg.col.drop')}</th>
                    {three && <th scope="col">{t('reorg.col.phase')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {r.circuits.map((c) => (
                    <tr key={c.id} className={'reorg-' + c.status}>
                      <td>
                        {c.name} <span className="muted small">({t('reorg.status.' + c.status)})</span>
                      </td>
                      <td>{c.points}</td>
                      <td>{f(c.length, 0)}</td>
                      <td className={c.drop !== undefined && c.dropLimit !== undefined && c.drop > c.dropLimit ? 'warn-text' : undefined}>{f(c.drop, 2)}</td>
                      {three && <td>{c.phase ?? '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>{t('reorg.nothing')}</p>
            )}
            {r.notes.map((n, i) => (
              <p key={i} className={n.code === 'noBoard' ? 'small warn-text' : 'small muted'}>
                {noteText(n)}
              </p>
            ))}
            <div className="row end">
              <button onClick={onClose}>{t('action.cancel')}</button>
              <button className="primary" disabled={!r.changed} onClick={apply} autoFocus>
                {t('reorg.apply')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
