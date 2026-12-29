/**
 * A book's name as names are compared: no case, diacritics, spaces or signs,
 * its number in figures ("I Corinteni" is "1 Corinteni").
 */
export function normalizeBookName(text: string): string {
  return text
    .trim()
    .replace(/^I{1,3}(?=\s)/i, (numeral) => String(numeral.length))
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}
