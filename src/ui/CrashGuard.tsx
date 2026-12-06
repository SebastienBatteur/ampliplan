/**
 * Filet en cas d'erreur d'affichage : sans lui, une exception pendant le rendu démonte toute l'application (page
 * blanche) et arrête le brouillon automatique. Le projet reste dans le store : il est gardé comme brouillon (proposé
 * à la récupération au rechargement) et peut être téléchargé tel quel avant de recharger.
 */
import { Component, type ReactNode } from 'react';
import { useStore } from '../store';
import { browserSave, draftId } from '../io/storage';
import { download } from '../io/files';
import { serializeProject } from '../io/projectData';
import { APP_NAME, FILE_EXT } from '../brand';
import { errorText } from './errors';

type Draft = 'none' | 'saving' | 'saved' | 'failed';
interface State {
  error: boolean;
  draft: Draft;
  note: string;
}

/** Nom du fichier téléchargé : celui du projet, avec l'extension de Voltaplan. */
export function crashFileName(fileName: string, title: string): string {
  const base = (fileName || title || APP_NAME).replace(/\.[a-z0-9]+$/i, '');
  return base + FILE_EXT;
}

export class CrashGuard extends Component<{ children: ReactNode }, State> {
  state: State = { error: false, draft: 'none', note: '' };

  static getDerivedStateFromError(): Partial<State> {
    return { error: true };
  }

  componentDidCatch() {
    const st = useStore.getState();
    if (!st.dirty) return;
    this.setState({ draft: 'saving' });
    browserSave(draftId(), st.fileName || st.project.meta.title, st.project, 'any').then(
      () => this.setState({ draft: 'saved' }),
      () => this.setState({ draft: 'failed' }),
    );
  }

  private download = () => {
    const st = useStore.getState();
    serializeProject(st.project)
      .then((blob) => (blob ? download(blob, crashFileName(st.fileName, st.project.meta.title)) : null))
      .catch((e: unknown) => this.setState({ note: errorText(e, st.t) }));
  };

  render() {
    if (!this.state.error) return this.props.children;
    const t = useStore.getState().t;
    const { draft, note } = this.state;
    return (
      <div className="crash-screen" role="alert">
        <h1>{t('crash.title')}</h1>
        <p>{t('crash.text')}</p>
        {draft === 'saved' && <p>{t('crash.draftSaved')}</p>}
        {draft === 'failed' && <p>{t('crash.draftFailed')}</p>}
        {note && <p>{note}</p>}
        <div className="crash-actions">
          <button type="button" onClick={this.download}>
            {t('crash.download')}
          </button>
          <button type="button" className="primary" onClick={() => location.reload()}>
            {t('app.reload')}
          </button>
        </div>
      </div>
    );
  }
}
