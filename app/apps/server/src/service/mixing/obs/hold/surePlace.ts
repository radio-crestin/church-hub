import { cardSlip, JUMP_MS } from './cardSlip'
import { inputOpened } from './inputOpened'
import { reopenInput } from './reopenInput'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import type { ObsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'
import { syncState } from '../run/syncState'
import { CALM_MS, offAir } from '../sound/applyWaiting'
import { isSwitchingObs } from '../sound/switchingObs'
import type { HeldSound } from '../types'

/** A card's sound comes this late on a computer that is only busy. */
const BUSY_MS = 25
/** OBS and Church Hub don't get the card's sound at the same moment. */
const NEAR_MS = 10
/** A card that keeps getting lost isn't opened over and over. */
const AGAIN_MS = 10 * 60_000

/** Since when the card is watched, and when its sound last came late; null: nobody watches it now. */
let watched: { since: number; late: number } | null = null
const stalledAt = new Map<string, number>()
const reopenedAt = new Map<string, number>()

/** The inputs OBS plays the card with by itself, kept in sync. */
const straight = () =>
  (syncState().sounds ?? [])
    .map(({ name }) => name)
    .filter((name) => name !== OBS_FEED)

/**
 * Notes how late the card's sound came at worst since the last look; null: nobody watches it now. Sound that comes
 * later than `JUMP_MS` after what OBS counts on, it plays that much later from then on.
 */
export function noteStall(lateMs: number | null): void {
  if (lateMs === null) {
    watched = null
    return
  }
  const now = Date.now()
  watched ??= { since: now, late: now }
  if (lateMs < BUSY_MS) return
  watched.late = now
  for (const name of straight()) {
    if (lateMs - (cardSlip(name) ?? 0) > JUMP_MS - NEAR_MS) {
      stalledAt.set(name, now)
    }
  }
}

/** The computer stalled since OBS opened this input's card: it may play its sound late. */
export function stalled(name: string): boolean {
  const opened = inputOpened(name)
  return opened !== null && (stalledAt.get(name) ?? 0) > opened.at
}

/** It was lined up where a stalled computer had put it, and OBS opened its card again since: it plays elsewhere now. */
export const movedSince = ({ name, at, unsure }: HeldSound): boolean =>
  unsure === true && (inputOpened(name)?.at ?? 0) > at

/** The card was watched since OBS opened it, and nothing stalled: where OBS plays its sound is known. */
function sure(name: string): boolean {
  const opened = inputOpened(name)
  return (
    opened !== null &&
    watched !== null &&
    watched.since <= opened.at &&
    !stalled(name)
  )
}

/** Off air, on a computer that is calm again, has OBS open a card again whose sound it may play in another place. */
export async function makeSure(
  obs: ObsRequester,
  now = Date.now(),
): Promise<void> {
  if (!offAir(now) || isSyncTestRunning() || isSwitchingObs()) return
  if (!watched || now - watched.late < CALM_MS) return
  for (const name of straight()) {
    const lately = now - (reopenedAt.get(name) ?? 0) < AGAIN_MS
    if (sure(name) || (lately && !stalled(name))) continue
    reopenedAt.set(name, now)
    await reopenInput(obs, name)
    mixingLogger.info('OBS sound: its card was opened again', { input: name })
  }
}
