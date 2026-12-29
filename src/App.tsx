import { AiSettingsDialog } from './ui/AiSettingsDialog';
import { takeAiTransferFromLocation } from './ai/transfer';

import { ElementsPanel } from './ui/ElementsPanel';
import { ResultNotice } from './ui/ResultNotice';
import { useAiUnlocked } from './ai/settings';
import { BoardView } from './ui/BoardView';
import { PrintDialog } from './print/PrintDialog';
import { DriveOpenPrompt, StorageDialog } from './ui/StorageDialog';
import { HomeScreen } from './ui/HomeScreen';
import { NewProjectWizard } from './ui/NewProjectWizard';
import { forgetRecent, rememberRecent, type RecentEntry } from './io/recent';
import { loadDeviceCopy, rememberDeviceCopy } from './io/deviceCopy';
import { isCoarsePointer } from './ui/touch';
import type { DriveIntent } from './io/driveOpenWith';
import {
  addVersion,
  browserDelete,
  browserLoad,
  browserSave,
  clearPending,
  draftId,
  getGithubToken,
  githubSave,
  latestVersion,
  listPending,
  loadGithubSettings,
  orphanDrafts,
  parseProject,
  parseProjectChecked,
  setPending,
  startTabHeartbeat,
  type Location,
  type PendingSave,
} from './io/storage';
import { loadUpdateResume, settleUpdateResume, takeUpdateResume } from './io/updateResume';
import { locationKey, saveAt, type SaveDeps, type SaveOutcome } from './io/saveFlow';
import { startRetries } from './io/retry';
import { closeWarningArgs, syncCloseWarning } from './io/closeGuard';
import { conflictName } from './io/conflict';
import { VersionsDialog } from './ui/VersionsDialog';
import { AssistPanel } from './ui/AssistPanel';
import { ASSIST_EVENT } from './assist/ui';
import { APP_NAME, FILE_EXT, LEGACY_EXTS, STORAGE_PREFIX } from './brand';
import { useEffect, useRef, useState } from 'react';
import { isReloadingForUpdate } from './appUpdate';
import { OfflineBadge, UpdateBanner } from './ui/UpdateBanner';
import { ReconnectBadge } from './ui/ReconnectBadge';
import { Notice, NoticeHost } from './ui/Notice';
import { TouchHelp } from './ui/TouchHelp';
import { useStore } from './store';
import { ToolbarMore } from './ui/ToolbarMore';
import { ViewTabs } from './ui/ViewTabs';
import { LANGS, type Lang } from './i18n';
import { UnifilarView } from './ui/UnifilarView';
import { PlanView } from './ui/PlanView';
import { BomPanel } from './ui/BomPanel';
import { SyncDialog } from './ui/SyncDialog';
import { SidePanels } from './ui/SidePanels';
import { FileMenu } from './ui/FileMenu';
import { TreePanel } from './ui/TreePanel';
import { PropsPanel } from './ui/PropsPanel';
import { useNodeGroup } from './ui/nodeGroup';
import { copyNow, cutNow, pasteNow } from './ui/clip';
import { removeMany } from './model/cleanup';
import { ProjectPanel } from './ui/ProjectPanel';
import { CheckPanel } from './ui/CheckPanel';
import { useDerived } from './ui/derived';
import { errorText } from './ui/errors';
import { createLatestOpen, createOpenQueue } from './io/openQueue';
import { currentDesktopPath, isCurrentFile, isDesktop, onOpenedPathChange, openDesktopPicked, openDesktopProject, pickFile, readProjectFile, resetHandle, saveProject, type OpenResult } from './io/files';
import { desktopLaunchFile, onDesktopLaunchFile, reportWindowFile } from './io/desktopSave';
import { emptyProject, walk } from './model/tree';
import { assetSession, IMPORT_ACCEPT } from './io/projectData';
import { makeDisplayImage } from './io/background';
import { setOpenModels } from './format/assetsIdb';
import { LegalFooter, LegalLinks } from './ui/LegalFooter';
import { AboutDialog } from './ui/AboutDialog';
import { ThemeChoice } from './ui/ThemeChoice';
import { Check, Pause, Redo2, RefreshCw, Save, Sparkles, TriangleExclamationPoint, Undo2, X } from 'lucide-react';
import { AppDialogHost, askConfirm } from './ui/appDialog';

/** Lu une seule fois au chargement (puis retiré de l'adresse) : configuration IA reçue d'un autre appareil. */
const AI_INCOMING = typeof location !== 'undefined' ? takeAiTransferFromLocation() : null;

// Format v2 : images d'affichage régénérées au besoin ; le projet ouvert compte comme référence (jamais de
// suppression d'un document qu'il utilise, même avant son enregistrement).
assetSession.setDisplayMaker(makeDisplayImage);
setOpenModels(() => {
  // Historique d'annulation compris : « Annuler » ne doit jamais faire réapparaître une image sans son document
  const st = useStore.getState();
  return [st.project, ...st.past, ...st.future].map((p) => JSON.stringify(p));
});

