import { approvalsFor } from './approvalsFor'
import { decideRecordingPrefs } from './decideRecordingPrefs'
import { planXairRecording } from './planXairRecording'
import type { RecordingPrefs } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { currentConsole } from '../../recordings/currentConsole'
import { readRouting } from '../readRouting'
import { savedCardCarried } from '../savedCardCarried'
import type { RecordSource } from '../types'

/**
 * Remembers the user's choice about the connected X Air's suggested USB send changes. An approval keeps what the
 * send carries before and after, and the input patch, from the plan now: an id the plan doesn't offer now is refused.
 */
export async function decideRecordingRouting(
  approved: string[],
  declined: string[],
  source: RecordSource,
): Promise<RecordingPrefs> {
  const { session, key } = currentConsole()
  const snapshot = await readRouting(session)
  if (snapshot.kind !== 'xair') {
    throw new MixingInputError(
      'Recording settings are for an X Air: an X32 and a WING record each input on its own USB channel, nothing to choose',
    )
  }
  if (approved.length === 0) return decideRecordingPrefs(key, [], declined)
  const { carried, carriedWhy } = savedCardCarried(key, 'xair')
  const plan = planXairRecording(snapshot, key, { carried, carriedWhy, source })
  const offered = new Set(plan.proposals.map((p) => p.id))
  const unknown = approved.filter((id) => !offered.has(id))
  if (unknown.length) {
    throw new MixingInputError(
      `Not suggested now: ${unknown.join(', ')}. The suggestions are ${[...offered].join(', ') || 'none'} (usb_routing_get)`,
    )
  }
  return decideRecordingPrefs(key, approvalsFor(plan, approved), declined)
}
