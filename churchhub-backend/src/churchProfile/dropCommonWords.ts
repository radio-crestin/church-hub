/**
 * Words nearly every church's name holds, as slugify leaves them (without
 * diacritics: "biserică" and "biserica" alike): an address says as much
 * without them, and is shorter.
 */
const COMMON_WORDS = new Set([
  'biserica',
  'crestina',
  'baptista',
  'penticostala',
  'adventista',
])

/**
 * A slug without the words every church shares ("biserica-crestina-emanuel"
 * → "emanuel"); unchanged when nothing else would remain.
 */
export function dropCommonWords(slug: string): string {
  const kept = slug.split('-').filter((word) => word && !COMMON_WORDS.has(word))
  return kept.length > 0 ? kept.join('-') : slug
}
