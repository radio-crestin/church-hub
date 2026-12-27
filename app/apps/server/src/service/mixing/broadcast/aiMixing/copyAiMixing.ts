import { upsertBroughtOver } from './broughtOver'
import { broughtOverChanges } from './broughtOverChanges'
import { whyNotCopy } from './whyNotCopy'
import { mixingLogger } from '../../logger'
import type { PlanText } from '../../planText/planText'
import { applyBroadcastTracked } from '../changes/applyBroadcastTracked'
import type { BroadcastWriter } from '../changes/types'

/** The reason its changes are logged with: Changes shows "Copied from AI Mixing". */
export const COPY_REASON = 'import:ai-mixing'

/**
 * Copies AI Mixing's virtual mixer: its whole setup and its sound card settings take the place of the broadcast mix's
 * here, as one change that one undo takes back. AI Mixing's files are only read, the mix isn't started, and what OBS
 * and the stream play stays as it is. Returns why it couldn't; null: it is copied.
 */
export async function copyAiMixing(
  writer: BroadcastWriter,
): Promise<PlanText | null> {
  const ready = whyNotCopy()
  if (ready.why) return ready.why
  const { setup, consoleId } = ready
  const { changes, left } = await broughtOverChanges(setup, consoleId)
  // Asked again: checking the setup took a moment, and a service may have started in it.
  const { why } = whyNotCopy()
  if (why) return why
  const { groupId } = await applyBroadcastTracked({
    ...writer,
    reason: COPY_REASON,
    changes,
  })
  upsertBroughtOver({ at: Date.now(), groupId, left })
  mixingLogger.info("AI Mixing's virtual mixer was brought over", {
    folder: setup.folder,
    changes: changes.length,
    left: left.map((l) => l.key),
  })
  return null
}
