/**
 * Point 10 de la revue du 29/11/2026 : une valeur non confirmée (photo, import, proposition) est marquée « ? »
 * partout où elle est montrée, pas seulement dans l'unifilaire : panneau de propriétés, dessin du tableau, liste du
 * matériel (et son export CSV).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PropsPanel } from '../src/ui/PropsPanel';
import { deviceText } from '../src/ui/BoardView';
import { useStore } from '../src/store';
import { billOfMaterials, bomCsv } from '../src/bom/bom';
import { emptyEvidence } from '../src/assist/evidence';
import { createNode, emptyProject } from '../src/model/tree';
import type { Project } from '../src/model/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  act(() => useStore.getState().select(null));
});

const t = (k: string) => k;

/** Deux disjoncteurs identiques ; le calibre du premier est lu sur une photo (non confirmé). */
function project(): { p: Project; read: string; typed: string } {
  const p = emptyProject();
  p.meta.installationKind = 'existing';
  p.meta.installationDate = '1998-01-01';
  const group = p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0];
  const a = createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N' });
  const b = createNode('protection', { device: 'mcb', ratedCurrent: 16, curve: 'C', poles: '1P+N' });
  group.children.push(a, b);
  p.evidence = { ...emptyEvidence(), provenance: [{ nodeId: a.id, prop: 'ratedCurrent', basis: 'observed', observations: [], confidence: 0.8, at: '2026-11-29T10:00:00.000Z' }] };
  return { p, read: a.id, typed: b.id };
}

describe('marques « ? » hors de l’unifilaire', () => {
  it('dessin du tableau : calibre non confirmé marqué, calibre saisi non marqué', () => {
    const { p, read, typed } = project();
    const find = (id: string) => p.roots[0].children[0].children[0].children[0].children.find((c) => c.kind === 'protection')!.children[0].children.find((c) => c.id === id)!;
    expect(deviceText(find(read), new Set(['ratedCurrent']))).toEqual(['C16A ?']);
    expect(deviceText(find(typed))).toEqual(['C16A']);
  });

  it('liste du matériel et CSV : la ligne non confirmée est séparée et marquée', () => {
    const { p } = project();
    const lines = billOfMaterials(p, new Map(), 'fr', t).filter((l) => l.cat === 'protection' && l.desc.includes('16'));
    expect(lines.length).toBe(2);
    expect(lines.filter((l) => l.desc.endsWith(' ?')).length).toBe(1);
    expect(bomCsv(lines, t)).toContain(' ?');
  });

  it('panneau de propriétés : le champ non confirmé est marqué, les autres non', () => {
    const { p, read } = project();
    act(() => {
      useStore.getState().setLang('fr');
      useStore.getState().loadProject(p, 'essai.ampliplan');
      useStore.getState().select(read);
    });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<PropsPanel />));
    const marked = [...host.querySelectorAll('.field.uncertain')].map((x) => x.textContent ?? '');
    expect(marked.length).toBe(1);
    expect(marked[0]).toMatch(/calibre|courant/i);
  });
});
