/**
 * Message d'une lecture locale (OCR, sans IA) qui a échoué. Le moteur télécharge ses fichiers (≈ 10 Mo) à la première
 * lecture : un échec réseau (« Failed to fetch », « NetworkError », « Load failed ») est expliqué, pas montré brut.
 */
type T = (key: string, params?: Record<string, string | number>) => string;

export function isFetchFailure(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return e instanceof TypeError || /failed to fetch|networkerror|load failed|network error while fetching/i.test(m);
}

export function ocrErrorText(e: unknown, t: T): string {
  if (isFetchFailure(e)) return t('ocr.filesUnavailable');
  return t('ocr.error', { msg: e instanceof Error ? e.message : String(e) });
}
