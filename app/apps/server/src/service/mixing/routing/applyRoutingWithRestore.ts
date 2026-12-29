import { listPendingRestores } from './listPendingRestores'
import { takeOverAddress } from './takeOverAddress'
import type { RestoreOwner, RoutingChange } from './types'
import { upsertRoutingRestore } from './upsertRoutingRestore'
import { writeRouting } from './writeRouting'
import { MixingConflictError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'
import type { MixWriter } from '../tools/types'

/**
 * Changes the connected console's routing for its owner (a recording, the playback), saving what it was first in the
 * owner's own restore point, so it can be put back (restoreRouting) even after a crash. A value already saved for an
 * address is kept: it is what the console had before Church Hub touched it; one another owner's point holds (it ended
 * and couldn't put it back) moves into this one, so each address goes back once, by one owner. Throws when the
 * console didn't take a change; the restore point stays, to put back what was written.
 */
export async function applyRoutingWithRestore(opts: {
  label: string
  owner: RestoreOwner
  recordingId?: string
  changes: RoutingChange[]
  writer: MixWriter
  /** Changes only what the computer gets for a moment: outside the agent's pace. */
  unpaced?: boolean
}): Promise<{ applied: RoutingChange[] }> {
  if (opts.changes.length === 0) return { applied: [] }
  const { key } = currentConsole()
  const points = listPendingRestores(key)
  const isOwn = (p: (typeof points)[number]) =>
    p.owner === opts.owner.kind && p.ownerId === opts.owner.id
  const own = points.find(isOwn)
  const others = points.filter((p) => !isOwn(p))
  const before = { ...own?.before }
  for (const change of opts.changes) {
    if (change.from === undefined || change.address in before) continue
    const held = others.find((p) => change.address in p.before)
    before[change.address] = held
      ? takeOverAddress(held, change.address)
      : change.from
  }
  upsertRoutingRestore({
    consoleId: key,
    label: own?.label ?? opts.label,
    before,
    owner: opts.owner.kind,
    ownerId: opts.owner.id,
    recordingId: own ? own.recordingId : (opts.recordingId ?? null),
    createdAt: new Date().toISOString(),
  })
  if (!own) emitMixingEvent({ type: 'recordings' })
  const { source, userId, agent, reason } = opts.writer
  const written = await writeRouting(opts.changes, {
    source,
    userId,
    agent,
    reason: reason ?? opts.label,
    ...(opts.unpaced && { unpaced: true }),
  })
  const failed = written.filter((w) => !w.verified)
  if (failed.length) {
    throw new MixingConflictError(
      `The console did not take ${failed.map((w) => `${w.address} (${w.error})`).join(', ')}. What was changed is saved to put back: usb_routing_restore.`,
    )
  }
  return { applied: opts.changes }
}
