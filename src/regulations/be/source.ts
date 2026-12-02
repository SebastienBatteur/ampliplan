import type { OfficialSource } from '../types';

/** Texte officiel de référence du registre belge. */
export const RGIE_L1_V07: OfficialSource = {
  id: 'RGIE-L1-v07',
  title: 'RGIE — Livre 1 : installations à basse tension et à très basse tension',
  version: '07',
  publishedOn: '2026-09-15',
  appliesFrom: '2026-11-01',
  legal: 'Arrêté royal du 13/08/2026 (réf. C-2026/006432), SPF Économie',
  url: 'https://economie.fgov.be/sites/default/files/Files/Publications/files/RGIE-Annexe-Livre-1-Installations-a-basse-tenstion-et-a-tres-basse-tension-2026.pdf',
  translations: {
    nl: {
      title: 'AREI — Boek 1: installaties op laagspanning en op zeer lage spanning',
      version: '07',
      publishedOn: '2026-09-15',
      url: 'https://economie.fgov.be/sites/default/files/Files/Publications/files/AREI-Bijlage-Boek-1-installaties-op-laagspanning-en-op-zeer-lage-spanning-2026.pdf',
    },
    // Traduction allemande : version 06 (arrêté royal du 6/10/2025), plus ancienne que les versions 07 française et
    // néerlandaise (arrêté royal du 13/08/2026).
    de: {
      title: 'Allgemeine Ordnung für elektrische Anlagen (A.O.E.A.) — Buch 1: Niederspannungs- und Kleinspannungsanlagen',
      version: '06',
      publishedOn: '2026-04-23',
      url: 'https://economie.fgov.be/sites/default/files/Files/Publications/files/AVBEA-Anlage-Buch-1-Niederspannungs-und-Kleinspannungsanlagen.pdf',
    },
  },
};

/**
 * Texte officiel à afficher dans une langue : version néerlandaise ou allemande si elle existe, sinon le français
 * (l'anglais n'a pas de version officielle). `older` : version antérieure à la version de référence du registre.
 */
export function officialText(lang: string): { title: string; version: string; publishedOn: string; url: string; older: boolean } {
  const tr = lang === 'nl' || lang === 'de' ? RGIE_L1_V07.translations?.[lang] : undefined;
  const t = tr ?? RGIE_L1_V07;
  return { title: t.title, version: t.version, publishedOn: t.publishedOn, url: t.url, older: t.version !== RGIE_L1_V07.version };
}

export const SOURCES: Record<string, OfficialSource> = { [RGIE_L1_V07.id]: RGIE_L1_V07 };

/** Date de la dernière révision documentaire du registre (relecture du texte officiel). */
export const REGISTRY_REVIEWED_ON = '2026-11-27';
