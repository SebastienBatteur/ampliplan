import { useState } from 'react';
import { useStore } from '../store';
import type { ElNode } from '../model/types';
import { useDerived } from './derived';
import { isSurveyPart } from '../rules';
import { equipRoomShape, kitForRoom, pointsInRoom, ROOM_FURNITURE, type RoomInput } from '../plan/roomKit';
import { applyWiring, boardCircuits, itemInfo, planWiring, proposeWiring, realBoards, type Target, type WireWarning } from '../plan/roomWiring';

/**
 * « Équiper la pièce » : sous une pièce (ou un nom de pièce) sélectionnée sur le plan, l'équipement habituel de ce type
 * de pièce (à cocher), le mobilier type, et pour chaque élément le circuit proposé (existant, nouveau ou non raccordé),
 * à relire et changer avant d'ajouter. Tout est ajouté en une seule étape d'annulation.
 */
export function RoomEquip({ room }: { room: RoomInput | null }) {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const pageIndex = useStore((s) => Math.min(s.pageIndex, s.project.plan.pages.length - 1));
  const { numbering } = useDerived();
  const [off, setOff] = useState<string[]>([]);
  const [furn, setFurn] = useState(true);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [over, setOver] = useState<Record<string, Target>>({});
  const [done, setDone] = useState<string | null>(null);
  if (!room) return <p className="muted small">{t('kit.unknown')}</p>;

  const kit = kitForRoom(room.type, room.polygon);
  const hasFurniture = !!ROOM_FURNITURE[room.type];
  const items = kit.map((k) => k.key).filter((k) => !off.includes(k));
  const boards = realBoards(project);
  const board = boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const existing = project.meta.installationKind === 'existing';
  const page = project.plan.pages[pageIndex];
  const ctx = { name: room.name, wet: room.wetRoom === 'yes' || (room.wetRoom === undefined && room.type === 'bathroom'), existing, page, polygon: room.polygon };
  const opts = { items, furniture: hasFurniture && furn, survey: isSurveyPart(project, []) };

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
      const r = equipRoomShape(p, pageIndex, room, opts);
      const pl = planWiring(r.project, board?.id ?? null, r.added, targets, ctx, t);
      // Points raccordés : les éléments déplacés et tout ce qu'ils commandent ou alimentent (luminaire, appareil)
      const count = (xs: ElNode[]): number => xs.reduce((s, x) => s + 1 + count(x.children), 0);
      const connected = count([...pl.moves.flatMap((m) => m.nodes), ...pl.newCircuits.flatMap((c) => c.nodes)]);
      summary = t('wire.done', { points: r.points, connected, circuits: pl.newCircuits.length, names: pl.newCircuits.map((c) => c.name).join(', ') || '—' });
      return applyWiring(r.project, pl);
    });
    setDone(summary);
    setOver({});
  };

  return (
    <div className="room-equip">
      <strong>{t('kit.title', { room: t('kit.room.' + room.type) })}</strong>
      {kit.map((it) => (
        <label key={it.key} className="check">
          <input type="checkbox" checked={!off.includes(it.key)} onChange={(e) => setOff((o) => (e.target.checked ? o.filter((k) => k !== it.key) : [...o, it.key]))} />
          {it.qty > 1 ? `${it.qty} × ` : ''}
          {itemName(it.key)}
        </label>
      ))}
      {hasFurniture && (
        <label className="check">
          <input type="checkbox" checked={furn} onChange={(e) => setFurn(e.target.checked)} />
          {t('kit.furniture')}
        </label>
      )}
      {already > 0 && <p className="warn-text small">{t('kit.existing', { n: already })}</p>}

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
      <button className="primary" disabled={!dry.added.length && !(hasFurniture && furn)} onClick={apply}>
        {t('kit.apply')}
      </button>
      {done && <p className="small">{done}</p>}
      <p className="muted small">{t('kit.help')}</p>
    </div>
  );
}
