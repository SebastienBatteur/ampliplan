import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { download, isDesktop, pickerAccept } from '../io/files';
import { checkFileSize, importErrorText } from '../io/limits';
import { assetHref, assetShaOf } from '../format/manifest';
import type { MeterOutcome } from '../ocr/meter';
import type { Project } from '../model/types';
import { walk } from '../model/tree';
import { DOC_TYPES, docTypeOf, guessDocType, placeDocuments, type DocType, type ReadDoc } from './startDocuments';

type T = (key: string, params?: Record<string, string | number>) => string;

const ACCEPT = 'image/*,.pdf,application/pdf,.dxf';

/** Fichier choisi, pas encore joint : son type (vide tant que l'utilisateur ne l'a pas choisi) et sa lecture. */
export interface PendingDoc {
  id: string;
  file: File;
  type: DocType | '';
  /** Aperçu (image seulement), URL d'objet révoquée au retrait. */
  thumb?: string;
  meter?: { busy: boolean; outcome?: MeterOutcome; error?: string };
}

let seq = 0;

/** Lit les fichiers et range les originaux dans le magasin de fichiers ; un fichier illisible est signalé, pas joint. */
export async function readDocs(items: PendingDoc[], t: T): Promise<{ docs: ReadDoc[]; failed: string[] }> {
  const docs: ReadDoc[] = [];
  const failed: string[] = [];
  for (const it of items) {
    const type: DocType = it.type || 'other';
    const f = it.file;
    try {
      if (type === 'plan' || type === 'boardPhoto') {
        const { readBackground } = await import('../io/background');
        const img = await readBackground(f);
        docs.push({ type, name: f.name, href: img.href, sha256: assetShaOf(img.href) ?? '', mime: f.type || undefined, size: f.size, w: img.w, h: img.h, widthMm: img.widthMm });
      } else {
        checkFileSize(f);
        const { assetSession } = await import('../io/projectData');
        const meta = await assetSession.store.add(f, { name: f.name });
        docs.push({ type, name: f.name, href: assetHref(meta.sha256), sha256: meta.sha256, mime: f.type || undefined, size: f.size });
      }
    } catch (e) {
      failed.push(`${f.name} (${importErrorText(e, t)})`);
    }
  }
  return { docs, failed };
}

/** Joint les fichiers au projet : message à afficher (pages de plan, photo du tableau, documents gardés, échecs). */
export async function attachDocs(project: Project, items: PendingDoc[], t: T): Promise<{ project: Project; note: string }> {
  const { docs, failed } = await readDocs(items, t);
  const r = placeDocuments(project, docs, (n) => t('docs.planPage', { n }));
  const parts = [
    r.plans ? t('docs.donePlans', { n: r.plans }) : '',
    r.boardPhoto ? t('docs.doneBoardPhoto') : '',
    r.kept ? t('docs.doneKept', { n: r.kept }) : '',
    failed.length ? t('docs.failed', { files: failed.join(', ') }) : '',
  ];
  return { project: r.project, note: parts.filter(Boolean).join(' ') };
}

/**
 * Zone où déposer des fichiers (ou les choisir), avec pour chacun son type : plan, photo du tableau, photo du
 * compteur, ancien schéma, autre. La photo du compteur est lue sur place (lecture locale, l'IA seulement si elle est
 * configurée pour cet usage) : le réseau lu est passé à `onSupply` (`chosen` : choisi par l'utilisateur entre deux
 * lectures possibles), jamais appliqué d'office ailleurs.
 */
