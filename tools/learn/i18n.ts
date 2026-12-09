/**
 * Langues du site « Apprendre ». Le français est la langue source (learn/fr/) ; les fiches d'alerte et le lexique sont
 * traduits en néerlandais, anglais et allemand (learn/<langue>/alertes/, learn/<langue>/lexique.json), les articles
 * restent en français pour l'instant (les pages traduites y renvoient en le disant).
 *
 * Pages produites : site/apprendre/ (français) et site/<langue>/apprendre/ (index, alertes, fiches, lexique).
 */
import type { RequirementNature } from '../../src/regulations';
import { NATURE_LABEL } from './transparency';

export type Lang = 'fr' | 'nl' | 'en' | 'de';
export const LANGS: Lang[] = ['fr', 'nl', 'en', 'de'];
export const TRANSLATED: Lang[] = ['nl', 'en', 'de'];

/** Dossier des pages d'une langue, depuis la racine du site (ampliplan.org/). */
export const learnDir = (lang: Lang) => (lang === 'fr' ? 'apprendre/' : `${lang}/apprendre/`);

export interface Strings {
  htmlLang: string;
  ogLocale: string;
  /** Nom du règlement dans la langue (références « (RGIE, 4.2.4.3 b) »). */
  reg: string;
  /** Titre court du texte de référence (« RGIE Livre 1 »). */
  book: string;
  /** Titre du lien vers une page qui n'existe qu'en français. */
  onlyFr: string;
  nav: { guide: string; learn: string; faq: string; source: string; sponsor: string; sponsorTitle: string; open: string; langAria: string };
  footer: { tagline: string; learn: string; lexicon: string; alerts: string; transparency: string; privacy: string; terms: string; licence: string; source: string };
  crumbsAria: string;
  home: string;
  learn: string;
  alerts: string;
  kind: Record<string, string>;
  nature: Record<RequirementNature, string>;
  alert: {
    shown: string;
    plain: string;
    why: string;
    solve: string;
    solveMany: string;
    solution: (i: number) => string;
    who: string;
    rule: string;
    natureLabel: string;
    reference: string;
    page: string;
    toolNature: string;
    classification: (kind: string, hazard: string) => string;
    notValidated: string;
    transparency: string;
    understand: string;
    inFrench: string;
    back: string;
  };
  hub: { title: string; pageTitle: string; description: string; lead: (n: number) => string; groups: { title: string; intro: string }[] };
  lex: {
    title: string;
    pageTitle: string;
    description: (n: number) => string;
    lead: (n: number) => string;
    filter: string;
    filterAria: string;
    letters: string;
    empty: string;
    see: string;
    lexicon: string;
  };
  art: {
    retenir: string;
    faq: string;
    sources: string;
    exercise: string;
    needsJs: string;
    unifilar: string;
    draw: string;
    pagerAria: string;
    complements: string;
    sameRub: string;
    exoTag: string;
    /** Marque d'un article pas encore traduit (lien vers la version française). */
    frTag: string;
  };
  learnHub: { title: string; pageTitle: string; description: string; lead: string; tocAria: string; lexicon: (n: number) => string };
  index: { title: string; pageTitle: string; description: string; lead: string; alerts: string; alertsText: (n: number) => string; lexicon: string; lexiconText: (n: number) => string; articles: string; articlesText: string };
  disclaimer: string;
}

