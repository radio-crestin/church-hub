import { basename, extname } from 'node:path'

import { dateStampOf } from './dateStampOf'
import { TAKE_GAP_SECONDS } from './takeGap'
import { takeNumberOf, withoutTakeNumber } from './takeNumberOf'
import type { SessionTake } from './types'

export interface StemTakes {
  /** Each file's take (SessionTake.id) and its name without the take number or date. */
  files: Array<{ take: string; base: string }>
  takes: SessionTake[]
}

/**
 * The takes in a folder of stems, when every file's name ends in a take number ("Kick_Take_3", as Waveform names
 * them) or carries a date ("2026-10-18 Kick", "Kick_20261018_1530") and they make two takes or more: stamps within
 * TAKE_GAP_SECONDS of the one before go together. Else null: the folder is one take.
 */
export function stemTakes(files: string[]): StemTakes | null {
  const bases = files.map((f) => basename(f, extname(f)))
  const numbers = files.map(takeNumberOf)
  if (numbers.every((n) => n !== undefined)) {
    const ids = [...new Set(numbers as number[])].sort((a, b) => a - b)
    if (ids.length < 2) return null
    return {
      files: bases.map((b, i) => ({
        take: String(numbers[i]),
        base: withoutTakeNumber(b),
      })),
      takes: ids.map((n) => ({
        id: String(n),
        number: n,
        start: 0,
        end: 0,
        inEdit: true,
      })),
    }
  }
  const stamps = bases.map(dateStampOf)
  if (stamps.some((s) => !s)) return null
  const takes: SessionTake[] = []
  const takeOf: string[] = []
  let last = -Infinity
  const ordered = stamps
    .map((s, i) => ({ s: s as NonNullable<typeof s>, i }))
    .sort((a, b) => a.s.at - b.s.at)
  for (const { s, i } of ordered) {
    if (s.at - last > TAKE_GAP_SECONDS * 1000) {
      takes.push({
        id: s.id,
        label: s.label,
        date: new Date(s.at).toISOString(),
        start: 0,
        end: 0,
        inEdit: true,
      })
    }
    last = s.at
    takeOf[i] = (takes.at(-1) as SessionTake).id
  }
  if (takes.length < 2) return null
  // "Gig_2026-10-18_Kick" → "Gig_Kick", so the shared "Gig_" goes as it does without a date.
  const strip = (b: string, at: number, length: number) =>
    `${b.slice(0, at).replace(/[-_. ]+$/, '')}_${b.slice(at + length).replace(/^[-_. ]+/, '')}`.replace(
      /^[-_ ]+|[-_ ]+$/g,
      '',
    )
  return {
    files: bases.map((b, i) => {
      const stamp = stamps[i] as NonNullable<(typeof stamps)[number]>
      return {
        take: takeOf[i] as string,
        base: strip(b, stamp.index, stamp.length),
      }
    }),
    takes,
  }
}