export function App() {
  const s = useStore();
  const group = useNodeGroup((g) => g.ids);
  const { t } = s;
  const { findings } = useDerived();
  const [toast, setToast] = useState<{ text: string; warnings?: string[]; brief?: boolean } | null>(null);
  // Bande des avis (src/ui/Notice.tsx) : les avis s'y affichent par un portail
  const [noticeEl, setNoticeEl] = useState<HTMLElement | null>(null);
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;

  /** Emplacement du projet ouvert : « Enregistrer » y réécrit. */
  const location = useRef<Location>({ kind: 'device' });
  /** Projet modifié non enregistré : on demande avant de le quitter (fenêtre de l'appli). */
  const confirmDiscard = async () => !useStore.getState().dirty || (await askConfirm(t('file.unsaved')));

  /** Bureau : une ouverture à la fois ; navigateur : sans file d'attente (src/io/openQueue.ts). */
  const exclusive = useRef(createOpenQueue(isDesktop)).current;
  /** Navigateur : une ouverture plus ancienne, encore en lecture, ne remplace pas le projet ouvert après elle. */
  const beginOpen = useRef(createLatestOpen()).current;

  const open = (accept: string) =>
    exclusive(async () => {
      if (!(await confirmDiscard())) return;
      try {
        // Bureau : boîte « Ouvrir » du système, qui donne le chemin (Enregistrer réécrit ce fichier, écart O9)
        const opened = isDesktop ? await openDesktopProject() : null;
        const file = isDesktop ? null : await pickFile(accept);
        if (!opened && !file) return;
        const latest = beginOpen();
        const r = opened ?? (await readProjectFile(file!));
        if (!latest()) return;
        showOpened(r);
      } catch (e) {
        setToast({ text: errorText(e, t) });
      }
    });

  /** Bureau : projet double-cliqué dans le système (src-tauri/src/launch_file.rs). */
  const openLaunched = () =>
    exclusive(async () => {
      try {
        const picked = await desktopLaunchFile();
        // Projet déjà ouvert dans cette fenêtre : Rust l'a ramenée au premier plan, rien à rouvrir
        if (!picked || isCurrentFile(picked.path) || !(await confirmDiscard())) return;
        showOpened(await openDesktopPicked(picked));
      } catch (e) {
        setToast({ text: errorText(e, t) });
      } finally {
        // Rust a noté ce projet pour cette fenêtre : lui redonner l'état réel (ouverture refusée ou en échec)
        reportWindow();
      }
    });

  const showOpened = (r: OpenResult) => {
    s.loadProject(r.project, r.fileName);
    // Import (Trikker, Volter) ou ancien format converti : aucun fichier Ampliplan n'existe encore sous ce nom.
    // Non enregistré tant que l'utilisateur ne l'a pas fait (sinon « Projets récents » renverrait à un fichier absent)
    if (r.needsNewFile) useStore.setState({ dirty: true });
    // Téléphone : copie gardée pour rouvrir le projet sans rechercher le fichier (src/io/deviceCopy.ts)
    else if (!isDesktop && isCoarsePointer()) void rememberDeviceCopy(r.project, r.fileName).catch(() => undefined);
    location.current = { kind: 'device' };
    setSaveState(null);
    const nodes = [...walk(r.project.roots)].length;
    const symbols = r.project.plan.pages.reduce((a, p) => a + p.symbols.length, 0);
    // Fichier Trikker, Volter ou Eendraadschema : import ; projet Ampliplan : simple ouverture
    setToast({ text: t(r.imported ? 'import.done' : 'open.done', { nodes, symbols }), warnings: r.warnings.map((w) => (typeof w === 'string' ? w : t(w.key, w.params))) });
  };

  /** État de l'enregistrement, affiché en permanence dans la barre (voir src/io/saveFlow.ts). */
  const [saveState, setSaveState] = useState<
    | { kind: 'saving' }
    | { kind: 'saved'; where: string; at: Date }
    | { kind: 'conflict'; copy: string }
    /** `auth` : connexion à refaire (seul un clic peut ouvrir la fenêtre) ; sinon, pas de réseau (reprise auto). */
    | { kind: 'pending'; where: string; auth?: boolean }
    | { kind: 'error'; message: string }
    | null
  >(null);
  /** Un envoi est en cours (clic ou reprise automatique) : jamais deux à la fois. */
  const sending = useRef(false);
  /** « Ouvrir avec Ampliplan » / « Nouveau » depuis Google Drive (paramètre `state` de l'adresse). */
  const [driveIntent, setDriveIntent] = useState<DriveIntent | null>(null);
  // Page d'accueil « Mes projets » : au lancement quand rien n'est ouvert (pas un lien Drive ni un transfert IA)
  const [homeOpen, setHomeOpen] = useState(
    () => !AI_INCOMING && typeof window !== 'undefined' && !new URLSearchParams(window.location.search).has('state') && !useStore.getState().fileName,
  );
  const [wizardKind, setWizardKind] = useState<'new' | 'existing' | null>(null);
  // Un projet chargé (ouvert, créé, récupéré) ferme la page d'accueil
  const loadSeq = useStore((st) => st.loadSeq);
  const firstSeq = useRef(loadSeq);
  useEffect(() => {
    if (loadSeq !== firstSeq.current) setHomeOpen(false);
  }, [loadSeq]);
  /** Fichier de l'appareil modifié ailleurs : choix de l'utilisateur (copie ou remplacement). */
  const [deviceConflict, setDeviceConflict] = useState<string | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  // Assistant : ouvert après la lecture d'une photo de tableau (src/assist/ui.ts) ou depuis le menu
  const [assistOpen, setAssistOpen] = useState(false);
  useEffect(() => {
    const on = () => setAssistOpen(true);
    window.addEventListener(ASSIST_EVENT, on);
    return () => window.removeEventListener(ASSIST_EVENT, on);
  }, []);
  /** Enregistrement resté en attente à la fermeture précédente. */
  const [resume, setResume] = useState<PendingSave | null>(null);

  /** Reprise : la dernière version locale de cet emplacement est rouverte, puis envoyée (toujours conditionnel). */
  const resumePending = async (p: PendingSave) => {
    setResume(null);
    if (!(await confirmDiscard())) return;
    try {
      const v = await latestVersion(p.key);
      if (!v) {
        clearPending(p.key);
        return;
      }
      s.loadProject(parseProject(v.data, p.name), p.fileName);
      useStore.setState({ dirty: true });
      location.current = p.loc;
      await save(false);
    } catch (e) {
      setToast({ text: errorText(e, t) });
    }
  };

  const whereLabel = (loc: Location) =>
    loc.kind === 'cloud' || loc.kind === 'folder' ? (loc.provider === 'gdrive' ? 'Google Drive' : loc.provider === 'onedrive' ? 'OneDrive' : 'Dropbox') : loc.kind === 'github' ? 'GitHub' : t('save.where.' + loc.kind);

  const saveDeps = (): SaveDeps => ({
    browserSave,
    cloudSave: async (...a) => (await import('./io/cloud')).cloudSave(...a),
    githubSave,
    githubToken: getGithubToken,
    githubSettings: loadGithubSettings,
    deviceSave: (project, fileName) => saveProject(project, fileName, false),
    folderSave: async (...a) => (await import('./io/cloudFolder')).folderSave(...a),
    addVersion,
    setPending,
    clearPending,
    newId: () => Math.random().toString(36).slice(2, 10),
    now: () => new Date(),
  });

  /** Brouillon de cet onglet supprimé dès que le projet est enregistré quelque part. */
  const dropDraft = () => void browserDelete(draftId()).catch(() => undefined);

  /** `quiet` : reprise automatique ; un nouvel échec réseau ne répète pas le message. */
  const applyOutcome = (r: SaveOutcome, projectAtSave: unknown, quiet = false) => {
    // Le projet a pu changer pendant l'envoi : il ne devient « enregistré » que s'il est resté identique
    const unchanged = useStore.getState().project === projectAtSave;
    switch (r.status) {
      case 'saved':
        location.current = r.loc;
        if (unchanged) s.markSaved(r.loc.kind === 'device' ? r.name : useStore.getState().fileName || r.name);
        setSaveState({ kind: 'saved', where: whereLabel(r.loc), at: new Date() });
        if (r.concurrentCopy) setToast({ text: t('save.concurrentCopy', { name: r.name, copy: r.concurrentCopy }) });
        dropDraft();
        break;
      case 'conflictCopy':
        location.current = r.loc;
        if (unchanged) s.markSaved(r.copyName);
        setSaveState({ kind: 'conflict', copy: r.copyName });
        setToast({ text: t('save.conflictCopy', { name: r.name, copy: r.copyName }) });
        dropDraft();
        break;
      case 'deviceConflict':
        setSaveState({ kind: 'conflict', copy: '' });
        setDeviceConflict(r.name);
        break;
      case 'pending':
        setSaveState({ kind: 'pending', where: whereLabel(r.loc) });
        if (!quiet) setToast({ text: t('save.pending', { where: whereLabel(r.loc) }) });
        break;
      case 'needsAuth':
        // Version gardée et envoi mémorisé : GitHub verrouillé → fenêtre de déverrouillage ; service en ligne →
        // le prochain clic sur « Enregistrer » ouvre la connexion (le navigateur l'exige après un clic).
        setSaveState({ kind: 'pending', where: whereLabel(r.loc), auth: true });
        if (r.loc.kind === 'github' && !getGithubToken()) setStorage('save');
        else setToast({ text: t(r.login ? 'save.needsLogin' : 'save.needsAuth', { where: whereLabel(r.loc) }) });
        break;
      case 'cancelled':
        setSaveState(null);
        break;
    }
  };

  /** Enregistrer : au même endroit que la dernière fois, sans jamais écraser une version modifiée ailleurs. */
  const save = async (saveAs = false) => {
    if (saveAs) {
      setStorage('save');
      return;
    }
    // Un envoi déjà en cours (reprise automatique, ou double clic) : pas de second envoi en parallèle, qui
    // prendrait le premier pour la modification d'un autre appareil.
    if (sending.current) return;
    // Demande de Google Drive (« Ouvrir avec », « Nouveau ») pas encore acceptée : l'emplacement n'est pas encore
    // le fichier ou le dossier Drive ; enregistrer maintenant proposerait l'appareil (écart S9). On renvoie au bandeau.
    if (driveIntent) {
      setToast({ text: t('driveOpen.answerFirst') });
      return;
    }
    sending.current = true;
    try {
      const st = useStore.getState();
      setSaveState({ kind: 'saving' });
      // Brouillon écrit d'abord : un enregistrement interrompu (fermeture, plantage, coupure) laisse toujours une
      // copie récupérable au prochain lancement, même si le fichier de destination est resté incomplet.
      await browserSave(draftId(), st.fileName || st.project.meta.title, st.project, 'any').catch(() => undefined);
      try {
        applyOutcome(await saveAt(location.current, st.project, st.fileName, saveDeps()), st.project);
      } catch (e) {
        setSaveState({ kind: 'error', message: errorText(e, t) });
        setToast({ text: errorText(e, t) });
      }
    } finally {
      sending.current = false;
    }
  };

  /** Fichier de l'appareil modifié ailleurs : enregistrer une copie (choix de l'emplacement), ou remplacer. */
  const resolveDeviceConflict = async (choice: 'copy' | 'overwrite') => {
    const name = deviceConflict ?? '';
    setDeviceConflict(null);
    const st = useStore.getState();
    try {
      if (choice === 'overwrite' && !(await askConfirm(t('save.overwriteConfirm', { name })))) return;
      const saved =
        choice === 'copy'
          ? await saveProject(st.project, st.fileName, true, { suggestedName: conflictName(name || st.fileName || 'projet') })
          : await saveProject(st.project, st.fileName, false, { force: true });
      if (!saved) return setSaveState(null);
      location.current = { kind: 'device' };
      if (useStore.getState().project === st.project) s.markSaved(saved);
      void addVersion(locationKey({ kind: 'device' }, saved), saved, st.project, 'save').catch(() => undefined);
      setSaveState({ kind: 'saved', where: t('save.where.device'), at: new Date() });
      dropDraft();
    } catch (e) {
      setSaveState({ kind: 'error', message: errorText(e, t) });
    }
  };

  // Enregistrement en attente (pas de réseau) : repris automatiquement, au retour de la connexion et à intervalles
  // croissants (src/io/retry.ts), toujours de façon conditionnelle (un conflit donne une copie, jamais un
  // écrasement). Pas de reprise automatique quand la connexion au service est à refaire : seul un clic peut ouvrir
  // la fenêtre de connexion.
  const pendingAuth = saveState?.kind === 'pending' && !!saveState.auth;
  useEffect(() => {
    if (saveState?.kind !== 'pending' || pendingAuth) return;
    return startRetries(async () => {
      if (sending.current) return true; // un envoi lancé par un clic est en cours : on réessaiera plus tard
      sending.current = true;
      const st = useStore.getState();
      try {
        const r = await saveAt(location.current, st.project, st.fileName, saveDeps());
        applyOutcome(r, st.project, true);
        if (r.status === 'saved') setToast({ text: t('save.retried', { where: whereLabel(r.loc) }) });
        return r.status === 'pending';
      } catch (e) {
        setSaveState({ kind: 'error', message: errorText(e, t) });
        return false;
      } finally {
        sending.current = false;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveState?.kind, pendingAuth]);

  // Raccourcis clavier
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as Element).tagName);
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && key === 'y' && !typing) {
        e.preventDefault();
        s.redo();
      } else if (mod && key === 's') {
        e.preventDefault();
        save(e.shiftKey);
      } else if (mod && key === 'p') {
        e.preventDefault();
        setPrintOpen(true);
      } else if (mod && key === 'o') {
        e.preventDefault();
        open([FILE_EXT, ...LEGACY_EXTS, '.json', '.trik', '.vschema', '.eds', '.draadwijs', '.zip'].join(','));
      } else if (mod && (key === 'c' || key === 'x' || key === 'v') && !typing && s.view === 'unifilar' && !window.getSelection()?.toString()) {
        // Couper, copier, coller des éléments de l'unifilaire (presse-papiers interne, voir src/ui/clip.ts)
        e.preventDefault();
        if (key === 'c') copyNow();
        else if (key === 'x') cutNow();
        else if (s.clipboard) pasteNow();
        else useStore.setState({ dropNote: { key: 'drop.none' } });
      } else if (e.key === 'Delete' && !typing && s.selectedId) s.remove(s.selectedId);
      else if (e.key === 'Delete' && !typing && group.length > 1 && (s.view === 'unifilar' || s.view === 'board')) {
        // Sélection multiple de l'unifilaire ou du tableau (le plan traite la sienne) : une étape d'annulation
        const ids = group;
        s.applyProject((p) => removeMany(p, ids));
        useNodeGroup.getState().clear();
      } else if (e.key === 'Escape') {
        s.startPlacing(null);
        s.cancelCut();
        useNodeGroup.getState().clear();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Avertir avant de fermer avec des modifications
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      // Rechargement pour une nouvelle version : le brouillon vient d'être gardé (src/ui/UpdateBanner.tsx)
      if (useStore.getState().dirty && !isReloadingForUpdate()) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, []);

  // Bureau : la fenêtre Tauri n'affiche pas l'avertissement de beforeunload (écart O10) ; la fermeture est
  // interceptée côté Rust, qui doit connaître l'état du projet et le texte dans la langue choisie. Le brouillon
  // reste de toute façon gardé (récupération au prochain lancement).
  const dirtyNow = useStore((s) => s.dirty);
  const langNow = useStore((s) => s.lang);
  useEffect(() => {
    if (!isDesktop) return;
    syncCloseWarning(closeWarningArgs(dirtyNow, useStore.getState().t)).catch(() => undefined);
  }, [dirtyNow, langNow]);

  // Bureau, une fenêtre par projet (src-tauri/src/launch_file.rs) : Rust connaît le fichier de chaque fenêtre (un
  // double-clic sur ce fichier la ramène) et sait si elle n'a encore rien chargé ni modifié (elle peut alors
  // accueillir le prochain projet double-cliqué)
  const reportWindow = () => {
    if (!isDesktop) return;
    const st = useStore.getState();
    reportWindowFile(currentDesktopPath(), st.loadSeq === firstSeq.current && !st.dirty).catch(() => undefined);
  };
  const fileNameNow = useStore((st) => st.fileName);
  useEffect(reportWindow, [loadSeq, dirtyNow, fileNameNow]);
  // Chemin changé sans autre changement visible (« Enregistrer sous » dans un autre dossier, même nom)
  useEffect(() => {
    onOpenedPathChange(reportWindow);
    return () => onOpenedPathChange(null);
  }, []);

  // Bureau : projet double-cliqué dans le système (extensions .ampliplan et .voltaplan associées à l'installation) ;
  // au lancement, et sur macOS aussi quand l'application est déjà ouverte (évènement envoyé par Rust)
  useEffect(() => {
    if (!isDesktop) return;
    let stop: (() => void) | undefined;
    let gone = false;
    // Écoute d'abord, puis lecture du fichier en attente : un fichier envoyé par macOS pendant l'initialisation
    // n'est jamais perdu (il est soit déjà en attente, soit annoncé par l'évènement)
    onDesktopLaunchFile(() => void openLaunched())
      .then((un) => (gone ? un() : (stop = un)))
      .catch(() => undefined)
      .finally(() => {
        if (!gone) void openLaunched();
      });
    return () => {
      gone = true;
      stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois au lancement
  }, []);

  useEffect(() => {
    document.title = `${s.dirty ? '• ' : ''}${s.project.meta.title || APP_NAME} — ${APP_NAME}`;
  }, [s.dirty, s.project.meta.title]);

  const [aiOpen, setAiOpen] = useState(false);
  // Configuration IA reçue par un lien « …#ia=… » (QR code scanné sur un autre appareil) : fenêtre IA ouverte
  const aiIncoming = AI_INCOMING;
  useEffect(() => {
    if (aiIncoming) setAiOpen(true);
  }, [aiIncoming]);
  const aiUnlocked = useAiUnlocked();
  const [printOpen, setPrintOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [storage, setStorage] = useState<'open' | 'save' | null>(null);
  /** Projet à rouvrir après une mise à jour (src/io/updateResume.ts), noté avant le rechargement. */
  const [resumeAfterUpdate] = useState(takeUpdateResume);
  const [recover, setRecover] = useState<{ id: string; name: string; updated: string; data: string; others: number } | null>(null);

  // Google Drive → Ampliplan : demande lue une fois au démarrage, retirée de l'adresse, traitée après un clic
  useEffect(() => {
    const inUrl = /[?&]state=/.test(window.location.search);
    // Demande encore sans réponse dans cet onglet (rechargement, ex. « Recharger » d'une mise à jour : écart S10)
    let pending = false;
    try {
      pending = !!sessionStorage.getItem(STORAGE_PREFIX + 'driveIntent');
    } catch {
      /* stockage refusé */
    }
    if (!inUrl && !pending) return;
    void import('./io/driveOpenWith').then((m) => {
      const intent = m.takeDriveIntent();
      // Demande présente mais non reconnue : on le dit, au lieu d'ouvrir l'application comme si de rien n'était
      if (intent) setDriveIntent(intent);
      else if (inUrl) setToast({ text: t('driveOpen.unrecognized') });
    });
    // Une seule fois, au démarrage (la demande est retirée de l'adresse dès sa lecture)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Brouillon automatique dans le navigateur, un par onglet (toutes les 20 s s'il y a des modifications, et quand
  // l'onglet passe en arrière-plan ou se ferme). Au démarrage, les brouillons d'onglets fermés ou interrompus
  // (plantage, batterie, mise à jour) sont proposés à la récupération ; ceux d'onglets encore ouverts ne le sont pas.
  useEffect(() => {
    const stopBeat = startTabHeartbeat();
    // Mise à jour demandée depuis le bandeau : le projet est rouvert tel quel, sans rien demander
    const reopen = async () => {
      if (!resumeAfterUpdate) return;
      const r = await loadUpdateResume(resumeAfterUpdate);
      const st = useStore.getState();
      // Un autre projet ouvert entre-temps : ne pas le remplacer, le brouillon est proposé à la récupération
      if (!r || st.dirty || st.loadSeq !== firstSeq.current) return;
      resetHandle();
      st.loadProject(r.project, resumeAfterUpdate.fileName);
      st.setView(resumeAfterUpdate.view);
      useStore.setState({ dirty: r.dirty });
      location.current = resumeAfterUpdate.loc;
      setToast({ text: st.t(r.dirty ? 'app.updatedDirty' : 'app.updated'), brief: !r.dirty });
      await settleUpdateResume(resumeAfterUpdate, useStore.getState().project, r.dirty);
    };
    reopen()
      .catch(() => undefined)
      .then(orphanDrafts)
      .then((list) => {
        const e = list[0];
        if (e) setRecover({ id: e.id, name: e.name, updated: e.updated, data: e.data, others: list.length - 1 });
      })
      .catch(() => undefined);
    // Enregistrements restés en attente à la fermeture (pas de réseau, reconnexion) : proposés à la reprise
    setResume(listPending()[0] ?? null);
    // Échec (stockage plein, navigation privée) : signalé une fois, de nouveau seulement après un brouillon réussi
    let draftWarned = false;
    const keepDraft = () => {
      const st = useStore.getState();
      if (!st.dirty) return;
      browserSave(draftId(), st.fileName || st.project.meta.title, st.project, 'any').then(
        () => {
          draftWarned = false;
        },
        (e: unknown) => {
          if (draftWarned) return;
          draftWarned = true;
          setToast({ text: st.t('draft.saveFailed', { reason: errorText(e, st.t) }) });
        },
      );
    };
    const id = setInterval(keepDraft, 20000);
    const onHide = () => document.visibilityState === 'hidden' && keepDraft();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', keepDraft);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', keepDraft);
      stopBeat();
    };
  }, [resumeAfterUpdate]);
  const showSide = s.view === 'unifilar' || s.view === 'plan' || s.view === 'board';
  useEffect(() => {
    if (!s.dirty && s.fileName) rememberRecent(useStore.getState().project, s.fileName, location.current);
  }, [s.dirty, s.fileName, s.loadSeq, s.project.meta.status]);

  const createProject = (p: import('./model/types').Project, note?: string) => {
    resetHandle();
    location.current = { kind: 'device' };
    s.loadProject(p, '');
    setSaveState(null);
    setWizardKind(null);
    setHomeOpen(false);
    if (p.meta.installationKind === 'existing') {
      s.setView('board');
      setToast({ text: [t('assist.newSurveyHelp'), note].filter(Boolean).join(' ') });
    } else {
      s.setView('unifilar');
      if (note) setToast({ text: note });
    }
  };

  const openRecent = async (e: RecentEntry) => {
    if (!(await confirmDiscard())) return;
    if (e.loc.kind === 'browser') {
      try {
        const latest = beginOpen();
        const entry = await browserLoad(e.loc.id);
        if (!latest()) return;
        if (!entry) {
          forgetRecent(e.key);
          setToast({ text: t('home.notFound', { name: e.title }) });
          return;
        }
        resetHandle();
        const opened = parseProjectChecked(entry.data, entry.name);
        s.loadProject(opened.project, entry.name);
        location.current = { kind: 'browser', id: entry.id, rev: entry.rev };
        setSaveState(null);
        // Remarques d'ouverture (ex. gamme compacte cochée sur un ancien tableau)
        if (opened.warnings.length) setToast({ text: entry.name, warnings: opened.warnings.map((w) => t(w.key, w.params)) });
      } catch (err) {
        setToast({ text: errorText(err, t) });
      }
      return;
    }
    if (e.loc.kind === 'device') {
      // Téléphone : la copie gardée s'ouvre directement ; sans copie complète, le fichier est redemandé
      if (!isDesktop && isCoarsePointer()) {
        const latest = beginOpen();
        const copy = await loadDeviceCopy(e.name);
        if (!latest()) return;
        if (copy) {
          resetHandle();
          s.loadProject(copy.project, e.name);
          location.current = { kind: 'device' };
          setSaveState(null);
          setToast({ text: t('home.deviceCopy', { date: new Date(copy.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) }), warnings: copy.warnings.map((w) => t(w.key, w.params)), brief: true });
          return;
        }
      }
      setToast({ text: t('home.reopenDevice', { name: e.name }) });
      void open([FILE_EXT, ...LEGACY_EXTS, '.json', '.trik', '.vschema', '.eds', '.draadwijs', '.zip'].join(','));
      return;
    }
    setToast({ text: t('home.reopenCloud', { name: e.name, where: whereLabel(e.loc) }) });
    setStorage('open');
  };

  return (
    <NoticeHost.Provider value={noticeEl}>
    <div className="app">
      <header className="toolbar">
        <button type="button" className="brand" title={t('menu.home')} aria-label={t('menu.home')} onClick={() => setHomeOpen(true)}>
          <img className="logo" src="./favicon.svg" alt="" width={22} height={22} /> <span className="brand-name">{APP_NAME}</span>
        </button>
        <FileMenu
          actions={[
            { label: t('menu.home'), run: () => setHomeOpen(true) },
            {
              label: t('menu.new'),
              run: () => {
                void confirmDiscard().then((ok) => ok && setWizardKind('new'));
              },
            },
            {
              label: t('menu.newSurvey'),
              run: () => {
                void confirmDiscard().then((ok) => ok && setWizardKind('existing'));
              },
            },
            { label: t('menu.open'), shortcut: 'Ctrl+O', run: () => setStorage('open') },
            { label: t('menu.import'), run: () => open(IMPORT_ACCEPT) },
            { label: t('menu.save'), shortcut: 'Ctrl+S', run: () => save(false), separatorBefore: true },
            { label: t('menu.saveAs'), shortcut: t('menu.saveAsShortcut'), run: () => save(true) },
            { label: t('menu.versions'), run: () => setVersionsOpen(true) },
            { label: t('menu.assistant'), run: () => setAssistOpen(true), separatorBefore: true },
            { label: t('menu.print'), shortcut: 'Ctrl+P', run: () => setPrintOpen(true), separatorBefore: true },
          ]}
        />
        {/* Enregistrer reste visible : action fréquente, en bleu quand il y a des modifications non enregistrées */}
        {/* Barre compacte : disquette au lieu du mot (styles.css), le mot reste lu et en infobulle ; la couleur
            « modifications à enregistrer » est gardée */}
        <button onClick={() => save(false)} className={'save-button' + (s.dirty ? ' primary' : '')} title={t('menu.save') + ' (Ctrl+S)'} aria-label={t('menu.save')}>
          <Save className="save-icon" />
          <span className="save-label">{t('menu.save')}</span>
        </button>
        {/* Petit écran : ces actions secondaires passent dans le menu « ⋯ » (ToolbarMore, en fin de barre) */}
        <button onClick={() => setSyncOpen(true)} title={t('sync.help')} className="wide-only">
          <RefreshCw /> {t('sync.button')}
        </button>
        <span className="sep wide-only" />
        {/* Annuler et Rétablir restent dans la barre au doigt (téléphone, tablette : pas de Ctrl+Z) ; sur un
            téléphone étroit, Rétablir passe dans le menu « ⋯ » (styles.css, `.redo-button`) */}
        <button onClick={s.undo} disabled={!s.past.length} title={t('menu.undo') + ' (Ctrl+Z)'} className="undo-button" aria-label={t('menu.undo')}>
          <Undo2 />
        </button>
        <button onClick={s.redo} disabled={!s.future.length} title={t('menu.redo') + ' (Ctrl+Y)'} className="redo-button" aria-label={t('menu.redo')}>
          <Redo2 />
        </button>
        <span className="sep wide-only" />
        <ViewTabs errors={errors} warnings={warnings} onPick={() => setHomeOpen(false)} />
        <span className="grow" />
        <span className="file-name" title={s.fileName}>
          {s.fileName || s.project.meta.title}
          {s.dirty ? ' •' : ''}
        </span>
        {saveState && (
          <span
            className={'save-state ' + saveState.kind + (saveState.kind === 'saved' && s.dirty ? ' outdated' : '')}
            role="status"
            title={saveState.kind === 'error' ? saveState.message : saveState.kind === 'conflict' && saveState.copy ? saveState.copy : undefined}
          >
            {saveState.kind === 'saving' && t('save.state.saving')}
            {saveState.kind === 'saved' && <Check />}
            {saveState.kind === 'saved' && (
              <span className="save-text"> {t('save.state.saved', { where: saveState.where, time: saveState.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}</span>
            )}
            {saveState.kind === 'conflict' && <><TriangleExclamationPoint /> {t('save.state.conflict')}</>}
            {saveState.kind === 'pending' && <><Pause /> {t('save.state.pending', { where: saveState.where })}</>}
            {saveState.kind === 'error' && <><X /> {t('save.state.error')}</>}
          </span>
        )}
        <OfflineBadge />
        {/* R2 : reconnexion au service du projet courant avant l'expiration de la session (src/io/reconnect.ts) */}
        <ReconnectBadge
          getProvider={() => (location.current.kind === 'cloud' || location.current.kind === 'folder' ? location.current.provider : null)}
          onReconnected={() => {
            // Un enregistrement attendait cette connexion : il part maintenant, sans autre clic
            if (saveState?.kind === 'pending' && saveState.auth) void save(false);
          }}
        />
        <button
          onClick={() => setAiOpen(true)}
          className={'wide-only' + (aiUnlocked ? ' ai-on' : '')}
          title={aiUnlocked ? `${t('ai.title')} — ${t('ai.on')}` : t('ai.title')}
        >
          <Sparkles /> {t('ai.button')}
        </button>
        <select className="wide-only" value={s.lang} onChange={(e) => s.setLang(e.target.value as Lang)} aria-label="Langue">
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <ThemeChoice button />
        <ToolbarMore
          actions={[
            { label: t('menu.redo'), icon: <Redo2 />, shortcut: 'Ctrl+Y', run: s.redo, disabled: !s.future.length },
            { label: t('sync.button'), icon: <RefreshCw />, run: () => setSyncOpen(true) },
            { label: t('ai.button') + (aiUnlocked ? ` — ${t('ai.on')}` : ''), icon: <Sparkles />, run: () => setAiOpen(true) },
          ]}
        >
          <label className="toolbar-more-lang">
            {t('menu.language')}
            <select value={s.lang} onChange={(e) => s.setLang(e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <ThemeChoice />
          <div className="menu-sep" />
          <LegalLinks menu onAbout={() => setAboutOpen(true)} />
        </ToolbarMore>
      </header>

      {aiOpen && <AiSettingsDialog incoming={aiIncoming} onClose={() => setAiOpen(false)} />}
      {printOpen && <PrintDialog onClose={() => setPrintOpen(false)} />}
      {syncOpen && <SyncDialog onClose={() => setSyncOpen(false)} />}
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      <AppDialogHost />
      {storage && (
        <StorageDialog
          mode={storage}
          onClose={() => setStorage(null)}
          onDevice={() => {
            if (storage === 'open') void open([FILE_EXT, ...LEGACY_EXTS, '.json', '.trik', '.vschema', '.eds', '.draadwijs', '.zip'].join(','));
            else
              void saveProject(useStore.getState().project, useStore.getState().fileName, true)
                .then((name) => {
                  if (name) {
                    location.current = { kind: 'device' };
                    s.markSaved(name);
                    void addVersion(locationKey({ kind: 'device' }, name), name, useStore.getState().project, 'save').catch(() => undefined);
                    setSaveState({ kind: 'saved', where: t('save.where.device'), at: new Date() });
                    dropDraft();
                  }
                })
                .catch((e) => setToast({ text: errorText(e, t) }));
          }}
          onOpened={async (p, name, loc, warnings) => {
            if (!(await confirmDiscard())) return;
            s.loadProject(p, name);
            location.current = loc;
            setSaveState(null);
            if (warnings?.length) setToast({ text: name, warnings: warnings.map((w) => t(w.key, w.params)) });
          }}
          onSaved={(name, loc) => {
            location.current = loc;
            s.markSaved(name);
            void addVersion(locationKey(loc, name), name, useStore.getState().project, 'save').catch(() => undefined);
            setSaveState({ kind: 'saved', where: whereLabel(loc), at: new Date() });
            dropDraft();
          }}
        />
      )}
      {assistOpen && <AssistPanel onClose={() => setAssistOpen(false)} />}
      {versionsOpen && (
        <VersionsDialog
          onClose={() => setVersionsOpen(false)}
          onOpened={(text) => {
            resetHandle();
            location.current = { kind: 'device' };
            setSaveState(null);
            setToast({ text });
          }}
        />
      )}
      {deviceConflict !== null && (
        <Notice role="alertdialog">
          {t('save.deviceConflict', { name: deviceConflict })}{' '}
          <button className="primary" onClick={() => void resolveDeviceConflict('copy')}>
            {t('save.saveCopy')}
          </button>{' '}
          <button className="danger" onClick={() => void resolveDeviceConflict('overwrite')}>
            {t('save.overwrite')}
          </button>{' '}
          <button
            onClick={() => {
              setDeviceConflict(null);
              setSaveState(null);
            }}
          >
            {t('save.cancel')}
          </button>
        </Notice>
      )}
      <UpdateBanner getLocation={() => location.current} />
      {resume && (
        <Notice>
          {t('save.resumePending', { name: resume.name, where: whereLabel(resume.loc), date: new Date(resume.at).toLocaleString() })}{' '}
          <button className="primary" onClick={() => void resumePending(resume)}>
            {t('save.resume')}
          </button>{' '}
          <button onClick={() => setResume(null)}>{t('save.later')}</button>
        </Notice>
      )}
      {driveIntent && (
        <DriveOpenPrompt
          intent={driveIntent}
          confirmDiscard={confirmDiscard}
          onClose={() => {
            // Réponse donnée (ouvert, créé ou annulé) : plus de reprise au rechargement
            setDriveIntent(null);
            void import('./io/driveOpenWith').then((m) => m.clearPendingDriveIntent());
          }}
          onOpened={(p, name, loc, notes) => {
            resetHandle();
            s.loadProject(p, name);
            location.current = loc;
            setSaveState(null);
            setToast({ text: t('driveOpen.opened', { name }), warnings: notes });
          }}
          onCreate={(loc) => {
            resetHandle();
            s.loadProject(emptyProject(), '');
            location.current = loc;
            setSaveState(null);
            setToast({ text: t('driveOpen.created') });
          }}
        />
      )}
      {recover && (
        <Notice>
          {t('storage.recover', { name: recover.name, date: new Date(recover.updated).toLocaleString() })}
          {recover.others > 0 && <> {t('storage.recoverMore', { n: recover.others })}</>}{' '}
          <button
            onClick={() => {
              try {
                s.loadProject(parseProject(recover.data), recover.name);
                // Récupéré : non enregistré tant que l'utilisateur ne l'a pas fait ; le brouillon devient celui de cet onglet
                useStore.setState({ dirty: true });
                resetHandle();
                location.current = { kind: 'device' };
                void browserSave(draftId(), recover.name, useStore.getState().project, 'any')
                  .then(() => browserDelete(recover.id))
                  .catch(() => undefined);
              } catch (e) {
                setToast({ text: errorText(e, t) });
              }
              setRecover(null);
            }}
          >
            {t('storage.recoverYes')}
          </button>{' '}
          <button
            onClick={() => {
              // Mis de côté, jamais supprimé : le brouillon rejoint les versions locales
              const r = recover;
              void (async () => {
                try {
                  await addVersion(`draft:${r.name}`, r.name, parseProject(r.data), 'pending');
                  await browserDelete(r.id);
                } catch {
                  /* brouillon illisible : laissé en place */
                }
              })();
              setRecover(null);
            }}
          >
            {t('storage.recoverNo')}
          </button>
        </Notice>
      )}
      {wizardKind && <NewProjectWizard initialKind={wizardKind} onClose={() => setWizardKind(null)} onCreate={createProject} />}
      {homeOpen ? (
        <HomeScreen
          canClose={!!s.fileName || s.dirty}
          onClose={() => setHomeOpen(false)}
          onNew={(k) => {
            void confirmDiscard().then((ok) => ok && setWizardKind(k));
          }}
          onOpenFile={() => void open([FILE_EXT, ...LEGACY_EXTS].join(','))}
          onOpenStorage={() => setStorage('open')}
          onImport={() => void open(IMPORT_ACCEPT)}
          onOpenRecent={(e) => void openRecent(e)}
          whereLabel={(e) => whereLabel(e.loc)}
        />
      ) : (
      <main className={showSide ? 'with-side' : ''}>
        {showSide && (
          <SidePanels tree={<TreePanel />} props={<PropsPanel />} palette={<ElementsPanel />} />
        )}
        <section className="content">
          {s.view === 'unifilar' && <UnifilarView />}
          {s.view === 'plan' && <PlanView />}
          {s.view === 'board' && <BoardView />}
          {s.view === 'bom' && <BomPanel />}
          {s.view === 'project' && <ProjectPanel />}
          {s.view === 'check' && <CheckPanel />}
        </section>
      </main>
      )}
      <div className="notices" ref={setNoticeEl} aria-live="polite" />
      <TouchHelp />
      <LegalFooter onAbout={() => setAboutOpen(true)} />

      {toast && <ResultNotice text={toast.text} warnings={toast.warnings} brief={toast.brief} onClose={() => setToast(null)} />}
    </div>
    </NoticeHost.Provider>
  );
}
