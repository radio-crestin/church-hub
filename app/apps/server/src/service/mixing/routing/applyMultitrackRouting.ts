import { getUsbRouting } from './getUsbRouting'
import { requireRoutingSetup } from './requireRoutingSetup'
import type { RecordSource, RoutingChange } from './types'
import { writeRouting } from './writeRouting'
import { MixingConflictError } from '../console/mixingErrors'
import type { ToolWriter } from '../tools/types'

/**
 * Sets the multitrack routing and leaves it set: X32 each input on its own card channel; X Air the recording plan's
 * suggested and approved changes (a send carrying a mix is never touched). Undo it from the change log. Routing is
 * the console's setup: refused without `mixing.setup`.
 */
export async function applyMultitrackRouting(
  writer: ToolWriter,
  source: RecordSource,
): Promise<RoutingChange[]> {
  const changes = (await getUsbRouting(source)).multitrackChanges
  requireRoutingSetup(
    changes.map((c) => c.address),
    writer.permissions,
  )
  const written = await writeRouting(changes, {
    source: writer.source,
    userId: writer.userId,
    agent: writer.agent,
    reason: writer.reason ?? 'Multitrack USB routing',
  })
  const failed = written.filter((w) => !w.verified)
  if (failed.length) {
    throw new MixingConflictError(
      `The console did not take ${failed.map((w) => `${w.address} (${w.error})`).join(', ')}`,
    )
  }
  return changes
}
