import { pendingRestore } from './pendingRestore'
import type { RoutingChange } from './types'
import { upsertRoutingRestore } from './upsertRoutingRestore'
import { writeRouting } from './writeRouting'
import { MixingConflictError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'
import type { MixWriter } from '../tools/types'

/**
 * Changes the connected console's routing for a recording or a playback, saving what it was first, so it can be put
 * back (restoreRouting) even after a crash. A value already saved for an address (an earlier change not put back
 * yet) is kept: it is what the console had before Church Hub touched it. Throws when the console didn't take a
 * change; the restore point stays, to put back what was written.
 */
export async function applyRoutingWithRestore(opts: {
  label: string
  owner: 'recording' | 'playback'
  recordingId?: string
  changes: RoutingChange[]
  writer: MixWriter
}): Promise<{ applied: RoutingChange[] }> {
  if (opts.changes.length === 0) return { applied: [] }
  const { key } = currentConsole()
  const existing = pendingRestore(key)
  const before = { ...existing?.before }
  for (const change of opts.changes) {
    if (change.from !== undefined && !(change.address in before)) {
      before[change.address] = change.from
    }
  }
  upsertRoutingRestore({
    consoleId: key,
    label: existing?.label ?? opts.label,
    before,
    owner: existing?.owner ?? opts.owner,
    recordingId: existing ? existing.recordingId : (opts.recordingId ?? null),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  })
  if (!existing) emitMixingEvent({ type: 'recordings' })
  const { source, userId, agent, reason } = opts.writer
  const written = await writeRouting(opts.changes, {
    source,
    userId,
    agent,
    reason: reason ?? opts.label,
  })
  const failed = written.filter((w) => !w.verified)
  if (failed.length) {
    throw new MixingConflictError(
      `The console did not take ${failed.map((w) => `${w.address} (${w.error})`).join(', ')}. What was changed is saved to put back: usb_routing_restore.`,
    )
  }
  return { applied: opts.changes }
}
