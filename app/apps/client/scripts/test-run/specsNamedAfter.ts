/** Words too common to pick specs by on their own. */
const GENERIC = new Set(
  'app live phone mobile server service page setting config store data item sign user cloud screen song share public system status test'.split(
    ' ',
  ),
)

/** A name's words, each without a plural `s`: `song-links` → [song, link]. */
const words = (name: string) =>
  name
    .split(/[-.]/)
    .filter((word) => word && word !== 'api' && word !== 'spec')
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word))

const stemWords = (spec: string) =>
  words(spec.slice(spec.lastIndexOf('/') + 1).replace(/\.ts$/, ''))

/**
 * The spec files named after a feature: its words side by side in the file
 * name (`song-library` → song-library-share.spec.ts); else all its words in
 * any order (`song-export` → song-library-export.spec.ts); else, when
 * `anyWord` (a feature folder, not a file's own name, whose words are
 * looser: `bible-navigation-panel`), any of its distinctive words
 * (`ai-search` → search-snippets-text.spec.ts).
 */
export function specsNamedAfter(
  feature: string,
  specs: string[],
  anyWord: boolean,
): string[] {
  const wanted = words(feature)
  const contiguous = specs.filter((spec) =>
    ` ${stemWords(spec).join(' ')} `.includes(` ${wanted.join(' ')} `),
  )
  if (contiguous.length > 0 || wanted.length < 2) return contiguous
  const allWords = specs.filter((spec) =>
    wanted.every((word) => stemWords(spec).includes(word)),
  )
  if (allWords.length > 0 || !anyWord) return allWords
  const distinctive = wanted.filter(
    (word) => word.length >= 4 && !GENERIC.has(word),
  )
  return specs.filter((spec) =>
    stemWords(spec).some((word) => distinctive.includes(word)),
  )
}
