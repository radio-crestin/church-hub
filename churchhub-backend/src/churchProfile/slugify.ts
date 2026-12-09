import { dropCommonWords } from './dropCommonWords'

/** Letters NFD doesn't split into a base letter and a mark. */
const LETTERS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ı: 'i',
}

/** Longest slug: long enough for a church's name and city. */
export const MAX_SLUG_LENGTH = 60

/** Cuts a slug to MAX_SLUG_LENGTH at a word boundary. */
function shorten(slug: string): string {
  if (slug.length <= MAX_SLUG_LENGTH) return slug
  const cut = slug.slice(0, MAX_SLUG_LENGTH + 1)
  const lastHyphen = cut.lastIndexOf('-')
  const words = lastHyphen > 0 ? cut.slice(0, lastHyphen) : cut
  return words.slice(0, MAX_SLUG_LENGTH).replace(/-+$/, '')
}

/**
 * Text as a slug: diacritics dropped ("Brașov" → "brasov"), lower case,
 * every run of other characters one hyphen, cut at a word boundary.
 */
export function slugify(text: string): string {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ßæœøđðłþı]/g, (letter) => LETTERS[letter] ?? letter)
  return shorten(plain.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
}

/**
 * A church's slug from its name and city, without the words every church's
 * name has ("Biserica Creștină Emanuel", "Arad" → "emanuel-arad"); the city
 * is left out when the name already ends with it.
 */
export function churchSlug(name: string, city: string): string {
  const base = dropCommonWords(slugify(name))
  const place = slugify(city)
  if (!place || base === place || base.endsWith(`-${place}`)) return base
  return slugify(`${base}-${place}`)
}