const FR: Strings = {
  htmlLang: 'fr',
  ogLocale: 'fr_BE',
  reg: 'RGIE',
  book: 'RGIE Livre 1',
  onlyFr: '',
  nav: {
    guide: 'Guide',
    learn: 'Apprendre',
    faq: 'FAQ',
    source: 'Code source',
    sponsor: 'Soutenir',
    sponsorTitle: 'Soutenir Ampliplan sur GitHub Sponsors (facultatif)',
    open: "Ouvrir l'application",
    langAria: 'Langue : Français',
  },
  footer: {
    tagline: 'gratuit et open source',
    learn: "Apprendre l'électricité",
    lexicon: 'Lexique',
    alerts: 'Alertes du contrôle',
    transparency: 'Ce qu’Ampliplan vérifie du RGIE',
    privacy: 'Confidentialité',
    terms: "Conditions d'utilisation",
    licence: 'licence',
    source: 'code source',
  },
  crumbsAria: 'Fil d’Ariane',
  home: 'Accueil',
  learn: 'Apprendre',
  alerts: 'Alertes du contrôle',
  kind: {
    nonCompliance: 'Non-conformité',
    manualCheck: 'À vérifier sur place',
    missingData: 'Information à compléter',
    recommendation: 'Recommandation',
    warning: 'Avertissement',
    info: 'Information',
  },
  nature: NATURE_LABEL,
  alert: {
    shown: 'Message affiché dans Ampliplan :',
    plain: 'En clair',
    why: 'Pourquoi',
    solve: 'Comment le résoudre',
    solveMany: 'Comment le résoudre : les solutions',
    solution: (i) => `Solution ${i} : `,
    who: 'Qui :',
    rule: 'La règle',
    natureLabel: 'Nature :',
    reference: 'Texte de référence :',
    page: 'page',
    toolNature: 'fonctionnement d’Ampliplan (le contrôle a besoin de cette information pour conclure) ; ce n’est pas une exigence du RGIE.',
    classification: (kind, hazard) =>
      `Classement de cette fiche, propre à Ampliplan et non au RGIE : « ${kind} » dit ce que le contrôle peut conclure${hazard ? ` ; « ${hazard} » estime le risque électrique en jeu si le défaut est réel` : ''}. Quand une information manque ou n’est pas confirmée, Ampliplan l’affiche « à compléter » ou « à vérifier », jamais comme une non-conformité.`,
    notValidated: 'L’interprétation de cette règle par Ampliplan n’a pas encore été validée par un spécialiste. Le texte officiel du RGIE et l’organisme agréé ont le dernier mot.',
    transparency: 'Ce qu’Ampliplan vérifie du RGIE',
    understand: 'Pour comprendre',
    inFrench: '',
    back: '← Toutes les alertes du contrôle',
  },
  hub: {
    title: 'Les alertes du contrôle RGIE',
    pageTitle: 'Les alertes du contrôle RGIE expliquées — Ampliplan',
    description: 'Chaque alerte du contrôle RGIE d’Ampliplan expliquée simplement : ce qu’elle veut dire, pourquoi la règle existe et comment résoudre le problème.',
    lead: (n) =>
      `Chaque alerte du contrôle d’Ampliplan a sa fiche : le message expliqué en clair, pourquoi la règle existe et comment résoudre le problème, avec des solutions concrètes. ${n} alertes, classées par nature.`,
    groups: [
      { title: 'Non-conformités', intro: 'L’installation (ou le projet) ne respecte pas une exigence : des travaux sont nécessaires, ou une valeur est à corriger.' },
      { title: 'À vérifier sur place', intro: 'Ampliplan ne peut pas conclure à partir du schéma : il faut regarder, mesurer ou confirmer sur place.' },
      { title: 'Informations à compléter', intro: 'Il manque une information dans le projet ou sur le schéma. Le plus souvent, il suffit de la saisir.' },
      { title: 'Avertissements, recommandations et informations', intro: 'Pas une non-conformité au sens du RGIE, mais un point à connaître ou à améliorer.' },
    ],
  },
  lex: {
    title: 'Lexique de l’électricité',
    pageTitle: 'Lexique de l’électricité domestique — Ampliplan',
    description: (n) => `Lexique de l’électricité de la maison : ${n} mots expliqués simplement, de l’ampère à la domotique, avec un lien vers l’article de chaque notion.`,
    lead: (n) => `${n} mots de l’électricité domestique, du courant à la domotique, avec un lien vers l’article qui les explique.`,
    filter: 'Filtrer (ex. différentiel)…',
    filterAria: 'Filtrer le lexique',
    letters: 'Lettres',
    empty: 'Aucun mot trouvé.',
    see: 'Voir :',
    lexicon: 'Lexique',
  },
  art: {
    retenir: 'À retenir',
    faq: 'Questions fréquentes',
    sources: 'Sources',
    exercise: 'Exercice : ',
    needsJs: 'L’exercice interactif demande JavaScript. La solution est décrite dans l’article ci-dessus.',
    unifilar: 'Le même circuit dans un schéma unifilaire',
    draw: 'Dessiner ce circuit dans Ampliplan',
    pagerAria: 'Dans la rubrique',
    complements: 'Articles complémentaires',
    sameRub: 'Dans la même rubrique : ',
    exoTag: 'Exercice de câblage',
    frTag: '',
  },
  learnHub: {
    title: 'Apprendre l’électricité de la maison',
    pageTitle: 'Apprendre l’électricité de la maison — Ampliplan',
    description: 'Cours gratuits sur l’électricité domestique en Belgique : bases, câbles, protections, contrôles, câblages avec exercices interactifs, volets et domotique.',
    lead: 'De la tension et du courant jusqu’à la domotique : les notions de base, les câbles, les protections, les contrôles et les montages courants, expliqués simplement. Chaque montage a son exercice de câblage interactif et son schéma unifilaire.',
    tocAria: 'Rubriques',
    lexicon: (n) => `Lexique (${n} mots)`,
  },
  index: {
    title: 'Apprendre',
    pageTitle: 'Apprendre — Ampliplan',
    description: '',
    lead: '',
    alerts: '',
    alertsText: () => '',
    lexicon: '',
    lexiconText: () => '',
    articles: '',
    articlesText: '',
  },
  disclaimer:
    'Ces pages expliquent les principes. Elles ne remplacent ni le texte officiel du RGIE ni un électricien qualifié, et un exercice réussi n’est pas un contrôle de conformité. Avant toute intervention : coupez le circuit au tableau, empêchez qu’on le remette en service pendant le travail, et vérifiez l’absence de tension avec un appareil adapté. Une installation neuve, ainsi que toute modification ou extension importante (un circuit ajouté, par exemple), est contrôlée par un organisme agréé avant sa mise en usage.',
};

