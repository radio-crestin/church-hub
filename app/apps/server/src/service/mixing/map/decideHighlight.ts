import { readHighlight } from './readHighlight'
import type { MapHighlight } from './types'
import { applyTracked } from '../changes/applyTracked'
import { resumeLocks } from '../changes/locks/resumeLocks'
import { mixValueKey } from '../changes/mixValueKey'
import type { TrackedResult } from '../changes/types'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * The person's answer to an agent's proposal: `apply` writes its values as
 * the agent's change, approved by the person; `dismiss` writes nothing.
 * Applying is the person's own choice for these parameters, so it resumes
 * any they hold by hand (the other safety rules still apply). Either way
 * the agent sees it in map_status.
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
  if (decision === 'apply') {
    resumeLocks(
      highlight.changes.map((change) =>
        mixValueKey(change.target, change.param),
      ),
    )
  }
  const result =
    decision === 'apply'
      ? await applyTracked({
          changes: highlight.changes,
          source: 'ai',
          reason: highlight.reason,
          userId,
          agent: highlight.agent,
          ...(highlight.target && {
            mixer: { kind: highlight.target.kind, id: highlight.target.id },
          }),
        })
      : null
  highlight.status = decision === 'apply' ? 'applied' : 'dismissed'
  highlight.groupId = result?.groupId ?? null
  highlight.skipped = result?.skipped.length ?? 0
  emitMixingEvent({ type: 'map' })
  return { highlight, result }
}
