import { planPlaybackInputs } from './planPlaybackInputs'
import { readRouting } from './readRouting'
import type { RoutingChange } from './types'
import type { PlanText } from '../planText/planText'
import { currentConsole } from '../recordings/currentConsole'

/**
 * What playing into `channels` changes on the connected console: each switched to its USB return (X32 and the
 * practice mixer: whole blocks of 8). `channels`: those that will hear USB. Writes nothing.
 */
export async function planPlaybackRouting(channels: number[]): Promise<{
  changes: RoutingChange[]
  channels: number[]
  notes?: PlanText[]
}> {
  const plan = planPlaybackInputs(
    await readRouting(currentConsole().session),
    channels,
  )
  return {
    changes: plan.changes,
    channels: plan.channelsOnUsb,
    ...(plan.notes.length > 0 && { notes: plan.notes }),
  }
}
