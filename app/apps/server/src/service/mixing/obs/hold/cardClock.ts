import { saveSyncState, syncState } from '../run/syncState'

/** The least time the card is watched before its rate is believed; the longer it goes on, the better it is known. */
const LEARN_MS = 3 * 60_000
/** More than any card runs off, in ms per ms, and the blocks' own unevenness: beyond it, another feed began. */
const FASTEST = 1e-3
const UNEVEN_MS = 5

interface Look {
  at: number
  aheadMs: number
}

let total = 0
let last = Date.now()
/** The feed's first look and its latest: one run of the same count. */
let run: { first: Look; latest: Look } | null = null

const ppm = () => syncState().cardPpm ?? null

/** How far the mixer's sound card ran ahead of this computer's clock since Church Hub started, in ms. */
export const cardAhead = (): number =>
  total + ((Date.now() - last) * (ppm() ?? 0)) / 1e6

/** The card's rate against this computer's clock, in parts per million; null until it was watched long enough once. */
export const cardRate = ppm

function learn({ first, latest }: { first: Look; latest: Look }): void {
  const watched = latest.at - first.at
  if (watched < LEARN_MS) return
  const rate = ((latest.aheadMs - first.aheadMs) / watched) * 1e6
  if (Math.abs(rate - (ppm() ?? Number.POSITIVE_INFINITY)) < 0.5) return
  syncState().cardPpm = Math.round(rate * 10) / 10
  saveSyncState()
}

/**
 * Keeps count of the card's clock from what the running feed says (`cardAheadMs`; null: no feed runs, the last known
 * rate goes on).
 */
export function noteCard(aheadMs: number | null): void {
  const at = Date.now()
  const passed = at - last
  const look = aheadMs === null ? null : { at, aheadMs }
  const step = run && look ? look.aheadMs - run.latest.aheadMs : null
  const same = step !== null && Math.abs(step) <= passed * FASTEST + UNEVEN_MS
  total += same ? step : (passed * (ppm() ?? 0)) / 1e6
  last = at
  run = look && { first: same && run ? run.first : look, latest: look }
  if (run) learn(run)
}
