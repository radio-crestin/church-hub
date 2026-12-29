import { importHold } from './importHold'
import { queueCopies } from './queueCopies'
import { readSources } from './readSources'
import { sourceStates } from './sourceStates'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import { type PlanText, text } from '../../planText/planText'
import { deleteRecording } from '../deleteRecording'
import { diskSpace } from '../diskSpace'
import { isImporting } from '../import/runningImports'
import { listRecordings } from '../listRecordings'
import type { Recording } from '../types'

/** Left free on the disk after an import, for the next recording and everything else on the computer. */
export const KEEP_FREE_BYTES = 1024 ** 3

/**
 * Brings the chosen recordings of AI Mixing ("all": every one not here yet). Those here already are left as they
 * are; one whose import was cut short is brought again from the start; one with nothing to hear never comes. Returns them importing: their sound follows.
 */
export async function startAiMixingImport(
  ids: string[] | 'all',
  folder?: string,
): Promise<{
  recordings: Recording[]
  alreadyHere: string[]
  noSound: { id: string; why: PlanText | null }[]
}> {
  const hold = importHold()
  if (hold) {
    throw new MixingConflictError(
      'A service is live or a recording runs: nothing is imported until it ends.',
      hold,
    )
  }
  const sources = await readSources(folder)
  const states = sourceStates(sources)
  const unknown = ids === 'all' ? [] : ids.filter((id) => !states.has(id))
  if (unknown.length) {
    throw new MixingInputError(
      `Not among AI Mixing's recordings: ${unknown.join(', ')}. See recording_import_ai_mixing_scan.`,
      text('aiMixingRecordings.gone'),
    )
  }
  const chosen = sources.filter(({ id }) => ids === 'all' || ids.includes(id))
  const wanted = chosen.filter(({ id }) => states.get(id) === 'new')
  const bytes = wanted.reduce((sum, source) => sum + source.bytes, 0)
  if (bytes > diskSpace().freeBytes - KEEP_FREE_BYTES) {
    throw new MixingConflictError(
      `Not enough free space: ${bytes} bytes are needed, with ${KEEP_FREE_BYTES} left free.`,
      text('aiMixingRecordings.noSpace'),
    )
  }
  const cutShort = new Set(listRecordings().map((r) => r.id))
  for (const { id } of wanted) if (cutShort.has(id)) await deleteRecording(id)
  return {
    // Asked for twice at once: the first one brings it.
    recordings: queueCopies(wanted.filter(({ id }) => !isImporting(id))),
    alreadyHere: chosen
      .filter(({ id }) => ['here', 'importing'].includes(states.get(id) ?? ''))
      .map(({ id }) => id),
    /** Those with nothing to hear, and why. */
    noSound: chosen
      .filter(({ id }) => states.get(id) === 'silent')
      .map(({ id, noSound }) => ({ id, why: noSound })),
  }
}
