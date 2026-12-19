import { requireRoutingSetup } from './requireRoutingSetup'
import { routingBusyError } from './routingBusyError'
import { routingHolders } from './routingHolders'
import type { RoutingWrite } from './types'
import { writeRouting } from './writeRouting'
import { MixingInputError } from '../console/mixingErrors'
import { currentConsole } from '../recordings/currentConsole'
import { getRecording } from '../recordings/getRecording'
import type { ToolWriter } from '../tools/types'

/**
 * Sets the connected console's USB routing back to how it was before a recording changed it (its saved `before`);
 * refused while a recording or the playback runs on it, and without `mixing.setup` (routing is the console's setup).
 */
export async function restoreFromRecording(
  recordingId: string,
  writer: ToolWriter,
): Promise<{ consoleId: string; restored: RoutingWrite[]; complete: boolean }> {
  const { key } = currentConsole()
  const running = routingHolders.get(key)
  if (running) throw routingBusyError(running)
  const recording = getRecording(recordingId)
  if (recording.device.consoleId !== key) {
    throw new MixingInputError(
      `"${recording.name}" was recorded on ${recording.device.name}, not on the console connected now`,
    )
  }
  const before = recording.routing.before?.values
  if (!before) {
    throw new MixingInputError(`"${recording.name}" saved no routing`)
  }
  const writes = recording.routing.changed
    .filter((change) => before[change.address] !== undefined)
    .map((change) => ({
      address: change.address,
      value: before[change.address] as string | number,
    }))
  requireRoutingSetup(
    writes.map((w) => w.address),
    writer.permissions,
  )
  const restored = await writeRouting(writes, {
    source: writer.source,
    userId: writer.userId,
    agent: writer.agent,
    reason: `Routing as before "${recording.name}"`,
  })
  return {
    consoleId: key,
    restored,
    complete: restored.every((r) => r.verified),
  }
}
