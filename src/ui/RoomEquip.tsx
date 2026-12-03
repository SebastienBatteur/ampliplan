import { useState } from 'react';
import { useStore } from '../store';
import type { ElNode } from '../model/types';
import { useDerived } from './derived';
import { fmtNum } from './labels';
import { roundTo } from '../calc/electrical';
import { estimateCableLengths } from '../calc/cableLength';
import { isSurveyPart } from '../rules';
import { alreadyPresent, equipRoomShape, kitForRoom, pointsInRoom, ROOM_FURNITURE, type RoomInput } from '../plan/roomKit';
import { FURNITURE, type FurnitureKind } from '../plan/furniture';
import { applyWiring, boardCircuits, itemInfo, planWiring, proposeWiring, realBoards, type Target, type WireWarning } from '../plan/roomWiring';
import { liveFurniture, liveKeys, recordEquipment, removeEquipment, snapshotIds } from '../plan/roomEquipment';

/**
 * « Équiper la pièce » : sous une pièce (ou un nom de pièce) sélectionnée sur le plan, l'équipement habituel de ce type
 * de pièce (à cocher), le mobilier type, et pour chaque élément le circuit proposé (existant, nouveau ou non raccordé),
 * à relire et changer avant d'ajouter. Tout est ajouté en une seule étape d'annulation.
 *
 * Pièce définie sur le plan et déjà équipée : les cases montrent ce qu'elle a reçu ; « Enregistrer » (grisé tant que
 * rien n'a changé) ajoute ce qu'on coche et retire ce qu'on décoche, s'il est encore dans la pièce.
 */
