import { comparableTitle } from './readFileName'
import type { Songbook } from './songTitleIndex'

/** Without its name on the folder, a songbook has at least half its numbers. */
const LEAST_SHARE = 0.5

/** Whether a folder's path names the songbook: "Midi PDC", "Pe drumul credinței". */
function isNamed(folder: string, songbook: Songbook): boolean {
  const path = ` ${comparableTitle(folder)} `
  const names = [songbook.name, songbook.initials ?? '']
    .map(comparableTitle)
    .filter((name) => name.length >= 3)
  return names.some((name) => path.includes(` ${name} `))
}

/**
 * The songbook whose songs a folder's numbered files are: the one its path
 * names, else the one whose numbers are the most like the files' ("001cart"
 * to "456cart" is the songbook with 456 songs, not the one with a thousand).
 */
export function songbookOfFolder(
  folder: string,
  fileNumbers: ReadonlySet<number>,
  songbooks: readonly Songbook[],
): Songbook | null {
  let best: Songbook | null = null
  let bestScore = 0
  for (const songbook of songbooks) {
    let shared = 0
    for (const number of fileNumbers) {
      if (songbook.songsByNumber.has(number)) shared++
    }
    const all = fileNumbers.size + songbook.songsByNumber.size - shared
    const named = isNamed(folder, songbook)
    if (shared === 0) continue
    if (!named && shared / fileNumbers.size < LEAST_SHARE) continue
    const score = shared / all + (named ? 1 : 0)
    if (score > bestScore) {
      best = songbook
      bestScore = score
    }
  }
  return best
}