const NL: Strings = {
  htmlLang: 'nl',
  ogLocale: 'nl_BE',
  reg: 'AREI',
  book: 'AREI Boek 1',
  onlyFr: 'Deze pagina bestaat alleen in het Frans',
  nav: {
    guide: 'Handleiding',
    learn: 'Leren',
    faq: 'FAQ',
    source: 'Broncode',
    sponsor: 'Steunen',
    sponsorTitle: 'Ampliplan steunen via GitHub Sponsors (vrijblijvend)',
    open: 'Toepassing openen',
    langAria: 'Taal : Nederlands',
  },
  footer: {
    tagline: 'gratis en open source',
    learn: 'Leren',
    lexicon: 'Woordenlijst',
    alerts: 'Meldingen van de controle',
    transparency: 'Wat Ampliplan van het AREI controleert (Frans)',
    privacy: 'Privacy',
    terms: 'Gebruiksvoorwaarden',
    licence: 'licentie',
    source: 'broncode',
  },
  crumbsAria: 'Kruimelpad',
  home: 'Home',
  learn: 'Leren',
  alerts: 'Meldingen van de controle',
  kind: {
    nonCompliance: 'Niet-conformiteit',
    manualCheck: 'Ter plaatse te controleren',
    missingData: 'Aan te vullen gegeven',
    recommendation: 'Aanbeveling',
    warning: 'Waarschuwing',
    info: 'Informatie',
  },
  nature: {
    rgie: 'Eis van het AREI (gecontroleerde verwijzing)',
    normative: 'Eis van een norm',
    goodPractice: 'Goede praktijk (geen verplichting gevonden)',
    recommendation: 'Aanbeveling van Ampliplan',
    needsExpert: 'Interpretatie te bevestigen door een specialist',
    insufficientlyDocumented: 'Onvoldoende bron',
    tool: 'Werking van het programma',
  },
  alert: {
    shown: 'Melding in Ampliplan:',
    plain: 'Kort gezegd',
    why: 'Waarom',
    solve: 'Hoe lost u het op',
    solveMany: 'Hoe lost u het op: de oplossingen',
    solution: (i) => `Oplossing ${i}: `,
    who: 'Wie:',
    rule: 'De regel',
    natureLabel: 'Aard:',
    reference: 'Referentietekst:',
    page: 'pagina',
    toolNature: 'werking van Ampliplan (de controle heeft dit gegeven nodig om te besluiten); het is geen eis van het AREI.',
    classification: (kind, hazard) =>
      `Indeling van deze fiche, eigen aan Ampliplan en niet aan het AREI: “${kind}” zegt wat de controle kan besluiten${hazard ? `; “${hazard}” schat het elektrische risico in als het gebrek echt is` : ''}. Als een gegeven ontbreekt of niet bevestigd is, toont Ampliplan het als “aan te vullen” of “te controleren”, nooit als een niet-conformiteit.`,
    notValidated: 'De interpretatie van deze regel door Ampliplan is nog niet door een specialist gevalideerd. De officiële tekst van het AREI en het erkend organisme hebben het laatste woord.',
    transparency: 'Wat Ampliplan van het AREI controleert (Frans)',
    understand: 'Meer weten',
    inFrench: 'Deze artikels bestaan voorlopig alleen in het Frans.',
    back: '← Alle meldingen van de controle',
  },
  hub: {
    title: 'De meldingen van de AREI-controle',
    pageTitle: 'De meldingen van de AREI-controle uitgelegd — Ampliplan',
    description: 'Elke melding van de AREI-controle van Ampliplan eenvoudig uitgelegd: wat ze betekent, waarom de regel bestaat en hoe u het probleem oplost.',
    lead: (n) =>
      `Elke melding van de controle van Ampliplan heeft haar fiche: de melding in gewone woorden, waarom de regel bestaat en hoe u het probleem oplost, met concrete oplossingen. ${n} meldingen, ingedeeld volgens hun aard.`,
    groups: [
      { title: 'Niet-conformiteiten', intro: 'De installatie (of het project) voldoet niet aan een eis: er zijn werken nodig, of een waarde moet verbeterd worden.' },
      { title: 'Ter plaatse te controleren', intro: 'Ampliplan kan niet besluiten op basis van het schema: u moet ter plaatse kijken, meten of bevestigen.' },
      { title: 'Aan te vullen gegevens', intro: 'Er ontbreekt een gegeven in het project of op het schema. Meestal volstaat het om het in te vullen.' },
      { title: 'Waarschuwingen, aanbevelingen en informatie', intro: 'Geen niet-conformiteit in de zin van het AREI, maar een punt om te kennen of te verbeteren.' },
    ],
  },
  lex: {
    title: 'Woordenlijst van de elektriciteit',
    pageTitle: 'Woordenlijst van de huishoudelijke elektriciteit — Ampliplan',
    description: (n) => `Woordenlijst van de elektriciteit in huis: ${n} woorden eenvoudig uitgelegd, van ampère tot domotica, met een link naar het artikel over elk begrip.`,
    lead: (n) => `${n} woorden uit de huishoudelijke elektriciteit, van stroom tot domotica. De artikels waarnaar verwezen wordt, zijn voorlopig in het Frans.`,
    filter: 'Filteren (bv. differentieel)…',
    filterAria: 'De woordenlijst filteren',
    letters: 'Letters',
    empty: 'Geen woord gevonden.',
    see: 'Zie (Frans):',
    lexicon: 'Woordenlijst',
  },
  art: {
    retenir: 'Om te onthouden',
    faq: 'Veelgestelde vragen',
    sources: 'Bronnen',
    exercise: 'Oefening: ',
    needsJs: 'De interactieve oefening vraagt JavaScript. De oplossing staat in het artikel hierboven.',
    unifilar: 'Dezelfde kring in een eendraadsschema',
    draw: 'Deze kring tekenen in Ampliplan',
    pagerAria: 'In de rubriek',
    complements: 'Aanvullende artikels',
    sameRub: 'In dezelfde rubriek: ',
    exoTag: 'Bedradingsoefening',
    frTag: ' (Frans)',
  },
  learnHub: {
    title: 'De elektriciteit in huis leren kennen',
    pageTitle: 'Elektriciteit in huis leren — Ampliplan',
    description: 'Gratis lessen over huishoudelijke elektriciteit in België: basis, kabels, beveiligingen, keuringen, schakelingen met oefeningen, rolluiken en domotica.',
    lead: 'Van spanning en stroom tot domotica: de basisbegrippen, de kabels, de beveiligingen, de keuringen en de gangbare schakelingen, eenvoudig uitgelegd. Elke schakeling heeft haar interactieve bedradingsoefening en haar eendraadsschema.',
    tocAria: 'Rubrieken',
    lexicon: (n) => `Woordenlijst (${n} woorden)`,
  },
  index: {
    title: 'Leren',
    pageTitle: 'Leren: meldingen en woordenlijst — Ampliplan',
    description: 'De meldingen van de AREI-controle van Ampliplan uitgelegd, en een woordenlijst van de huishoudelijke elektriciteit, in het Nederlands.',
    lead: 'De meldingen van de controle en de woordenlijst zijn in het Nederlands vertaald. De artikels over de elektriciteit in huis bestaan voorlopig alleen in het Frans.',
    alerts: 'Meldingen van de controle',
    alertsText: (n) => `${n} fiches: wat elke melding betekent, waarom de regel bestaat en hoe u het oplost.`,
    lexicon: 'Woordenlijst',
    lexiconText: (n) => `${n} woorden van de elektriciteit, eenvoudig uitgelegd.`,
    articles: 'Artikels (in het Frans)',
    articlesText: 'Stroom, spanning, differentieel, bord, schakelingen, domotica: de artikels en oefeningen in het Frans.',
  },
  disclaimer:
    'Deze pagina’s leggen de principes uit. Ze vervangen noch de officiële tekst van het AREI noch een bekwame elektricien. Vóór elke ingreep: schakel de stroombaan uit aan het bord, verhinder dat iemand ze tijdens het werk weer inschakelt, en controleer de afwezigheid van spanning met een geschikt toestel. Een nieuwe installatie, en elke belangrijke wijziging of uitbreiding (bijvoorbeeld een toegevoegde stroombaan), wordt vóór de ingebruikname gecontroleerd door een erkend organisme.',
};

