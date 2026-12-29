import type { StripKind, StripTarget } from '../types'

const KINDS: StripKind[] = [
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
]

/** A strip from its key (`channel:3`, `main`, as mixTargetKey writes it); null for anything else. */
export function parseStripKey(key: string | null): StripTarget | null {
  if (key === 'main') return { kind: 'main' }
  const [kind, number] = key?.split(':') ?? []
  const n = Number(number)
  if (!KINDS.includes(kind as StripKind) || !Number.isInteger(n) || n < 1) {
    return null
  }
  return { kind: kind as Exclude<StripKind, 'main'>, number: n }
}
