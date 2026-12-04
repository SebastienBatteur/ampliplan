/** Nouveau projet : prise de terre d'un relevé (présente, absente, inconnue) et documents joints dès la création. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../src/store';
import { walk } from '../src/model/tree';
import { checkProject } from '../src/rules';
import { NewProjectWizard } from '../src/ui/NewProjectWizard';
import type { Project } from '../src/model/types';

vi.mock('../src/io/projectData', async (orig) => {
  const real = await orig<typeof import('../src/io/projectData')>();
  return { ...real, assetSession: { ...real.assetSession, store: { add: async () => ({ sha256: 'c'.repeat(64) }) } } };
});

// Lecture du compteur tenue en attente par le test
let meterDone: ((supply: string, breakerA?: number) => void) | undefined;
vi.mock('../src/ocr/meter', () => ({
  readMeter: () => new Promise((resolve) => (meterDone = (supply, breakerA) => resolve({ plate: { supply, breakerA } }))),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
URL.createObjectURL ??= () => 'blob:aperçu';
URL.revokeObjectURL ??= () => undefined;

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

function mount(kind: 'new' | 'existing', onCreate: (p: Project, note?: string) => void) {
  meterDone = undefined;
  act(() => useStore.getState().setLang('fr'));
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<NewProjectWizard initialKind={kind} onClose={() => undefined} onCreate={onCreate} />));
  return host;
}

function choose(el: HTMLSelectElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, value);
  act(() => void el.dispatchEvent(new Event('change', { bubbles: true })));
}
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;
const next = (el: HTMLElement, n: number) => {
  for (let i = 0; i < n; i++) act(() => button(el, 'Suivant').click());
};
const earthSelect = (el: HTMLElement) => [...el.querySelectorAll('label')].find((l) => l.textContent?.startsWith('Prise de terre'))!.querySelector('select')!;
const kinds = (p: Project) => [...walk(p.roots)].map((x) => x.node.kind);

async function createWith(kind: 'new' | 'existing', setup: (el: HTMLElement) => void = () => undefined) {
  let out: { p: Project; note?: string } | undefined;
  const el = mount(kind, (p, note) => (out = { p, note }));
  setup(el);
  await act(async () => button(el, 'Créer le projet').click());
  return out!;
}

describe('Nouveau relevé : prise de terre', () => {
  it('présente : barrette et prise de terre au tableau principal', async () => {
    const { p } = await createWith('existing', (el) => {
      next(el, 4);
      choose(earthSelect(el), 'present');
    });
    expect(kinds(p)).toEqual(expect.arrayContaining(['earthBar', 'earth']));
    expect(p.meta.survey?.earth).toBe('present');
    expect(checkProject(p).some((f) => f.ruleId === 'R-EARTH-MISSING')).toBe(false);
  });

  it('absente : retenue comme constat, rien de dessiné', async () => {
    const { p } = await createWith('existing', (el) => {
      next(el, 4);
      choose(earthSelect(el), 'absent');
    });
    expect(kinds(p)).not.toContain('earth');
    expect(p.meta.survey?.earth).toBe('absent');
  });

  it('sans réponse : inconnue (rien de supposé)', async () => {
    const { p } = await createWith('existing', (el) => next(el, 4));
    expect(kinds(p)).not.toContain('earth');
    expect(p.meta.survey?.earth).toBeUndefined();
  });

  it('installation neuve : pas de question, la terre est prévue comme avant', async () => {
    const { p } = await createWith('new', (el) => {
      next(el, 4);
      expect([...el.querySelectorAll('label')].some((l) => l.textContent?.startsWith('Prise de terre'))).toBe(false);
    });
    expect(kinds(p)).toEqual(expect.arrayContaining(['earthBar', 'earth']));
  });
});

describe('Nouveau projet : documents', () => {
  it('fichier déposé, type choisi, gardé avec le dossier', async () => {
    const { p, note } = await createWith('existing', (el) => {
      next(el, 1);
      const input = el.querySelector('input[type=file]') as HTMLInputElement;
      const file = new File(['%PDF-1.4'], 'ancien.pdf', { type: 'application/pdf' });
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      act(() => void input.dispatchEvent(new Event('change', { bubbles: true })));
      const type = el.querySelector('select[aria-label="Type du fichier ancien.pdf"]') as HTMLSelectElement;
      // Un PDF est proposé comme plan ; l'utilisateur dit que c'est l'ancien schéma
      expect(type.value).toBe('plan');
      choose(type, 'oldSchema');
      next(el, 3);
    });
    expect(p.evidence?.sources).toEqual([expect.objectContaining({ kind: 'oldSchema', label: 'ancien.pdf', sha256: 'c'.repeat(64) })]);
    expect(note).toContain('1 document(s) gardé(s)');
  });
});

describe('Nouveau projet : lectures en cours', () => {
  const drop = (el: HTMLElement, file: File) => {
    const input = el.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    act(() => void input.dispatchEvent(new Event('change', { bubbles: true })));
  };

  it('photo du compteur retirée pendant sa lecture : le réseau lu est ignoré', async () => {
    let created: Project | undefined;
    const el = mount('existing', (p) => (created = p));
    next(el, 1);
    drop(el, new File(['x'], 'compteur.jpg', { type: 'image/jpeg' }));
    await act(async () => undefined);
    expect(meterDone).toBeDefined();
    act(() => (el.querySelector('button[aria-label="Retirer compteur.jpg"]') as HTMLButtonElement).click());
    await act(async () => meterDone!('3N x 400V ~ 50Hz'));
    next(el, 3);
    await act(async () => button(el, 'Créer le projet').click());
    expect(created!.meta.supply).toBe('');
  });

  it('photo du compteur gardée : le réseau lu est proposé', async () => {
    let created: Project | undefined;
    const el = mount('existing', (p) => (created = p));
    next(el, 1);
    drop(el, new File(['x'], 'compteur.jpg', { type: 'image/jpeg' }));
    await act(async () => undefined);
    await act(async () => meterDone!('3N x 400V ~ 50Hz'));
    next(el, 3);
    // Étape Alimentation pré-remplie, modifiable
    expect((el.querySelector('select') as HTMLSelectElement).value).toBe('3N x 400V ~ 50Hz');
    await act(async () => button(el, 'Créer le projet').click());
    expect(created!.meta.supply).toBe('3N x 400V ~ 50Hz');
  });

  it('disjoncteur de branchement lu sur la photo : courant du branchement pré-rempli', async () => {
    let created: Project | undefined;
    const el = mount('existing', (p) => (created = p));
    next(el, 1);
    drop(el, new File(['x'], 'compteur.jpg', { type: 'image/jpeg' }));
    await act(async () => undefined);
    await act(async () => meterDone!('2 x 230V ~ 50Hz', 40));
    expect(el.textContent).toContain('Disjoncteur de branchement lu : 40 A');
    next(el, 3);
    expect(el.textContent).toContain('Disjoncteur de branchement lu sur la photo : 40 A');
    await act(async () => button(el, 'Créer le projet').click());
    expect(created!.meta.mainCurrent).toBe(40);
  });

  it('assistant fermé pendant la lecture des fichiers : aucun projet créé', async () => {
    const onCreate = vi.fn();
    const el = mount('existing', onCreate);
    next(el, 1);
    drop(el, new File(['%PDF-1.4'], 'ancien.pdf', { type: 'application/pdf' }));
    choose(el.querySelector('select[aria-label="Type du fichier ancien.pdf"]') as HTMLSelectElement, 'oldSchema');
    next(el, 3);
    act(() => button(el, 'Créer le projet').click());
    act(() => root!.unmount());
    root = null;
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(onCreate).not.toHaveBeenCalled();
  });
});

// Tests d'origine de ce fichier (ADR-0010, décision 8) : un relevé créé sans passer par l'étape Alimentation n'a ni
// réseau ni courant de branchement supposés ; une conception garde les valeurs proposées.
function createNow(kind: 'new' | 'existing'): Project {
  let created: Project | undefined;
  const el = mount(kind, (p) => (created = p));
  act(() => button(el, 'Créer maintenant').click());
  return created!;
}

describe('Assistant nouveau projet : réseau', () => {
  it('relevé créé tout de suite : réseau et courant du branchement inconnus', () => {
    const p = createNow('existing');
    expect(p.meta.installationKind).toBe('existing');
    expect(p.meta.supply).toBe('');
    expect(p.meta.mainCurrent).toBeUndefined();
  });

  it('conception créée tout de suite : valeurs proposées (inchangé)', () => {
    const p = createNow('new');
    expect(p.meta.installationKind).toBe('new');
    expect(p.meta.supply).toMatch(/230V/);
    expect(p.meta.mainCurrent).toBe(40);
  });
});
