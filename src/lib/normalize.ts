/**
 * Canonical answer form: NFC, trimmed, whitespace collapsed, lowercased,
 * terminal punctuation stripped, iOS smart quotes straightened.
 */
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[\s.,!?;:…]+$/u, '')
}

/** Strips diacritics (and French ligatures) for accent-tolerant comparison. */
export function foldAccents(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
}
