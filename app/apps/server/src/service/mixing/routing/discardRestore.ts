import { deleteRoutingRestore } from './deleteRoutingRestore'
import { listPendingRestores } from './listPendingRestores'
import { ownerOf } from './ownerOf'
import { refuseWhileOwnersRun } from './refuseWhileOwnersRun'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'

/** Forgets the connected console's restore points, leaving the console as it is; refused while their owner runs. */
export function discardRestore(): { consoleId: string; discarded: boolean } {
  const { key } = currentConsole()
  const points = listPendingRestores(key)
  if (points.length === 0) return { consoleId: key, discarded: false }
  refuseWhileOwnersRun(points)
  for (const point of points) deleteRoutingRestore(key, ownerOf(point))
  emitMixingEvent({ type: 'recordings' })
  return { consoleId: key, discarded: true }
}
