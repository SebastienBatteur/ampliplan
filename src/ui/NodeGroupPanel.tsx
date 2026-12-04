import { useStore } from '../store';
import { useDerived } from './derived';
import { setSelection, useNodeGroup } from './nodeGroup';
import { removeMany } from '../model/cleanup';
import type { Project } from '../model/types';
import { GroupFields } from './GroupFields';

/** Retire des tableaux (retour dans la réserve) les appareils donnés. */
export function unplaceFromBoards(p: Project, ids: string[]): Project {
  const gone = new Set(ids);
  let changed = false;
  const boards = Object.fromEntries(
    Object.entries(p.boards ?? {}).map(([k, b]) => {
      if (!Object.keys(b.slots).some((id) => gone.has(id))) return [k, b];
      changed = true;
      return [k, { ...b, slots: Object.fromEntries(Object.entries(b.slots).filter(([id]) => !gone.has(id))) }];
    }),
  );
  return changed ? { ...p, boards } : p;
}

/** Panneau de la sélection multiple de l'unifilaire et du tableau : liste des éléments et actions sur le groupe. */
export function NodeGroupPanel() {
  const ids = useNodeGroup((g) => g.ids);
  const project = useStore((s) => s.project);
  const t = useStore((s) => s.t);
  const { find, numbering, labelFn } = useDerived();
  const nodes = ids.flatMap((id) => {
    const n = find(id);
    return n ? [n] : [];
  });
  const onRail = nodes.some((n) => Object.values(project.boards ?? {}).some((b) => b.slots[n.id]));
  const deletable = nodes.filter((n) => n.kind !== 'origin');
  return (
    <div className="props group-props">
      <div className="props-head">
        <strong>{t('plan.group.count', { n: nodes.length })}</strong>
      </div>
      <ul className="group-list">
        {nodes.map((n) => (
          <li key={n.id}>
            <button className="link" onClick={() => setSelection([n.id])}>
              {[numbering.get(n.id), labelFn.title(n)].filter(Boolean).join(' ')}
            </button>
          </li>
        ))}
      </ul>
      <GroupFields nodes={nodes} />
      <div className="props-actions">
        <div className="row">
        {onRail && (
          <button onClick={() => useStore.getState().applyProject((p) => unplaceFromBoards(p, ids))} title={t('group.unplaceBoardHelp')}>
            {t('group.unplaceBoard')}
          </button>
        )}
        <button onClick={() => useNodeGroup.getState().clear()}>{t('plan.group.clear')}</button>
        {deletable.length > 0 && (
          <button
            className="danger"
            onClick={() => {
              useStore.getState().applyProject((p) => removeMany(p, deletable.map((n) => n.id)));
              useNodeGroup.getState().clear();
            }}
          >
            {t('plan.group.delete')}
          </button>
        )}
        </div>
      </div>
      <p className="muted small">{t('group.help')}</p>
    </div>
  );
}
