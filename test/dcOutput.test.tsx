/** Transformateur à sortie continue (alimentation AC → DC sur rail) : signe « ═ » sur l'unifilaire, liste du matériel. */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { billOfMaterials } from '../src/bom/bom';
import { translate } from '../src/i18n';
import { computeNumbering, createNode, emptyProject } from '../src/model/tree';
import { realBoards } from '../src/plan/roomWiring';
import { Symbol } from '../src/unifilar/symbols';

const t = (k: string, p?: Record<string, string | number>) => translate('fr', k, p);

describe('sortie en courant continu', () => {
  it('unifilaire : trait plein et trait interrompu seulement avec la sortie continue', () => {
    const draw = (dcOutput: boolean) =>
      renderToStaticMarkup(<svg><Symbol node={createNode('transformer', { uPrimary: 230, uSecondary: 24, power: 60, dcOutput })} orient="h" /></svg>);
    expect(draw(true)).toContain('stroke-dasharray="2 1"');
    expect(draw(false)).not.toContain('stroke-dasharray');
    expect(draw(true)).toContain('230/24 V');
  });

  it('liste du matériel : « sortie continue », sans la norme du transformateur de sécurité', () => {
    const lines = (dcOutput: boolean) => {
      const p = emptyProject();
      const prot = createNode('protection', { device: 'mcb', ratedCurrent: 6, curve: 'C', poles: '1P+N' });
      const cable = createNode('cable', { section: 1.5 });
      cable.children = [createNode('transformer', { safety: true, dcOutput, uPrimary: 230, uSecondary: 24, reference: 'HDR-60-24' })];
      prot.children = [cable];
      realBoards(p)[0].children.push(prot);
      return billOfMaterials(p, computeNumbering(p.roots), 'fr', t).filter((l) => l.desc.startsWith(t('kind.transformer')));
    };
    expect(lines(true)).toEqual([expect.objectContaining({ desc: expect.stringContaining('sortie continue'), std: '' })]);
    expect(lines(false)).toEqual([expect.objectContaining({ std: 'EN 61558-2-6' })]);
  });
});
