import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { applyUpdate, onUpdate } from '../appUpdate';
import type { Location } from '../io/storage';
import { dropUpdateResume, keepForUpdate } from '../io/updateResume';
import { requestPersistence } from '../io/persist';
import { useStore } from '../store';
import { Notice } from './Notice';

/** Garde le projet ouvert (modifié ou non) : il est rouvert tel quel après le rechargement (src/io/updateResume.ts). */
async function keepProject(loc: Location) {
  const st = useStore.getState();
  const changed = () => useStore.getState().loadSeq !== st.loadSeq;
  // Autre projet ouvert avant le rechargement (jusqu'à 5 s) : il n'hérite pas du nom ni de l'emplacement de celui-ci
  const stop = useStore.subscribe(() => {
    if (!changed()) return;
    stop();
    dropUpdateResume();
  });
  try {
    await keepForUpdate(st, loc);
  } catch (e) {
    stop();
    throw e;
  }
  if (changed()) dropUpdateResume();
  if (st.dirty) void requestPersistence();
}

/**
 * Bandeau discret « Nouvelle version disponible — Recharger » (src/appUpdate.ts) : nouvelle version du
 * service worker en attente, ou fichier de l'ancienne version introuvable. Le rechargement garde d'abord
 * le projet ; si des modifications ne peuvent pas être gardées, on ne recharge pas.
 */
export function UpdateBanner({ getLocation }: { getLocation: () => Location }) {
  const t = useStore((s) => s.t);
  const dirty = useStore((s) => s.dirty);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => onUpdate(() => setReady(true)), []);
  if (!ready) return null;
  return (
    // Une seule ligne : pictogrammes au lieu des mots (idée de l'utilisateur) ; le mot reste en infobulle et lu
    <Notice role="status" line>
      <span className="notice-text">
        {t('app.updateReady')} {failed ? <span className="error-text">{t('app.updateDraftFailed')}</span> : dirty ? t('app.updateKeepsDraft') : null}
      </span>
      <button
        className="primary icon-button"
        title={t('app.reload')}
        aria-label={t('app.reload')}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setFailed(false);
          const ok = await applyUpdate(() => keepProject(getLocation()));
          if (!ok) {
            setFailed(true);
            setBusy(false);
          }
        }}
      >
        <RefreshCw />
      </button>
      <button className="icon-button" onClick={() => setReady(false)} title={t('app.updateLater')} aria-label={t('app.updateLater')}>
        <X />
      </button>
    </Notice>
  );
}

/** Hors ligne : petit repère près des actions qui ont besoin d'Internet (IA, services en ligne). */
/** Connexion réseau (événements online / offline du navigateur). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export function OfflineBadge() {
  const t = useStore((s) => s.t);
  const online = useOnline();
  if (online) return null;
  return (
    <span className="offline-badge" title={t('app.offlineHelp')} role="status">
      <WifiOff /> <span className="offline-text">{t('app.offline')}</span>
    </span>
  );
}