export function DocumentDrop({ items, onChange, onSupply }: { items: PendingDoc[]; onChange: (f: (prev: PendingDoc[]) => PendingDoc[]) => void; onSupply?: (supply: string, chosen?: boolean) => void }) {
  const t = useStore((s) => s.t);
  const lang = useStore((s) => s.lang);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const thumbs = useRef(new Set<string>());
  useEffect(() => {
    const set = thumbs.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const readMeterOf = async (it: PendingDoc) => {
    const patch = (m: PendingDoc['meter']) => onChange((xs) => xs.map((x) => (x.id === it.id ? { ...x, meter: m } : x)));
    patch({ busy: true });
    try {
      checkFileSize(it.file, 'image');
      const { readMeter } = await import('../ocr/meter');
      const outcome = await readMeter(it.file, lang);
      patch({ busy: false, outcome });
      if (outcome.plate.supply) onSupply?.(outcome.plate.supply);
    } catch (e) {
      patch({ busy: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  const add = (files: FileList | File[] | null) => {
    const list = [...(files ?? [])];
    if (!list.length) return;
    const added: PendingDoc[] = list.map((file) => {
      const thumb = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      if (thumb) thumbs.current.add(thumb);
      return { id: 'doc' + ++seq, file, type: guessDocType(file.name, file.type) ?? '', thumb };
    });
    onChange((xs) => [...xs, ...added]);
    for (const it of added) if (it.type === 'meterPhoto' && it.file.type.startsWith('image/')) void readMeterOf(it);
  };

  const setType = (it: PendingDoc, type: DocType | '') => {
    onChange((xs) => xs.map((x) => (x.id === it.id ? { ...x, type, meter: type === 'meterPhoto' ? x.meter : undefined } : x)));
    if (type === 'meterPhoto' && !it.meter && it.file.type.startsWith('image/')) void readMeterOf({ ...it, type });
  };

  const remove = (it: PendingDoc) => {
    if (it.thumb) {
      URL.revokeObjectURL(it.thumb);
      thumbs.current.delete(it.thumb);
    }
    onChange((xs) => xs.filter((x) => x.id !== it.id));
  };

  return (
    <div
      className={'doc-drop' + (over ? ' over' : '')}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
    >
      <p className="muted small">{t('docs.dropHelp')}</p>
      <button type="button" onClick={() => input.current?.click()}>
        {t('docs.choose')}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={pickerAccept(ACCEPT)}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = '';
        }}
      />
      {items.length > 0 && (
        <ul className="doc-list">
          {items.map((it) => (
            <li key={it.id}>
              {it.thumb ? <img src={it.thumb} alt="" /> : <span className="doc-icon" aria-hidden="true">PDF</span>}
              <span className="doc-name" title={it.file.name}>
                {it.file.name}
              </span>
              <select aria-label={t('docs.typeOf', { name: it.file.name })} value={it.type} onChange={(e) => setType(it, e.target.value as DocType | '')}>
                <option value="">{t('docs.type.unset')}</option>
                {DOC_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {t('docs.type.' + k)}
                  </option>
                ))}
              </select>
              <button type="button" className="link-button" aria-label={t('docs.remove', { name: it.file.name })} onClick={() => remove(it)}>
                ×
              </button>
              {it.type === 'meterPhoto' && it.meter && <MeterNote m={it.meter} t={t} onSupply={onSupply} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MeterNote({ m, t, onSupply }: { m: NonNullable<PendingDoc['meter']>; t: T; onSupply?: (supply: string, chosen?: boolean) => void }) {
  if (m.busy) return <p className="muted small doc-note" role="status">{t('ocr.loading')}</p>;
  if (m.error) return <p className="error-text small doc-note">{t('ocr.error', { msg: m.error })}</p>;
  const plate = m.outcome?.plate;
  if (plate?.supply) return <p className="small doc-note" role="status">{t('docs.meterRead', { supply: plate.supply })}</p>;
  if (plate?.options?.length)
    return (
      <p className="small doc-note" role="status">
        {t('docs.meterOptions')}{' '}
        {plate.options.map((o) => (
          <button key={o} type="button" onClick={() => onSupply?.(o, true)}>
            {o}
          </button>
        ))}
      </p>
    );
  return <p className="muted small doc-note" role="status">{t('docs.meterUnread')}</p>;
}

/** Documents du dossier (ajoutés à la création ou ensuite) : liste, ouverture, et ajout d'autres fichiers. */
export function ProjectDocuments() {
  const t = useStore((s) => s.t);
  const project = useStore((s) => s.project);
  const [items, setItems] = useState<PendingDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const kinds = new Map([...walk(project.roots)].map((x) => [x.node.id, x.node.kind as string]));
  const sources = project.evidence?.sources.filter((s) => s.sha256 && !s.duplicateOf) ?? [];

  const open = async (sha: string, name: string) => {
    try {
      const { assetSession } = await import('../io/projectData');
      if (isDesktop) {
        await download(await assetSession.blob(sha), name);
        return;
      }
      const { url, release } = await assetSession.originalUrl(assetHref(sha));
      window.open(url, '_blank', 'noopener');
      setTimeout(release, 60000);
    } catch (e) {
      setNote(importErrorText(e, t));
    }
  };

  const attach = async () => {
    setBusy(true);
    try {
      const r = await attachDocs(useStore.getState().project, items, t);
      useStore.getState().applyProject(() => r.project);
      setItems([]);
      setNote(r.note);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="project-docs">
      <h3>{t('docs.title')}</h3>
      {sources.length > 0 ? (
        <ul className="doc-kept">
          {sources.map((s) => (
            <li key={s.id}>
              <span className="muted small">{t('docs.type.' + docTypeOf(s, (id) => kinds.get(id)))}</span> <span className="doc-name">{s.label}</span>{' '}
              <button type="button" className="link-button" onClick={() => void open(s.sha256, s.label)}>
                {t('docs.open')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{t('docs.none')}</p>
      )}
      <DocumentDrop items={items} onChange={setItems} />
      {items.length > 0 && (
        <button className="primary" disabled={busy} onClick={() => void attach()}>
          {t('docs.attach', { n: items.length })}
        </button>
      )}
      {note && (
        <p className="small" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
