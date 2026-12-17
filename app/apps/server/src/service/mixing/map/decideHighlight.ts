import { readHighlight } from './readHighlight'
import type { MapHighlight } from './types'
import { applyTracked } from '../changes/applyTracked'
import type { TrackedResult } from '../changes/types'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * The person's answer to an agent's proposal: `apply` writes its values as
 * the agent's change (the safety rules still apply), approved by the
 * person; `dismiss` writes nothing. Either way the agent sees it in map_status.
 */
export async function decideHighlight(
  id: string,
  decision: 'apply' | 'dismiss',
  userId: number | null,
): Promise<{ highlight: MapHighlight; result: TrackedResult | null }> {
  const highlight = readHighlight()
  if (!highlight || highlight.id !== id) {
    throw new MixingInputError('That proposal is no longer on screen')
  }
  if (highlight.status !== 'pending') {
    throw new MixingInputError('That highlight has no values waiting')
  }
  const result =
    decision === 'apply'
      ? await applyTracked({
          changes: highlight.changes,
          source: 'ai',
          reason: highlight.reason,
          userId,
          agent: highlight.agent,
        })
      : null
  highlight.status = decision === 'apply' ? 'applied' : 'dismissed'
  highlight.groupId = result?.groupId ?? null
  emitMixingEvent({ type: 'map' })
  return { highlight, result }
}
