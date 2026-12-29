/** A book's name as names are compared: no case, diacritics, spaces or signs. */
export function normalizeBookName(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}