export function RoomEquip({ room }: { room: RoomInput | null }) {
  const t = useStore((s) => s.t);
  const lang = useStore((s) => s.lang);
  const project = useStore((s) => s.project);
  const pageIndex = useStore((s) => Math.min(s.pageIndex, s.project.plan.pages.length - 1));
  const { numbering } = useDerived();
  // Cases changées par rapport à l'état de référence (équipement présent, ou tout coché pour une pièce non équipée)
  const [flip, setFlip] = useState<string[]>([]);
  const [furnFlip, setFurnFlip] = useState(false);
  // Meubles de la liste : décochés (par rapport au choix d'office) et ajoutés en plus
  const [furnOff, setFurnOff] = useState<string[]>([]);
  const [furnExtra, setFurnExtra] = useState<FurnitureKind[]>([]);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [over, setOver] = useState<Record<string, Target>>({});
  const [done, setDone] = useState<string | null>(null);
  if (!room) return <p className="muted small">{t('kit.unknown')}</p>;

  const kit = kitForRoom(room.type, room.polygon, project.plan.pages[pageIndex]);
  const hasFurniture = !!ROOM_FURNITURE[room.type];
  const eq = room.equipment;
  const equipped = !!eq;
  const live = liveKeys(project, eq);
  const liveF = liveFurniture(project, pageIndex, eq);
  // Lignes : l'équipement type, plus ce qui a été ajouté et n'en fait plus partie (type de pièce changé)
  const rows = [
    ...kit.map((k) => ({ key: k.key, qty: k.qty, inKit: true, label: k.label })),
    ...[...live].filter((k) => !kit.some((x) => x.key === k)).map((key) => ({ key, qty: 1, inKit: false, label: undefined })),
  ];
  // Appareils habituellement uniques (lave-linge, séchoir…) déjà présents ailleurs : décochés d'office
  const taken = alreadyPresent(project, kit);
  const checked = (key: string) => (equipped ? live.has(key) : !taken.items.has(key)) !== flip.includes(key);
  const toAdd = kit.map((k) => k.key).filter((k) => checked(k) && !live.has(k));
  const toRemove = new Set([...live].filter((k) => !checked(k)));
  // Meubles : case montrée tant qu'il y en a d'ajoutés, même si le nouveau type de pièce n'en propose pas ; ils ne
  // partent que si l'on décoche la case
  const showFurn = hasFurniture || liveF;
  const wantFurn = showFurn && (equipped ? liveF : true) !== furnFlip;
  const furnDefault = [...new Set(ROOM_FURNITURE[room.type] ?? [])];
  const furnList = [...furnDefault, ...furnExtra.filter((k) => !furnDefault.includes(k))];
  const furnOn = (k: FurnitureKind) => (taken.furniture.has(k) && furnDefault.includes(k)) === furnOff.includes(k);
  const furnKinds = furnList.filter(furnOn);
  const furnAdd = wantFurn && !liveF && (hasFurniture || furnExtra.length > 0) && furnKinds.length > 0;
  const furnRemove = equipped && !wantFurn && liveF;
  const changed = toAdd.length > 0 || toRemove.size > 0 || furnAdd || furnRemove;
  const items = toAdd;
  // Ce qui est décoché est retiré d'abord : aperçu et enregistrement partent du même état (un circuit créé devenu vide
  // n'est plus proposé)
  const placed = project.plan.pages[pageIndex]?.rooms?.find((x) => x.id === room.id);
  const base = placed && (toRemove.size || furnRemove) ? removeEquipment(project, pageIndex, placed, toRemove, furnRemove).project : project;
  const boards = realBoards(base);
  const board = boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const existing = project.meta.installationKind === 'existing';
  const page = base.plan.pages[pageIndex];
  const ctx = { name: room.name, wet: room.wetRoom === 'yes' || (room.wetRoom === undefined && room.type === 'bathroom'), existing, page, polygon: room.polygon };
  const opts = { items, furniture: furnAdd, furnitureKinds: furnKinds, survey: isSurveyPart(project, []) };

  // Essai à blanc : les éléments qui seraient ajoutés, la proposition de raccordement et ses conséquences
  const dry = equipRoomShape(base, pageIndex, room, opts);
  const proposed = proposeWiring(dry.project, board?.id ?? null, dry.added, ctx);
  const circuits = board ? boardCircuits(dry.project, board.id) : [];
  // Choix fait avant un changement qui a retiré son circuit : on revient à la proposition
  const valid = (tg: Target | undefined): tg is Target => tg === 'new' || tg === 'loose' || (!!tg && circuits.some((c) => `c:${c.id}` === tg));
  const targets: Record<string, Target> = Object.fromEntries(dry.added.map((a) => [a.key, valid(over[a.key]) ? over[a.key] : proposed[a.key]]));
  const plan = planWiring(dry.project, board?.id ?? null, dry.added, targets, ctx, t);
  const circuitName = (id: string) => {
    const c = circuits.find((x) => x.id === id);
    return [numbering.get(id), c?.name || t('wire.unnamed')].filter(Boolean).join(' ');
  };
  const itemName = (key: string) => t('kit.item.' + key);
  const warnText = (w: WireWarning) => {
    switch (w.code) {
      case 'socketMax':
        return t('wire.warn.socketMax', { circuit: circuitName(w.circuit), n: w.count });
      case 'dedicated':
        return t('wire.warn.dedicated', { item: itemName(w.item), circuit: circuitName(w.circuit) });
      case 'rcd30':
        return t('wire.warn.rcd30', { item: itemName(w.item), circuit: circuitName(w.circuit) });
      case 'intoDedicated':
        return t('wire.warn.intoDedicated', { item: itemName(w.item), circuit: circuitName(w.circuit) });
      case 'rcd30Max':
        return t('wire.warn.rcd30Max', { n: w.count });
      case 'newRcd':
        return t('wire.warn.newRcd', { n: w.count });
      case 'vdrop':
        return t('wire.warn.vdrop', { circuit: w.isNew ? w.name : circuitName(w.id), pct: fmtPct(w.pct), limit: fmtPct(w.limit) });
      default:
        return t('wire.warn.loose', { n: w.count });
    }
  };
  const fmtPct = (v: number) => fmtNum(roundTo(v, 2), lang);
  const already = pointsInRoom(project, room.name);

  const apply = () => {
    let summary = '';
    useStore.getState().applyProject((p) => {
      let cur = p;
      let equipment = eq;
      const here = cur.plan.pages[pageIndex]?.rooms?.find((x) => x.id === room.id);
      // Décoché : retiré s'il est encore dans la pièce
      if (here && (toRemove.size || furnRemove)) {
        const r = removeEquipment(cur, pageIndex, here, toRemove, furnRemove);
        cur = r.project;
        equipment = r.equipment;
        summary = t('kit.saved');
      }
      if (toAdd.length || furnAdd) {
        const before = snapshotIds(cur, pageIndex);
        const r = equipRoomShape(cur, pageIndex, room, opts);
        const pl = planWiring(r.project, board?.id ?? null, r.added, targets, ctx, t);
        // Points raccordés : les éléments déplacés et tout ce qu'ils commandent ou alimentent (luminaire, appareil)
        const count = (xs: ElNode[]): number => xs.reduce((s, x) => s + 1 + count(x.children), 0);
        const connected = count([...pl.moves.flatMap((m) => m.nodes), ...pl.newCircuits.flatMap((c) => c.nodes)]);
        summary = t('wire.done', { points: r.points, connected, circuits: pl.newCircuits.length, names: pl.newCircuits.map((c) => c.name).join(', ') || '—' });
        // Longueurs des nouveaux câbles estimées d'après le plan (les longueurs saisies ne changent pas)
        cur = estimateCableLengths(applyWiring(r.project, pl)).project;
        if (here) equipment = recordEquipment(equipment, before, cur, pageIndex, r.added);
      }
      // La pièce retient ce qu'elle a reçu
      if (here && equipment) {
        const eqv = equipment;
        cur = { ...cur, plan: { ...cur.plan, pages: cur.plan.pages.map((pg, i) => (i === pageIndex ? { ...pg, rooms: (pg.rooms ?? []).map((x) => (x.id === room.id ? { ...x, equipment: eqv } : x)) } : pg)) } };
      }
      return cur;
    });
    setDone(summary);
    setOver({});
    setFlip([]);
    setFurnFlip(false);
    setFurnOff([]);
    setFurnExtra([]);
  };

  return (
    <div className="room-equip">
      <strong>{t('kit.title', { room: t('kit.room.' + room.type) })}</strong>
      {rows.map((it) => (
        <label key={it.key} className="check">
          <input
            type="checkbox"
            checked={checked(it.key)}
            disabled={!it.inKit && !live.has(it.key)}
            onChange={() => setFlip((o) => (o.includes(it.key) ? o.filter((k) => k !== it.key) : [...o, it.key]))}
          />
          {it.qty > 1 ? `${it.qty} × ` : ''}
          {it.label ? t(it.label.key, it.label.params) : itemName(it.key)}
          {live.has(it.key) && <span className="muted small"> · {t('kit.added')}</span>}
        </label>
      ))}
      {showFurn && (
        <label className="check">
          <input type="checkbox" checked={wantFurn} onChange={() => setFurnFlip((f) => !f)} />
          {t('kit.furniture')}
          {liveF && <span className="muted small"> · {t('kit.added')}</span>}
        </label>
      )}
      {/* Meubles qui seront ajoutés : à retirer ou compléter avant d'ajouter */}
      {showFurn && wantFurn && !liveF && (
        <details className="room-furn">
          <summary>{t('kit.furnList', { n: furnKinds.length })}</summary>
          {furnList.map((k) => (
            <label key={k} className="check">
              <input type="checkbox" checked={furnOn(k)} onChange={() => setFurnOff((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]))} />
              {t('furniture.' + k)}
            </label>
          ))}
          <select
            value=""
            onChange={(e) => {
              const k = e.target.value as FurnitureKind;
              if (k) setFurnExtra((x) => (x.includes(k) ? x : [...x, k]));
            }}
          >
            <option value="">{t('kit.furnMore')}</option>
            {(Object.keys(FURNITURE) as FurnitureKind[])
              .filter((k) => !furnList.includes(k))
              .map((k) => (
                <option key={k} value={k}>
                  {t('furniture.' + k)}
                </option>
              ))}
          </select>
        </details>
      )}
      {!equipped && already > 0 && <p className="warn-text small">{t('kit.existing', { n: already })}</p>}
      {toRemove.size + (furnRemove ? 1 : 0) > 0 && <p className="muted small">{t('kit.willRemove', { n: toRemove.size + (furnRemove ? 1 : 0) })}</p>}

      {dry.added.length > 0 && (
        <div className="room-wiring">
          <strong>{t('wire.title')}</strong>
          {!board && <p className="muted small">{t('wire.noBoard')}</p>}
          {boards.length > 1 && (
            <label className="field">
              <span>{t('wire.board')}</span>
              <select
                value={board?.id ?? ''}
                onChange={(e) => {
                  setBoardId(e.target.value);
                  setOver({});
                }}
              >
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {[numbering.get(b.id), String(b.props.name ?? '')].filter(Boolean).join(' ') || t('kind.board')}
                  </option>
                ))}
              </select>
            </label>
          )}
          {existing && <p className="muted small">{t('wire.existing')}</p>}
          {board &&
            dry.added.map((a) => {
              const info = itemInfo(a);
              return (
                <label key={a.key} className="field">
                  <span>{itemName(a.key)}</span>
                  {info.category === 'none' ? (
                    <span className="muted small">{t('wire.notPower')}</span>
                  ) : (
                    <select value={targets[a.key]} onChange={(e) => setOver((o) => ({ ...o, [a.key]: e.target.value as Target }))}>
                      <option value="new">{t(info.category === 'dedicated' ? 'wire.newDedicated' : 'wire.new')}</option>
                      {circuits.map((c) => (
                        <option key={c.id} value={`c:${c.id}`}>
                          {circuitName(c.id)}
                        </option>
                      ))}
                      <option value="loose">{t('wire.loose')}</option>
                    </select>
                  )}
                </label>
              );
            })}
          {plan.loads.length > 0 && (
            <ul className="wire-loads small">
              {plan.loads.map((l) => (
                <li key={l.id} className={(l.max !== undefined && l.after > l.max) || (l.drop ?? 0) > (l.dropLimit ?? Infinity) ? 'warn-text' : undefined}>
                  {l.isNew ? t('wire.newNamed', { name: l.name }) : l.reused ? t('wire.reused', { name: l.name }) : circuitName(l.id)} : {l.isNew || l.reused ? '' : `${l.before} → `}
                  {l.after}
                  {l.max !== undefined ? ` / ${l.max}` : ''} {t('wire.points')}
                  {l.drop !== undefined && l.dropLimit !== undefined ? ' · ' + t('wire.drop', { pct: fmtPct(l.drop), limit: fmtPct(l.dropLimit) }) : ''}
                </li>
              ))}
            </ul>
          )}
          {plan.warnings.map((w, i) => (
            <p key={i} className={w.code === 'loose' || w.code === 'newRcd' ? 'muted small' : 'warn-text small'}>
              {warnText(w)}
            </p>
          ))}
        </div>
      )}
      <button className="primary" disabled={!changed} onClick={apply}>
        {t(equipped ? 'kit.save' : 'kit.apply')}
      </button>
      {done && <p className="small">{done}</p>}
      <p className="muted small">{t('kit.help')}</p>
    </div>
  );
}
