/**
 * IA optionnelle, après la lecture locale (OCR) : plaque du compteur et plan (pièces, pictogrammes électriques).
 * N'est appelée que si l'OCR n'a pas tout trouvé, que l'IA est activée, l'usage autorisé et la clé déverrouillée
 * (src/ai/settings.ts : `aiFor`). Réponses contraintes par un schéma, puis exploitées sans IA (fonctions testées).
 * Tout résultat reste une proposition à confirmer.
 */
import { z } from 'zod/v4';
import { readImageStructured, type ProviderConfig } from './provider';

const PROBLEM = z
  .enum(['none', 'blur', 'dark', 'glare', 'tooFar', 'cropped', 'notFound'])
  .describe(
    "Problème de photo qui empêche la lecture : blur = floue, dark = trop sombre, glare = reflets, tooFar = texte trop petit (trop loin), " +
      'cropped = la zone utile est coupée, notFound = la zone demandée n’est pas sur la photo, none = aucun',
  );

export const MeterAiReading = z.object({
  phases: z.union([z.literal(1), z.literal(3)]).nullable().describe('1 = monophasé, 3 = triphasé (« 3x… », symbole étoile, trois bornes de phase)'),
  voltage: z.string().nullable().describe('Tension telle qu’imprimée sur la plaque (ex. « 230 », « 220/380 », « 3x230/400 »)'),
  neutral: z.boolean().nullable().describe('Triphasé avec neutre (tension double comme 230/400 ou 220/380, ou 4 fils) : true ; sans neutre (3x230) : false'),
  baseCurrentA: z.number().nullable(),
  maxCurrentA: z.number().nullable().describe('Courant maximal, entre parenthèses sur la plaque (ex. 40 dans « 10(40) A »)'),
  frequencyHz: z.number().nullable(),
  mainBreakerA: z
    .number()
    .nullable()
    .describe('Calibre du disjoncteur de branchement à côté du compteur, s’il est sur la photo (ex. 40 pour « 40 A ») ; pas le courant du compteur ; null sinon'),
  problem: PROBLEM,
});
export type MeterAiReadingT = z.infer<typeof MeterAiReading>;

export function meterPrompt(lang: string): string {
  return (
    'Photo of an electricity meter (Belgium). Read ONLY what is printed on its rating plate: voltage, number of phases, ' +
    'base and maximum current, frequency. If the main breaker next to the meter is visible, also read its rated current ' +
    '(e.g. 40 for "40 A"), never the meter current. Ignore the consumption index (kWh digits). Use null when you cannot read a value. ' +
    `If the photo quality prevents reading, set "problem". Language for any text: "${lang}".`
  );
}

export function readMeterAi(config: ProviderConfig, imageDataUrl: string, lang: string): Promise<MeterAiReadingT> {
  return readImageStructured(config, { imageDataUrl, prompt: meterPrompt(lang), schema: MeterAiReading, name: 'meter_reading', maxTokens: 800 });
}

/** Alimentation (valeurs du projet) à partir de la lecture de l'IA ; rien si ambigu. */
export function supplyFromAi(r: MeterAiReadingT): string | undefined {
  if (r.phases === 1) return '2 x 230V ~ 50Hz';
  if (r.phases === 3) {
    const v = r.voltage ?? '';
    if (r.neutral === true || /(380|400|415)/.test(v)) return '3N x 400V ~ 50Hz';
    if (r.neutral === false) return '3 x 230V ~ 50Hz';
  }
  return undefined;
}

/** Pictogrammes repérés sur un plan (sous-ensemble des éléments de Voltaplan placés sur le plan). */
export const PLAN_SYMBOLS = ['socket', 'switch', 'light', 'pushButton', 'board', 'appliance', 'detector', 'bell'] as const;

export const PlanAiReading = z.object({
  rooms: z.array(z.object({ name: z.string(), x: z.number().describe('0 = bord gauche, 1 = bord droit'), y: z.number().describe('0 = haut, 1 = bas') })),
  symbols: z.array(
    z.object({
      kind: z
        .enum(PLAN_SYMBOLS)
        .describe('socket = prise, switch = interrupteur, light = point lumineux (souvent une croix), pushButton = bouton-poussoir, board = tableau, appliance = appareil fixe, detector = détecteur, bell = sonnerie'),
      count: z.number().int().nullable().describe('Prises multiples : nombre de socles si indiqué'),
      x: z.number(),
      y: z.number(),
      confidence: z.enum(['high', 'medium', 'low']),
    }),
  ),
  problem: PROBLEM,
});
export type PlanAiReadingT = z.infer<typeof PlanAiReading>;

export function planPrompt(lang: string, knownRooms: string[]): string {
  return (
    'Architectural floor plan (Belgium), possibly hand-drawn, scanned or photographed. ' +
    'List the room names written on the plan with the position of each name, and every ELECTRICAL symbol ' +
    '(sockets, switches, light points, push buttons, distribution board, fixed appliances, detectors, bell) with its position. ' +
    'Positions are fractions of the image size (x from the left edge, y from the top edge). Do not list furniture, doors or dimensions. ' +
    (knownRooms.length ? `Rooms already found (list them too if you see them): ${knownRooms.join(', ')}. ` : '') +
    `Write room names as written on the plan. If the photo quality prevents reading, set "problem". Language: "${lang}".`
  );
}