const EN: Strings = {
  htmlLang: 'en',
  ogLocale: 'en_GB',
  reg: 'RGIE',
  book: 'RGIE Book 1',
  onlyFr: 'This page is only available in French',
  nav: {
    guide: 'Guide',
    learn: 'Learn',
    faq: 'FAQ',
    source: 'Source code',
    sponsor: 'Sponsor',
    sponsorTitle: 'Sponsor Ampliplan on GitHub Sponsors (optional)',
    open: 'Open the app',
    langAria: 'Language : English',
  },
  footer: {
    tagline: 'free and open source',
    learn: 'Learn',
    lexicon: 'Glossary',
    alerts: 'Check alerts',
    transparency: 'What Ampliplan checks in the RGIE (French)',
    privacy: 'Privacy',
    terms: 'Terms of use',
    licence: 'licence',
    source: 'source code',
  },
  crumbsAria: 'Breadcrumb',
  home: 'Home',
  learn: 'Learn',
  alerts: 'Check alerts',
  kind: {
    nonCompliance: 'Non-compliance',
    manualCheck: 'To check on site',
    missingData: 'Information to complete',
    recommendation: 'Recommendation',
    warning: 'Warning',
    info: 'Information',
  },
  nature: {
    rgie: 'RGIE requirement (verified reference)',
    normative: 'Requirement of a standard',
    goodPractice: 'Good practice (no obligation found)',
    recommendation: 'Ampliplan recommendation',
    needsExpert: 'Interpretation to be confirmed by a specialist',
    insufficientlyDocumented: 'Insufficient source',
    tool: 'How the tool works',
  },
  alert: {
    shown: 'Message shown in Ampliplan:',
    plain: 'In plain words',
    why: 'Why',
    solve: 'How to fix it',
    solveMany: 'How to fix it: the solutions',
    solution: (i) => `Solution ${i}: `,
    who: 'Who:',
    rule: 'The rule',
    natureLabel: 'Nature:',
    reference: 'Reference text:',
    page: 'page',
    toolNature: 'how Ampliplan works (the check needs this information to conclude); it is not an RGIE requirement.',
    classification: (kind, hazard) =>
      `Classification of this sheet, specific to Ampliplan and not to the RGIE: “${kind}” says what the check can conclude${hazard ? `; “${hazard}” estimates the electrical risk if the fault is real` : ''}. When information is missing or unconfirmed, Ampliplan shows it as “to complete” or “to check”, never as a non-compliance.`,
    notValidated: 'Ampliplan’s interpretation of this rule has not yet been validated by a specialist. The official RGIE text and the approved inspection body have the final say.',
    transparency: 'What Ampliplan checks in the RGIE (French)',
    understand: 'Learn more',
    inFrench: 'These articles are only available in French for now.',
    back: '← All check alerts',
  },
  hub: {
    title: 'The RGIE check alerts',
    pageTitle: 'The RGIE check alerts explained — Ampliplan',
    description: 'Every alert of Ampliplan’s RGIE check explained simply: what it means, why the rule exists and how to fix the problem.',
    lead: (n) => `Every alert of Ampliplan’s check has its own sheet: the message in plain words, why the rule exists and how to fix the problem, with practical solutions. ${n} alerts, grouped by nature.`,
    groups: [
      { title: 'Non-compliances', intro: 'The installation (or the project) does not meet a requirement: work is needed, or a value must be corrected.' },
      { title: 'To check on site', intro: 'Ampliplan cannot conclude from the diagram: you need to look, measure or confirm on site.' },
      { title: 'Information to complete', intro: 'Some information is missing from the project or the diagram. Most of the time, you just need to enter it.' },
      { title: 'Warnings, recommendations and information', intro: 'Not a non-compliance under the RGIE, but a point worth knowing or improving.' },
    ],
  },
  lex: {
    title: 'Electricity glossary',
    pageTitle: 'Home electricity glossary — Ampliplan',
    description: (n) => `Glossary of home electricity: ${n} words explained simply, from the ampere to home automation, with a link to the article on each topic.`,
    lead: (n) => `${n} words of home electricity, from current to home automation. The linked articles are in French for now.`,
    filter: 'Filter (e.g. RCD)…',
    filterAria: 'Filter the glossary',
    letters: 'Letters',
    empty: 'No word found.',
    see: 'See (French):',
    lexicon: 'Glossary',
  },
  art: {
    retenir: 'Key points',
    faq: 'Frequently asked questions',
    sources: 'Sources',
    exercise: 'Exercise: ',
    needsJs: 'The interactive exercise needs JavaScript. The solution is described in the article above.',
    unifilar: 'The same circuit in a single-line diagram',
    draw: 'Draw this circuit in Ampliplan',
    pagerAria: 'In this section',
    complements: 'Related articles',
    sameRub: 'In the same section: ',
    exoTag: 'Wiring exercise',
    frTag: ' (French)',
  },
  learnHub: {
    title: 'Learn home electricity',
    pageTitle: 'Learn home electricity — Ampliplan',
    description: 'Free lessons on home electricity in Belgium: basics, cables, protection, inspections, wiring with interactive exercises, shutters and home automation.',
    lead: 'From voltage and current to home automation: the basics, cables, protective devices, inspections and common wiring, explained simply. Each wiring layout has its interactive wiring exercise and its single-line diagram.',
    tocAria: 'Sections',
    lexicon: (n) => `Glossary (${n} words)`,
  },
  index: {
    title: 'Learn',
    pageTitle: 'Learn: check alerts and glossary — Ampliplan',
    description: 'The alerts of Ampliplan’s RGIE check explained, and a glossary of home electricity, in English.',
    lead: 'The check alerts and the glossary are translated into English. The articles on home electricity are only available in French for now.',
    alerts: 'Check alerts',
    alertsText: (n) => `${n} sheets: what each alert means, why the rule exists and how to fix it.`,
    lexicon: 'Glossary',
    lexiconText: (n) => `${n} electricity words, explained simply.`,
    articles: 'Articles (in French)',
    articlesText: 'Current, voltage, RCDs, the consumer unit, wiring, home automation: the articles and exercises in French.',
  },
  disclaimer:
    'These pages explain the principles. They replace neither the official RGIE text nor a qualified electrician. Before any work: switch the circuit off at the consumer unit, make sure nobody can switch it back on while you work, and check that no voltage is present with a suitable tester. A new installation, and any significant modification or extension (an added circuit, for example), is inspected by an approved body before it is put into use.',
};

