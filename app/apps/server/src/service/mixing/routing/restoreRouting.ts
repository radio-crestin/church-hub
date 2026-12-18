import { deleteRoutingRestore } from './deleteRoutingRestore'
import { listPendingRestores } from './listPendingRestores'
import type { RestoreOwner, RoutingWrite } from './types'
import { upsertRoutingRestore } from './upsertRoutingRestore'
import { writeRouting } from './writeRouting'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'
import type { MixWriter } from '../tools/types'

/**
 * Puts back the routing one owner (a recording, the playback) changed on the connected console, newest change
 * first, as one change-log group; another owner's point stays as it is. It is an undo of Church Hub's own change, so
 * the assistant's rate limit and the operator's locks never keep it from going back. The restore point goes once
 * every value reads back; what didn't stays, to try again.
 */
export async function restoreRouting(
  writer: MixWriter,
  owner: RestoreOwner,
): Promise<{
  consoleId: string
  restored: RoutingWrite[]
  complete: boolean
}> {
  const { key } = currentConsole()
  const point = listPendingRestores(key).find(
    (p) => p.owner === owner.kind && p.ownerId === owner.id,
  )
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
    deleteRoutingRestore(key, owner)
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
