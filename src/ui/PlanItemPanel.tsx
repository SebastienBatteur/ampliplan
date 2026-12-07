import { ArrowDownUp, ArrowLeftRight, RotateCcw, RotateCw } from 'lucide-react';
import { NumberField } from './NumberField';
import { useStore } from '../store';
import type { PlanPage } from '../model/types';
import { dist, setOpeningWidth, setWallLength } from '../plan/geometry';
import type { PlanSel } from './PlanView';
import { FURNITURE, type FurnitureKind } from '../plan/furniture';
import { DEFAULT_CEILING_MM } from '../plan/bathVolumes';
import { RoomEquip } from './RoomEquip';
import { labelRoom, ROOM_TYPE_LIST } from '../plan/roomKit';
import { detectRoom, interiorPoint, polygonArea } from '../plan/roomZone';
import type { Room, RoomType } from '../model/types';
import { askConfirm, showMessage } from './appDialog';

const OPENING_KINDS = ['door', 'doubleDoor', 'frenchDoor', 'slidingDoor', 'window', 'garageDoor', 'stairs'] as const;

/** Propriétés de l'élément de plan sélectionné (mur, ouverture, texte, fond). Valeurs en cm pour la saisie. */
export function PlanItemPanel({ page, sel, onDelete }: { page: PlanPage; sel: NonNullable<PlanSel>; onDelete: () => void }) {
  const t = useStore((s) => s.t);
  const editPage = useStore((s) => s.editPage);
  const cm = (mm: number) => Math.round(mm / 10);

  let body: JSX.Element;
  if (sel.type === 'wall') {
    const w = page.walls[sel.index];
    if (!w) return null;
    body = (
      <>
        <strong>{t('plan.item.wall')}</strong>
        <label className="field">
          <span>{t('plan.item.length')}</span>
          <NumberField min={10} step="any" value={Number(cm(dist(w.a, w.b)))} onCommit={(n) => editPage((pg) => setWallLength(pg, sel.index, n * 10))} />
        </label>
        <label className="field">
          <span>{t('plan.item.thickness')}</span>
          <NumberField
            min={3}
            max={80}
            value={Number(cm(w.thickness))}
            onCommit={(n) => editPage((pg) => ({ ...pg, walls: pg.walls.map((x, i) => (i === sel.index ? { ...x, thickness: n * 10 } : x)) }))}
          />
        </label>
        <p className="muted small">{t('plan.item.wallHelp')}</p>
      </>
    );
  } else if (sel.type === 'opening') {
    const o = page.openings[sel.index];
    if (!o) return null;
    const door = o.kind === 'door' || o.kind === 'doubleDoor' || o.kind === 'frenchDoor';
    body = (
      <>
        <strong>{t('plan.item.opening')}</strong>
        <label className="field">
          <span>{t('plan.item.kind')}</span>
          <select
            value={o.kind}
            onChange={(e) =>
              editPage((pg) => ({ ...pg, openings: pg.openings.map((x, i) => (i === sel.index ? { ...x, kind: e.target.value as typeof o.kind } : x)) }))
            }
          >
            {OPENING_KINDS.map((k) => (
              <option key={k} value={k}>
                {t('plan.opening.' + k)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('plan.item.width')}</span>
          <NumberField min={20} value={Number(cm(dist(o.a, o.b)))} onCommit={(n) => editPage((pg) => setOpeningWidth(pg, sel.index, n * 10))} />
        </label>
        {(door || o.kind === 'slidingDoor') && (
          <div className="row">
            <button
              title={t('plan.flipSideHelp')}
              onClick={() =>
                editPage((pg) => ({ ...pg, openings: pg.openings.map((x, i) => (i === sel.index ? { ...x, hinge: x.hinge === 'right' ? 'left' : 'right' } : x)) }))
              }
            >
              <ArrowDownUp /> {t(o.kind === 'slidingDoor' ? 'plan.flipSideSliding' : 'plan.flipSide')}
            </button>
            {o.kind === 'slidingDoor' && (
              <button
                title={t('plan.flipSlideHelp')}
                onClick={() => editPage((pg) => ({ ...pg, openings: pg.openings.map((x, i) => (i === sel.index ? { ...x, mirrored: !x.mirrored } : x)) }))}
              >
                <ArrowLeftRight /> {t('plan.flipSlide')}
              </button>
            )}
            {o.kind === 'door' && (
              <button
                title={t('plan.flipHingeHelp')}
                onClick={() => editPage((pg) => ({ ...pg, openings: pg.openings.map((x, i) => (i === sel.index ? { ...x, mirrored: !x.mirrored } : x)) }))}
              >
                <ArrowLeftRight /> {t('plan.flipHinge')}
              </button>
            )}
          </div>
        )}
        <p className="muted small">{t('plan.item.openingHelp')}</p>
      </>
    );
  } else if (sel.type === 'label') {
    const l = page.labels[sel.index];
    if (!l) return null;
    const setL = (patch: Partial<typeof l>) => editPage((pg) => ({ ...pg, labels: pg.labels.map((x, i) => (i === sel.index ? { ...x, ...patch } : x)) }));
    body = (
      <>
        <strong>{t('plan.item.label')}</strong>
        <label className="field">
          <span>{t('plan.item.text')}</span>
          <input value={l.text} onChange={(e) => setL({ text: e.target.value })} />
        </label>
        <label className="field">
          <span>{t('plan.item.size')}</span>
          <NumberField min={1} max={10} step={0.5} value={l.size ?? 3} onCommit={(n) => setL({ size: n })} />
        </label>
        <RoomEquip key={l.id + l.text} room={labelRoom(page, sel.index)} />
      </>
    );
  } else if (sel.type === 'room') {
    const r = (page.rooms ?? [])[sel.index];
    if (!r) return null;
    const setR = (patch: Partial<Room>) => editPage((pg) => ({ ...pg, rooms: (pg.rooms ?? []).map((x, i) => (i === sel.index ? { ...x, ...patch } : x)) }));
    // Murs déplacés depuis : le contour est recherché à nouveau depuis le centre de la pièce
    const redetect = async () => {
      const poly = detectRoom(page, interiorPoint(r.polygon));
      if (!poly) return void showMessage(t('room.redetectFail'));
      // Contour très différent (autre pièce trouvée, mur retiré) : confirmation avant de remplacer
      const before = polygonArea(r.polygon);
      const after = polygonArea(poly);
      const m2 = (a: number) => (a / 1e6).toFixed(1);
      if ((after > before * 1.5 || after < before / 1.5) && !(await askConfirm(t('room.redetectChanged', { before: m2(before), after: m2(after) })))) return;
      setR({ polygon: poly });
    };
    body = (
      <>
        <strong>{t('plan.item.room')}</strong>
        <label className="field">
          <span>{t('room.name')}</span>
          <input value={r.name} onChange={(e) => setR({ name: e.target.value })} />
        </label>
        <label className="field">
          <span>{t('room.type')}</span>
          <select
            value={r.type ?? ''}
            onChange={(e) => {
              const type = (e.target.value || undefined) as RoomType | undefined;
              setR({ type, ...(type === 'bathroom' && !r.wetRoom ? { wetRoom: 'yes' as const } : {}) });
            }}
          >
            <option value="">{t('room.typeNone')}</option>
            {ROOM_TYPE_LIST.map((k) => (
              <option key={k} value={k}>
                {t('kit.room.' + k)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('room.wet')}</span>
          <select value={r.wetRoom ?? ''} onChange={(e) => setR({ wetRoom: (e.target.value || undefined) as Room['wetRoom'] })}>
            <option value="">{t('room.wetUnknown')}</option>
            <option value="yes">{t('room.wetYes')}</option>
            <option value="no">{t('room.wetNo')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('room.ceiling')}</span>
          <NumberField min={150} max={1000} value={cm(r.ceilingHeight ?? DEFAULT_CEILING_MM)} onCommit={(n) => setR({ ceilingHeight: n * 10 })} />
        </label>
        {r.ceilingHeight === undefined && <p className="muted small">{t('room.ceilingAssumed')}</p>}
        <p className="small">{t('room.area', { area: (polygonArea(r.polygon) / 1e6).toFixed(1).replace('.', ',') })}</p>
        <div className="row">
          <button onClick={redetect} title={t('room.redetectHelp')}>
            {t('room.redetect')}
          </button>
        </div>
        {r.type ? (
          <RoomEquip key={r.id + r.type + r.name + (r.wetRoom ?? '')} room={{ id: r.id, name: r.name, type: r.type, polygon: r.polygon, wetRoom: r.wetRoom, equipment: r.equipment }} />
        ) : (
          <p className="muted small">{t('room.chooseType')}</p>
        )}
        <p className="muted small">{t('room.help')}</p>
      </>
    );
  } else if (sel.type === 'furniture') {
    const f = (page.furniture ?? [])[sel.index];
    if (!f) return null;
    const setF = (patch: Partial<typeof f>) =>
      editPage((pg) => ({ ...pg, furniture: (pg.furniture ?? []).map((x, i) => (i === sel.index ? { ...x, ...patch } : x)) }));
    body = (
      <>
        <strong>{t('furniture.' + f.kind)}</strong>
        <label className="field">
          <span>{t('plan.item.kind')}</span>
          <select
            value={f.kind}
            onChange={(e) => {
              const k = e.target.value as FurnitureKind;
              setF({ kind: k, w: FURNITURE[k].w, h: FURNITURE[k].h });
            }}
          >
            {(Object.keys(FURNITURE) as FurnitureKind[]).map((k) => (
              <option key={k} value={k}>
                {t('furniture.' + k)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('plan.item.width')}</span>
          <NumberField min={10} value={Number(cm(f.w))} onCommit={(n) => setF({ w: n * 10 })} />
        </label>
        <label className="field">
          <span>{t('plan.item.depth')}</span>
          <NumberField min={10} value={Number(cm(f.h))} onCommit={(n) => setF({ h: n * 10 })} />
        </label>
        <div className="row">
          <button onClick={() => setF({ angle: (f.angle + 270) % 360 })} title="-90°">
            <RotateCcw /> 90°
          </button>
          <button onClick={() => setF({ angle: (f.angle + 90) % 360 })} title="+90°">
            <RotateCw /> 90°
          </button>
          <button
            onClick={() => editPage((pg) => ({ ...pg, furniture: [...(pg.furniture ?? []), { ...f, id: Math.random().toString(36).slice(2), center: { x: f.center.x + 300, y: f.center.y + 300 } }] }))}
          >
            {t('action.duplicate')}
          </button>
        </div>
        <p className="muted small">{t('plan.item.furnitureHelp')}</p>
        {(f.kind === 'shower' || f.kind === 'bathtub') && <p className="muted small">{t(f.kind === 'shower' ? 'bath.showerHelp' : 'bath.bathtubHelp')}</p>}
        {f.kind === 'shower' && f.inlet && (
          <div className="row">
            <button onClick={() => setF({ inlet: undefined })}>{t('bath.inletReset')}</button>
          </div>
        )}
      </>
    );
  } else if (sel.type === 'image' && page.images[sel.index] && !page.images[sel.index].background) {
    // Meuble importé (image Trikker) : déplacer, tourner, redimensionner, ou remplacer par un pictogramme vectoriel
    const im = page.images[sel.index];
    const setI = (patch: Partial<typeof im>) => editPage((pg) => ({ ...pg, images: pg.images.map((x, i) => (i === sel.index ? { ...x, ...patch } : x)) }));
    body = (
      <>
        <strong>{t('plan.item.importedFurniture')}</strong>
        <label className="field">
          <span>{t('plan.item.width')}</span>
          <NumberField min={10} value={Number(cm(im.w))} onCommit={(n) => setI({ w: n * 10 })} />
        </label>
        <label className="field">
          <span>{t('plan.item.depth')}</span>
          <NumberField min={10} value={Number(cm(im.h))} onCommit={(n) => setI({ h: n * 10 })} />
        </label>
        <label className="field">
          <span>{t('plan.item.angle')}</span>
          <NumberField min={-360} max={360} step={15} value={Math.round(im.angle)} onCommit={(n) => setI({ angle: n })} />
        </label>
        <div className="row">
          <button onClick={() => setI({ angle: (im.angle + 270) % 360 })} title="-90°">
            <RotateCcw /> 90°
          </button>
          <button onClick={() => setI({ angle: (im.angle + 90) % 360 })} title="+90°">
            <RotateCw /> 90°
          </button>
          <button onClick={() => editPage((pg) => ({ ...pg, images: [...pg.images, { ...im, center: { x: im.center.x + 300, y: im.center.y + 300 } }] }))}>
            {t('action.duplicate')}
          </button>
        </div>
        <label className="field">
          <span>{t('plan.item.replaceBy')}</span>
          <select
            value=""
            onChange={(e) => {
              const k = e.target.value as FurnitureKind;
              if (!k) return;
              // Même place, même orientation et même encombrement, en pictogramme vectoriel modifiable
              editPage((pg) => ({
                ...pg,
                images: pg.images.filter((_, i) => i !== sel.index),
                furniture: [...(pg.furniture ?? []), { id: Math.random().toString(36).slice(2), kind: k, center: im.center, w: im.w, h: im.h, angle: im.angle }],
              }));
            }}
          >
            <option value="">—</option>
            {(Object.keys(FURNITURE) as FurnitureKind[]).map((k) => (
              <option key={k} value={k}>
                {t('furniture.' + k)}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">{t('plan.item.furnitureHelp')}</p>
      </>
    );
  } else {
    body = <strong>{t('plan.item.image')}</strong>;
  }

  return (
    <div className="plan-item-panel">
      {body}
      <button className="danger" onClick={onDelete}>
        {t('plan.deleteItem')}
      </button>
    </div>
  );
}
