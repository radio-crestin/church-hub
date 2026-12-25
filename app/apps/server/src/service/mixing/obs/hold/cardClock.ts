import { saveSyncState, syncState } from '../run/syncState'

/** The least time the card is watched before its rate is believed; the longer it goes on, the better it is known. */
const LEARN_MS = 3 * 60_000
/**
 * More than any card runs off, in ms per ms, and the blocks' own unevenness: beyond it, another feed began, or sound was
 * lost on the way here.
 */
const FASTEST = 3e-4
const UNEVEN_MS = 5

/** What the audio process says of the card's clock: how far it ran ahead since `run` began. */
export interface CardLook {
  run: string
  aheadMs: number
  /** How late its sound came at worst since the last look, where OBS plays the card by itself. */
  lateMs?: number
}
type Look = CardLook & { at: number }

/** How far the card ran ahead, and the time that passed while neither its clock nor its rate was known. */
export interface CardCount {
  aheadMs: number
  blindMs: number
}

let counted: CardCount = { aheadMs: 0, blindMs: 0 }
let last = Date.now()
/** The run's first look and its latest: one and the same count. */
let run: { first: Look; latest: Look } | null = null

/** The card's rate against this computer's clock, in parts per million; null until it was watched long enough once. */
export const cardRate = () => syncState().cardPpm ?? null

export function setCardRate(ppm: number | undefined): void {
  syncState().cardPpm = ppm
  saveSyncState()
}

/** The count `ms` later (or earlier), with nobody watching the card. */
export function unwatched(count: CardCount, ms: number): CardCount {
  const rate = cardRate()
  return rate === null
    ? { ...count, blindMs: count.blindMs + ms }
    : { ...count, aheadMs: count.aheadMs + (ms * rate) / 1e6 }
}

/** The count now, since Church Hub started. */
export const cardCount = (): CardCount => unwatched(counted, Date.now() - last)

/** How far the card ran ahead of this computer's clock since `then`, in ms. */
export function aheadSince(then: CardCount): number {
  const now = cardCount()
  const blindMs = now.blindMs - then.blindMs
  return now.aheadMs - then.aheadMs + (blindMs * (cardRate() ?? 0)) / 1e6
}

function learn({ first, latest }: { first: Look; latest: Look }): void {
  const watched = latest.at - first.at
  if (watched < LEARN_MS) return
  const rate = ((latest.aheadMs - first.aheadMs) / watched) * 1e6
  if (Math.abs(rate - (cardRate() ?? Number.POSITIVE_INFINITY)) < 0.5) return
  setCardRate(Math.round(rate * 10) / 10)
}

/** Keeps count of the card's clock; null: nobody watches it now, and its last known rate goes on. */
export function noteCard(card: CardLook | null): void {
  const at = Date.now()
  const passed = at - last
  const look = card && { ...card, at }
  const step =
    look && run?.latest.run === look.run
      ? look.aheadMs - run.latest.aheadMs
      : null
  const same = step !== null && Math.abs(step) <= passed * FASTEST + UNEVEN_MS
  counted = same
    ? { ...counted, aheadMs: counted.aheadMs + step }
    : unwatched(counted, passed)
  last = at
  run = look && { first: same && run ? run.first : look, latest: look }
  if (run) learn(run)
}
