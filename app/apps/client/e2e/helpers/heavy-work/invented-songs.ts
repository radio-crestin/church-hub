const SYLLABLES =
  'ba ce di fo gu ha je ki lo mu na pe ri so tu va ze bi co du'.split(' ')

/** Words of its own for each seed: a song like another would wait for review. */
function inventedLine(seed: number, words: number): string {
  let state = (seed * 2_654_435_761 + 1) % 4_294_967_296
  const next = () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state / 4_294_967_296
  }
  const word = () =>
    Array.from(
      { length: 3 },
      () => SYLLABLES[Math.floor(next() * SYLLABLES.length)],
    ).join('')
  return Array.from({ length: words }, word).join(' ')
}

export const SLIDES_PER_SONG = 4

const seedOf = (text: string) =>
  [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1e9, 7)

export const inventedTitle = (round: string, index: number) =>
  `${round} ${String(index).padStart(5, '0')}`

export function inventedLyrics(round: string, index: number): string[] {
  const seed = seedOf(round) + index * 1000
  return Array.from({ length: SLIDES_PER_SONG }, (_, slide) =>
    inventedLine(seed + slide, 14),
  )
}

/** Songs no library has, as POST /api/songs/batch takes them. */
export const inventedSongs = (round: string, count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => ({
    title: inventedTitle(round, from + i),
    slides: inventedLyrics(round, from + i).map((line, sortOrder) => ({
      content: `<p>${line}</p>`,
      sortOrder,
      label: `V${sortOrder + 1}`,
    })),
  }))