export function readPlanAi(config: ProviderConfig, imageDataUrl: string, lang: string, knownRooms: string[]): Promise<PlanAiReadingT> {
  return readImageStructured(config, { imageDataUrl, prompt: planPrompt(lang, knownRooms), schema: PlanAiReading, name: 'plan_reading', maxTokens: 4000 });
}

/** Segment sur l'image : extrémités en fractions de la taille de l'image. */
const SEG = {
  x1: z.number().describe('0 = bord gauche, 1 = bord droit'),
  y1: z.number().describe('0 = haut, 1 = bas'),
  x2: z.number(),
  y2: z.number(),
};

/** Sens d'ouverture d'une porte : charnière et point de la pièce où s'ouvre le battant (null si inconnu ou sans battant). */
const SWING = {
  hingeX: z.number().nullable().describe('Charnière : extrémité de la baie où le battant est fixé (pointe du triangle ou centre de l’arc)'),
  hingeY: z.number().nullable(),
  intoX: z.number().nullable().describe('Un point de la pièce dans laquelle le battant s’ouvre (côté de l’arc)'),
  intoY: z.number().nullable(),
};

/** Ouvertures des façades reconnues par l'IA (types du plan de Voltaplan). */
export const FACADE_OPENINGS = ['window', 'door', 'frenchDoor', 'slidingDoor', 'garageDoor'] as const;

/**
 * Lecture du plan pour « Tracer les murs » : cotes (valeur telle qu'écrite, extrémités de la ligne de cote), murs
 * intérieurs (axe) et ouvertures des façades avec leur type.
 */
export const PlanShapeAiReading = z.object({
  cotes: z.array(z.object({ value: z.string().describe('Valeur telle qu’écrite, sans unité ajoutée (ex. « 357 », « 3,57 »)'), ...SEG })),
  walls: z.array(z.object(SEG)).describe('Murs intérieurs et cloisons entre pièces, par leur axe'),
  doors: z.array(z.object({ ...SEG, ...SWING })).describe('Portes intérieures, par la largeur de leur baie le long du mur, et leur sens d’ouverture'),
  openings: z.array(
    z.object({
      kind: z
        .enum(FACADE_OPENINGS)
        .describe('window = fenêtre, door = porte, frenchDoor = porte-fenêtre, slidingDoor = baie coulissante, garageDoor = porte de garage'),
      ...SEG,
      ...SWING,
    }),
  ),
  problem: PROBLEM,
});
export type PlanShapeAiReadingT = z.infer<typeof PlanShapeAiReading>;

export function planShapePrompt(): string {
  return (
    'Architectural floor plan (Belgium), possibly hand-drawn, scanned or photographed. Positions are fractions of the image ' +
    'size (x from the left edge, y from the top edge); be as precise as you can. ' +
    '1) "cotes": every horizontal or vertical DIMENSION written on the plan, inside and outside the building: the number as ' +
    'written, and the two ends of its dimension line, where the extension lines or tick marks are. Not heights (e.g. "h=1,40"), ' +
    'areas, section marks (A, B) or texts. ' +
    '2) "walls": every INTERIOR wall or partition between two rooms (or between a room and a hall), as a straight segment along ' +
    'its centre line, from end to end, including the part where a door is. Only where a wall is actually drawn: not across ' +
    'an open passage or between two spaces that no wall line separates. Not the exterior walls. Not furniture or fixtures ' +
    '(bed, wardrobe, cupboard, kitchen worktop, bath, shower, sink, WC), not dimension lines, stairs or dashed lines. ' +
    '3) "doors": every INTERIOR door, as the segment of its opening along the wall it is in (the gap, not the swing arc), ' +
    'with its swing: "hingeX/hingeY" = the end of the opening where the leaf is hinged (the apex of the leaf triangle or ' +
    'the centre of the swing arc), "intoX/intoY" = a point inside the room into which the leaf opens (on the arc side). ' +
    '4) "openings": every opening in the EXTERIOR walls with its type (window, door, French window to the garden, sliding ' +
    'door, garage door), as the segment it occupies along the wall. A window split by a mullion is ONE opening. An ' +
    'exterior opening drawn with a door leaf (a line or thin triangle from one end) or a swing arc is a door or French ' +
    'window, not a window. For a door or French window give its swing as for interior doors; otherwise null. ' +
    'If the photo quality prevents reading, set "problem".'
  );
}

export function readPlanShapeAi(config: ProviderConfig, imageDataUrl: string): Promise<PlanShapeAiReadingT> {
  return readImageStructured(config, { imageDataUrl, prompt: planShapePrompt(), schema: PlanShapeAiReading, name: 'plan_shape', maxTokens: 10000 });
}
