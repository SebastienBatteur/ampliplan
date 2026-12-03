import { useState } from 'react';
import { useStore } from '../store';
import type { ElNode } from '../model/types';
import { useDerived } from './derived';
import { isSurveyPart } from '../rules';
import { equipRoomShape, kitForRoom, pointsInRoom, ROOM_FURNITURE, type RoomInput } from '../plan/roomKit';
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
  const project = useStore((s) => s.project);
  const pageIndex = useStore((s) => Math.min(s.pageIndex, s.project.plan.pages.length - 1));
  const { numbering } = useDerived();
  // Cases changées par rapport à l'état de référence (équipement présent, ou tout coché pour une pièce non équipée)
  const [flip, setFlip] = useState<string[]>([]);
  const [furnFlip, setFurnFlip] = useState(false);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [over, setOver] = useState<Record<string, Target>>({});
  const [done, setDone] = useState<string | null>(null);
  if (!room) return <p className="muted small">{t('kit.unknown')}</p>;

  const kit = kitForRoom(room.type, room.polygon);
  const hasFurniture = !!ROOM_FURNITURE[room.type];
  const eq = room.equipment;
  const equipped = !!eq;
  const live = liveKeys(project, eq);
  const liveF = liveFurniture(project, pageIndex, eq);
  // Lignes : l'équipement type, plus ce qui a été ajouté et n'en fait plus partie (type de pièce changé)
  const rows = [
    ...kit.map((k) => ({ key: k.key, qty: k.qty, inKit: true })),
    ...[...live].filter((k) => !kit.some((x) => x.key === k)).map((key) => ({ key, qty: 1, inKit: false })),
  ];
  const checked = (key: string) => (equipped ? live.has(key) : true) !== flip.includes(key);
  const toAdd = kit.map((k) => k.key).filter((k) => checked(k) && !live.has(k));
  const toRemove = new Set([...live].filter((k) => !checked(k)));
  const wantFurn = hasFurniture && (equipped ? liveF : true) !== furnFlip;
  const furnAdd = wantFurn && !liveF;
  const furnRemove = equipped && !wantFurn && liveF;
  const changed = toAdd.length > 0 || toRemove.size > 0 || furnAdd || furnRemove;
  const items = toAdd;
  const boards = realBoards(project);
  const board = boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const existing = project.meta.installationKind === 'existing';
  const page = project.plan.pages[pageIndex];
  const ctx = { name: room.name, wet: room.wetRoom === 'yes' || (room.wetRoom === undefined && room.type === 'bathroom'), existing, page, polygon: room.polygon };
  const opts = { items, furniture: furnAdd, survey: isSurveyPart(project, []) };

  // Essai à blanc : les éléments qui seraient ajoutés, la proposition de raccordement et ses conséquences
  const dry = equipRoomShape(project, pageIndex, room, opts);
  const proposed = proposeWiring(dry.project, board?.id ?? null, dry.added, ctx);
  const targets: Record<string, Target> = Object.fromEntries(dry.added.map((a) => [a.key, over[a.key] ?? proposed[a.key]]));
  const plan = planWiring(dry.project, board?.id ?? null, dry.added, targets, ctx, t);
  const circuits = board ? boardCircuits(dry.project, board.id) : [];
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
      default:
        return t('wire.warn.loose', { n: w.count });
    }
  };
  const already = pointsInRoom(project, room.name);

  const apply = () => {
    let summary = '';
    useStore.getState().applyProject((p) => {
      let cur = p;
      let equipment = eq;
      const placed = cur.plan.pages[pageIndex]?.rooms?.find((x) => x.id === room.id);
      // Décoché : retiré s'il est encore dans la pièce
      if (placed && (toRemove.size || furnRemove)) {
        const r = removeEquipment(cur, pageIndex, placed, toRemove, furnRemove);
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
        cur = applyWiring(r.project, pl);
        if (placed) equipment = recordEquipment(equipment, before, cur, pageIndex, r.added);
      }
      // La pièce retient ce qu'elle a reçu
      if (placed && equipment) {
        const eqv = equipment;
        cur = { ...cur, plan: { ...cur.plan, pages: cur.plan.pages.map((pg, i) => (i === pageIndex ? { ...pg, rooms: (pg.rooms ?? []).map((x) => (x.id === room.id ? { ...x, equipment: eqv } : x)) } : pg)) } };
      }
      return cur;
    });
    setDone(summary);
    setOver({});
    setFlip([]);
    setFurnFlip(false);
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
          {itemName(it.key)}
          {live.has(it.key) && <span className="muted small"> · {t('kit.added')}</span>}
        </label>
      ))}
      {hasFurniture && (
        <label className="check">
          <input type="checkbox" checked={wantFurn} onChange={() => setFurnFlip((f) => !f)} />
          {t('kit.furniture')}
          {liveF && <span className="muted small"> · {t('kit.added')}</span>}
        </label>
      )}
      {!equipped && already > 0 && <p className="warn-text small">{t('kit.existing', { n: already })}</p>}
      {toRemove.size > 0 && <p className="muted small">{t('kit.willRemove', { n: toRemove.size })}</p>}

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
                <li key={l.id} className={l.max !== undefined && l.after > l.max ? 'warn-text' : undefined}>
                  {l.isNew ? t('wire.newNamed', { name: l.name }) : circuitName(l.id)} : {l.isNew ? '' : `${l.before} → `}
                  {l.after}
                  {l.max !== undefined ? ` / ${l.max}` : ''} {t('wire.points')}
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
