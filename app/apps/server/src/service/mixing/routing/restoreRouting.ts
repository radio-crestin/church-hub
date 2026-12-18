import { deleteRoutingRestore } from './deleteRoutingRestore'
import { pendingRestore } from './pendingRestore'
import type { RoutingWrite } from './types'
import { upsertRoutingRestore } from './upsertRoutingRestore'
import { writeRouting } from './writeRouting'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'
import type { MixWriter } from '../tools/types'

/**
 * Puts back the routing Church Hub changed on the connected console (a recording's or a playback's, or one a crash
 * left), newest change first, as one change-log group. It is an undo of Church Hub's own change, so the assistant's
 * rate limit and the operator's locks never keep it from going back. The restore point goes once every value reads
 * back; what didn't stays, to try again.
 */
export async function restoreRouting(writer: MixWriter): Promise<{
  consoleId: string
  restored: RoutingWrite[]
  complete: boolean
}> {
  const { key } = currentConsole()
  const point = pendingRestore(key)
  if (!point) return { consoleId: key, restored: [], complete: true }
  const saved = Object.entries(point.before)
  const restored = await writeRouting(
    saved.map(([address, value]) => ({ address, value })).reverse(),
    {
      source: 'undo',
      userId: writer.userId ?? null,
      agent: writer.agent ?? null,
      reason: `Put back: ${point.label}`,
    },
  )
  const left = new Set(
    restored.filter((r) => !r.verified).map((r) => r.address),
  )
  if (left.size === 0) {
    deleteRoutingRestore(key)
    emitMixingEvent({ type: 'recordings' })
  } else {
    upsertRoutingRestore({
      ...point,
      before: Object.fromEntries(
        saved.filter(([address]) => left.has(address)),
      ),
    })
  }
  return { consoleId: key, restored, complete: left.size === 0 }
}
