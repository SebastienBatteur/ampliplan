/**
 * Fenêtres de l'appli à la place de `alert`, `confirm` et `prompt` du navigateur : celles-ci sont bloquées ou mal
 * affichées dans certains navigateurs intégrés, applications installées, iPhone et Android. Même usage, en asynchrone :
 *   await showMessage(texte) ; if (!(await askConfirm(texte))) return ; const v = await askText(texte, défaut).
 * Une seule fenêtre à la fois, les suivantes attendent. `<AppDialogHost />` est monté une fois dans l'appli ; sans lui
 * (composant affiché seul), on retombe sur les fenêtres du navigateur.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { addMessages } from '../i18n';
import { useStore } from '../store';
import { useModalDialog } from './a11y';

addMessages({
  fr: { 'dialog.ok': 'OK', 'dialog.cancel': 'Annuler' },
  nl: { 'dialog.ok': 'OK', 'dialog.cancel': 'Annuleren' },
  en: { 'dialog.ok': 'OK', 'dialog.cancel': 'Cancel' },
  de: { 'dialog.ok': 'OK', 'dialog.cancel': 'Abbrechen' },
});

type Request = { id: number } & (
  | { kind: 'message'; text: string; done: (v: undefined) => void }
  | { kind: 'confirm'; text: string; done: (v: boolean) => void }
  | { kind: 'text'; text: string; value: string; done: (v: string | null) => void }
);

let queue: Request[] = [];
let nextId = 1;
let hosts = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

type Draft = Request extends infer R ? (R extends Request ? Omit<R, 'id'> : never) : never;

function enqueue<T>(make: (done: (v: T) => void) => Draft): Promise<T> {
  return new Promise<T>((resolve) => {
    const req = {
      ...make((v: T) => {
        queue = queue.filter((r) => r !== req);
        emit();
        resolve(v);
      }),
      id: nextId++,
    } as Request;
    queue = [...queue, req];
    emit();
  });
}

/** Message à lire, fermé par « OK ». */
export function showMessage(text: string): Promise<void> {
  if (!hosts) return Promise.resolve(window.alert(text));
  return enqueue<undefined>((done) => ({ kind: 'message', text, done }));
}

/** Question oui / non : true si « OK ». */
export function askConfirm(text: string): Promise<boolean> {
  if (!hosts) return Promise.resolve(window.confirm(text));
  return enqueue<boolean>((done) => ({ kind: 'confirm', text, done }));
}

/** Texte à saisir : la valeur, ou null si « Annuler ». */
export function askText(text: string, value = ''): Promise<string | null> {
  if (!hosts) return Promise.resolve(window.prompt(text, value));
  return enqueue<string | null>((done) => ({ kind: 'text', text, value, done }));
}

/** Fenêtre en cours (tests). */
export const pendingDialog = () => queue[0];

function Dialog({ req }: { req: Request }) {
  const t = useStore((s) => s.t);
  const [value, setValue] = useState(req.kind === 'text' ? req.value : '');
  const input = useRef<HTMLInputElement>(null);
  const cancel = () => (req.kind === 'message' ? req.done(undefined) : req.kind === 'confirm' ? req.done(false) : req.done(null));
  const ok = () => (req.kind === 'message' ? req.done(undefined) : req.kind === 'confirm' ? req.done(true) : req.done(value));
  const ref = useModalDialog(cancel);
  const okButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (req.kind === 'text') input.current?.select();
    else okButton.current?.focus();
  }, [req]);
  return (
    <div className="modal-back app-dialog-back" onMouseDown={(e) => e.target === e.currentTarget && req.kind !== 'message' && cancel()}>
      <form
        className="modal app-dialog"
        role={req.kind === 'message' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={req.text.split('\n')[0].slice(0, 120)}
        ref={ref}
        onSubmit={(e) => {
          e.preventDefault();
          ok();
        }}
      >
        <p className="app-dialog-text">{req.text}</p>
        {req.kind === 'text' && <input ref={input} value={value} onChange={(e) => setValue(e.target.value)} autoFocus enterKeyHint="done" />}
        <div className="row end">
          {req.kind !== 'message' && (
            <button type="button" onClick={cancel}>
              {t('dialog.cancel')}
            </button>
          )}
          <button type="submit" className="primary" ref={okButton}>
            {t('dialog.ok')}
          </button>
        </div>
      </form>
    </div>
  );
}

/** À monter une fois dans l'appli : affiche les fenêtres demandées, l'une après l'autre. */
export function AppDialogHost() {
  useEffect(() => {
    hosts++;
    return () => void hosts--;
  }, []);
  const current = useSyncExternalStore(subscribe, () => queue[0]);
  return current ? <Dialog key={current.id} req={current} /> : null;
}
