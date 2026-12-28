import { type ConsoleState, consoleStates } from './consoleStates'
import { followAddresses } from './followAddresses'
import { isConsoleConnected } from './isConsoleConnected'
import { onConsoleValue } from '../../console/consoleValueListeners'
import { readConsoleValues } from '../../console/readStripValues'
import { mixingLogger } from '../../logger'
import { followsChosenConsole } from '../../mixers/virtual/device/followsChosenConsole'
import { findVirtualMixer } from '../../mixers/virtual/findVirtualMixer'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { emitMixingEvent } from '../../mixingEvents'
import { currentConsole } from '../../recordings/currentConsole'
import { readRouting } from '../../routing/readRouting'
import type { RoutingSnapshot } from '../../routing/types'
import { broadcastRun } from '../engine/broadcastRun'
import { callBroadcast } from '../engine/callBroadcast'
import { readBroadcast } from '../store/readBroadcast'

/** The console as the broadcast mix follows it: its routing and switches, kept current by its own value changes. */
interface Following {
  snapshot: RoutingSnapshot
  watched: Set<string>
  sent: Map<number, boolean>
  unsubscribe: () => void
}

let following: Promise<Following> | null = null

/** Reads the console's routing and switches once, then keeps them by the changes it reports: no polling. */
async function startFollowing(): Promise<Following> {
  const { session } = currentConsole()
  const snapshot = await readRouting(session)
  const addresses = followAddresses(snapshot.kind)
  const values = await readConsoleValues(
    session.driver,
    session.address.kind,
    addresses,
  )
  Object.assign(snapshot.values, Object.fromEntries(values))
  const watched = new Set([...Object.keys(snapshot.values), ...addresses])
  const next: Following = {
    snapshot,
    watched,
    sent: new Map(),
    unsubscribe: onConsoleValue(({ address, value }) => {
      if (!watched.has(address) || snapshot.values[address] === value) return
      snapshot.values[address] = value
      sendConsoleStates({ force: false }).catch((error) =>
        mixingLogger.warn('The broadcast mix missed a console change', {
          error: String(error),
        }),
      )
    }),
  }
  return next
}

/** Stops following the console (the broadcast mix stopped, or the console went). */
export function stopConsoleFollow(): void {
  void following?.then(({ unsubscribe }) => unsubscribe())
  following = null
}

/** The console being followed, read once on first use; a failed read is tried again next time. */
function follow(): Promise<Following> {
  following ??= startFollowing().catch((error) => {
    following = null
    throw error
  })
  return following
}

/** The console's inputs whose channels follow it. */
function followedSources(): number[] {
  return readBroadcast()
    .config.channels.filter(
      (channel) => channel.follow === 'console' && !channel.device,
    )
    .map((channel) => channel.source)
}

/**
 * Tells the running broadcast mix which of its console-following inputs the console has open (all of them while it
 * reads from another console than the chosen one): the ones that changed,
 * or all of them (`force`, after a start).
 */
export async function sendConsoleStates({
  force,
}: {
  force: boolean
}): Promise<void> {
  if (!broadcastRun().running || !isConsoleConnected()) return
  if (followedSources().length === 0) return
  const { snapshot, sent } = await follow()
  // Reading from another console than the chosen one: its mutes say nothing of these inputs, so they stay open.
  const states: ConsoleState[] = followsChosenConsole(
    findVirtualMixer(playingMixerId()),
  )
    ? consoleStates(snapshot, followedSources())
    : followedSources().map((source) => ({ source, open: true }))
  const changed = states.filter(
    ({ source, open }) => force || sent.get(source) !== open,
  )
  if (changed.length === 0) return
  for (const { source, open } of changed) sent.set(source, open)
  await callBroadcast('console', { states: changed }).catch((error) => {
    for (const { source } of changed) sent.delete(source)
    throw error
  })
  emitMixingEvent({ type: 'broadcast' })
}
