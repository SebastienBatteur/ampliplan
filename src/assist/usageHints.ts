/**
 * Usages fréquents d'un circuit d'après le calibre de sa protection, pour classer la liste « Qu'alimente le
 * circuit ? » (les plus courants en tête). Pratique courante en habitation, PAS une règle du RGIE : rien n'est
 * choisi d'office, la réponse reste celle de l'utilisateur. Valeurs : 'socket', 'light' ou 'appliance:<type>'.
 */
const a = (...types: string[]) => types.map((x) => 'appliance:' + x);

export function usagesForRating(rated: unknown): string[] {
  const i = typeof rated === 'number' ? rated : Number(rated);
  if (!Number.isFinite(i) || i <= 0) return [];
  if (i <= 10) return ['light'];
  if (i <= 16) return ['light', 'socket', ...a('washingMachine', 'dishwasher', 'dryer', 'waterHeater', 'fridge', 'freezer', 'microwave', 'hood', 'boiler', 'airConditioner')];
  if (i <= 20) return ['socket', ...a('washingMachine', 'dishwasher', 'dryer', 'waterHeater', 'oven', 'heater')];
  if (i <= 25) return [...a('oven', 'heater', 'storageHeater', 'waterHeater', 'airConditioner', 'heatPump')];
  if (i <= 32) return [...a('cooker', 'hob', 'storageHeater', 'storageHeaterFan', 'heater', 'heatPump', 'evCharger', 'electricWaterHeater')];
  return [...a('cooker', 'storageHeater', 'storageHeaterFan', 'heatPump', 'evCharger', 'electricWaterHeater', 'sauna')];
}
