import type { ImportContext, ImportPlan } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { RoutingSnapshot } from '../../routing/types'
import { getRecording } from '../getRecording'

/** The routing a mapping by USB input reads: a recording's saved one when asked, else the console's now. */
export function routingToUse(
  context: ImportContext,
  routingFrom?: string,
): { snapshot: RoutingSnapshot | null; from?: ImportPlan['routingFrom'] } {
  if (!routingFrom) return { snapshot: context.routing }
  const recording = getRecording(routingFrom)
  const before = recording.routing.before
  if (
    !before ||
    before.kind !== context.routingKind ||
    Object.keys(before.values).length === 0
  ) {
    throw new MixingInputError(
      `"${recording.name}" has no saved ${context.routingKind === 'xair' ? 'X Air' : 'X32'} USB routing to map with.`,
    )
  }
  return {
    snapshot: before,
    from: {
      recordingId: recording.id,
      name: recording.name,
      at: recording.createdAt,
    },
  }
}