const DE: Strings = {
  htmlLang: 'de',
  ogLocale: 'de_BE',
  reg: 'A.O.E.A.',
  book: 'A.O.E.A. Buch 1',
  onlyFr: 'Diese Seite gibt es nur auf Französisch',
  nav: {
    guide: 'Anleitung',
    learn: 'Lernen',
    faq: 'FAQ',
    source: 'Quellcode',
    sponsor: 'Unterstützen',
    sponsorTitle: 'Ampliplan über GitHub Sponsors unterstützen (freiwillig)',
    open: 'App öffnen',
    langAria: 'Sprache : Deutsch',
  },
  footer: {
    tagline: 'kostenlos und Open Source',
    learn: 'Lernen',
    lexicon: 'Glossar',
    alerts: 'Meldungen der Prüfung',
    transparency: 'Was Ampliplan von der A.O.E.A. prüft (Französisch)',
    privacy: 'Datenschutz',
    terms: 'Nutzungsbedingungen',
    licence: 'Lizenz',
    source: 'Quellcode',
  },
  crumbsAria: 'Brotkrümelnavigation',
  home: 'Startseite',
  learn: 'Lernen',
  alerts: 'Meldungen der Prüfung',
  kind: {
    nonCompliance: 'Nichtkonformität',
    manualCheck: 'Vor Ort zu prüfen',
    missingData: 'Zu ergänzende Angabe',
    recommendation: 'Empfehlung',
    warning: 'Warnung',
    info: 'Information',
  },
  nature: {
    rgie: 'Anforderung der A.O.E.A. (geprüfte Fundstelle)',
    normative: 'Anforderung einer Norm',
    goodPractice: 'Gute Praxis (keine Pflicht gefunden)',
    recommendation: 'Empfehlung von Ampliplan',
    needsExpert: 'Auslegung von einer Fachperson zu bestätigen',
    insufficientlyDocumented: 'Unzureichende Quelle',
    tool: 'Funktionsweise des Programms',
  },
  alert: {
    shown: 'In Ampliplan angezeigte Meldung:',
    plain: 'Kurz gesagt',
    why: 'Warum',
    solve: 'So beheben Sie es',
    solveMany: 'So beheben Sie es: die Lösungen',
    solution: (i) => `Lösung ${i}: `,
    who: 'Wer:',
    rule: 'Die Regel',
    natureLabel: 'Art:',
    reference: 'Bezugstext:',
    page: 'Seite',
    toolNature: 'Funktionsweise von Ampliplan (die Prüfung braucht diese Angabe für ein Ergebnis); es ist keine Anforderung der A.O.E.A.',
    classification: (kind, hazard) =>
      `Einstufung dieses Merkblatts, eigen zu Ampliplan und nicht zur A.O.E.A.: „${kind}“ sagt, was die Prüfung feststellen kann${hazard ? `; „${hazard}“ schätzt das elektrische Risiko, falls der Mangel tatsächlich besteht` : ''}. Fehlt eine Angabe oder ist sie nicht bestätigt, zeigt Ampliplan sie als „zu ergänzen“ oder „zu prüfen“ an, nie als Nichtkonformität.`,
    notValidated: 'Die Auslegung dieser Regel durch Ampliplan wurde noch nicht von einer Fachperson bestätigt. Der amtliche Text der A.O.E.A. und die zugelassene Stelle haben das letzte Wort.',
    transparency: 'Was Ampliplan von der A.O.E.A. prüft (Französisch)',
    understand: 'Mehr erfahren',
    inFrench: 'Diese Artikel gibt es vorerst nur auf Französisch.',
    back: '← Alle Meldungen der Prüfung',
  },
  hub: {
    title: 'Die Meldungen der A.O.E.A.-Prüfung',
    pageTitle: 'Die Meldungen der A.O.E.A.-Prüfung erklärt — Ampliplan',
    description: 'Jede Meldung der A.O.E.A.-Prüfung von Ampliplan einfach erklärt: was sie bedeutet, warum es die Regel gibt und wie Sie das Problem beheben.',
    lead: (n) =>
      `Jede Meldung der Prüfung von Ampliplan hat ihr Merkblatt: die Meldung in einfachen Worten, warum es die Regel gibt und wie Sie das Problem beheben, mit konkreten Lösungen. ${n} Meldungen, nach Art geordnet.`,
    groups: [
      { title: 'Nichtkonformitäten', intro: 'Die Anlage (oder das Projekt) erfüllt eine Anforderung nicht: Arbeiten sind nötig, oder ein Wert ist zu berichtigen.' },
      { title: 'Vor Ort zu prüfen', intro: 'Ampliplan kann anhand des Schaltplans nichts feststellen: Sie müssen vor Ort nachsehen, messen oder bestätigen.' },
      { title: 'Zu ergänzende Angaben', intro: 'Im Projekt oder auf dem Schaltplan fehlt eine Angabe. Meist genügt es, sie einzugeben.' },
      { title: 'Warnungen, Empfehlungen und Informationen', intro: 'Keine Nichtkonformität im Sinne der A.O.E.A., aber ein Punkt, den man kennen oder verbessern sollte.' },
    ],
  },
  lex: {
    title: 'Glossar der Elektrizität',
    pageTitle: 'Glossar der Hauselektrik — Ampliplan',
    description: (n) => `Glossar der Elektrizität im Haus: ${n} Wörter einfach erklärt, vom Ampere bis zur Hausautomation, mit einem Link zum Artikel über jeden Begriff.`,
    lead: (n) => `${n} Wörter der Hauselektrik, vom Strom bis zur Hausautomation. Die verlinkten Artikel sind vorerst auf Französisch.`,
    filter: 'Filtern (z. B. Differenzstrom)…',
    filterAria: 'Das Glossar filtern',
    letters: 'Buchstaben',
    empty: 'Kein Wort gefunden.',
    see: 'Siehe (Französisch):',
    lexicon: 'Glossar',
  },
  art: {
    retenir: 'Das Wichtigste',
    faq: 'Häufige Fragen',
    sources: 'Quellen',
    exercise: 'Übung: ',
    needsJs: 'Die interaktive Übung benötigt JavaScript. Die Lösung ist im Artikel oben beschrieben.',
    unifilar: 'Derselbe Stromkreis im Einstrich-Schema',
    draw: 'Diesen Stromkreis in Ampliplan zeichnen',
    pagerAria: 'In dieser Rubrik',
    complements: 'Weiterführende Artikel',
    sameRub: 'In derselben Rubrik: ',
    exoTag: 'Verdrahtungsübung',
    frTag: ' (Französisch)',
  },
  learnHub: {
    title: 'Die Elektrik im Haus verstehen',
    pageTitle: 'Die Elektrik im Haus verstehen — Ampliplan',
    description: 'Kostenlose Lektionen zur Hauselektrik in Belgien: Grundlagen, Kabel, Schutz, Prüfungen, Schaltungen mit Übungen, Rollläden und Hausautomation.',
    lead: 'Von Spannung und Strom bis zur Hausautomation: Grundbegriffe, Kabel, Schutzeinrichtungen, Prüfungen und gängige Schaltungen, einfach erklärt. Jede Schaltung hat ihre interaktive Verdrahtungsübung und ihr Einstrich-Schema.',
    tocAria: 'Rubriken',
    lexicon: (n) => `Glossar (${n} Wörter)`,
  },
  index: {
    title: 'Lernen',
    pageTitle: 'Lernen: Meldungen und Glossar — Ampliplan',
    description: 'Die Meldungen der A.O.E.A.-Prüfung von Ampliplan erklärt und ein Glossar der Hauselektrik, auf Deutsch.',
    lead: 'Die Meldungen der Prüfung und das Glossar sind ins Deutsche übersetzt. Die Artikel über die Elektrizität im Haus gibt es vorerst nur auf Französisch.',
    alerts: 'Meldungen der Prüfung',
    alertsText: (n) => `${n} Merkblätter: was jede Meldung bedeutet, warum es die Regel gibt und wie Sie es beheben.`,
    lexicon: 'Glossar',
    lexiconText: (n) => `${n} Wörter der Elektrizität, einfach erklärt.`,
    articles: 'Artikel (auf Französisch)',
    articlesText: 'Strom, Spannung, Differenzstrom-Schutzeinrichtungen, Verteiler, Schaltungen, Hausautomation: die Artikel und Übungen auf Französisch.',
  },
  disclaimer:
    'Diese Seiten erklären die Grundsätze. Sie ersetzen weder den amtlichen Text der A.O.E.A. noch eine fachkundige Elektrofachkraft. Vor jedem Eingriff: Schalten Sie den Stromkreis am Verteiler ab, verhindern Sie, dass er während der Arbeit wieder eingeschaltet wird, und prüfen Sie die Spannungsfreiheit mit einem geeigneten Gerät. Eine neue Anlage sowie jede wesentliche Änderung oder Erweiterung (zum Beispiel ein hinzugefügter Stromkreis) wird vor der Inbetriebnahme von einer zugelassenen Stelle geprüft.',
};

export const STR: Record<Lang, Strings> = { fr: FR, nl: NL, en: EN, de: DE };
