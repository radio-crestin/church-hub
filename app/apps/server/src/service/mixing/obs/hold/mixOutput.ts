import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import type { FeedStatus, OutputStatus } from '../../broadcast/types'

type EngineOutput = OutputStatus & { feed: FeedStatus }

/** The broadcast mix's feed for OBS as the engine has it now; null while there is none. */
export async function mixOutput(): Promise<EngineOutput | null> {
  if (!broadcastRun().running) return null
  const { output } = await callBroadcast<{ output?: EngineOutput | null }>(
    'status',
  )
  return output?.target === 'obs' ? output : null
}
