import { listPendingRestores } from './listPendingRestores'
import { ownerOf } from './ownerOf'
import { refuseWhileOwnersRun } from './refuseWhileOwnersRun'
import { requireRoutingSetup } from './requireRoutingSetup'
import { restoreRouting } from './restoreRouting'
import type { RoutingWrite } from './types'
import { currentConsole } from '../recordings/currentConsole'
import type { ToolWriter } from '../tools/types'

/**
 * Puts back every restore point on the connected console (after a crash, or a restore that failed), each owner's
 * as one change-log group. Refuses while an owner still runs: stopping it puts its routing back; and without
 * `mixing.setup` (routing is the console's setup).
 */
export async function restorePending(writer: ToolWriter): Promise<{
  consoleId: string
  restored: RoutingWrite[]
  complete: boolean
}> {
  const { key } = currentConsole()
  const points = listPendingRestores(key)
  refuseWhileOwnersRun(points)
  requireRoutingSetup(
    points.flatMap((p) => Object.keys(p.before)),
    writer.permissions,
  )
  const restored: RoutingWrite[] = []
  let complete = true
  for (const point of points.reverse()) {
    const result = await restoreRouting(writer, ownerOf(point))
    restored.push(...result.restored)
    complete &&= result.complete
  }
  return { consoleId: key, restored, complete }
}
