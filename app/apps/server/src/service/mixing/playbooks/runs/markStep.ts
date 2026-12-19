import type { ToolCaller } from '../../mcp/types'
import { localDate } from '../../stage/localDate'
import { deletePlaybookMarksBefore } from '../marks/deletePlaybookMarksBefore'
import { markDay } from '../marks/markDay'
import { readPlaybookMarks } from '../marks/readPlaybookMarks'
import { upsertPlaybookMark } from '../marks/upsertPlaybookMark'
import type { PlaybookDetail } from '../types'

/** Marks are kept a week, then dropped. */
const KEEP_DAYS = 8

/**
 * Marks a step done or skipped for its playbook's day, by the caller.
 * `keep`: only when it has no mark yet (a step done by going on).
 */
export function markStep(
  detail: PlaybookDetail,
  step: number,
  state: 'done' | 'skipped',
  caller: ToolCaller,
  note: string | null,
  { keep = false }: { keep?: boolean } = {},
): void {
  const day = markDay(detail.playbook.cadence)
  if (
    keep &&
    readPlaybookMarks(day).some(
      (mark) => mark.playbookId === detail.id && mark.step === step,
    )
  ) {
    return
  }
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - KEEP_DAYS)
  deletePlaybookMarksBefore(localDate(cutoff))
  upsertPlaybookMark({
    day,
    playbookId: detail.id,
    step,
    state,
    byAgent: caller.kind === 'agent' ? caller.agent : null,
    byUserId: caller.kind === 'user' ? caller.userId : null,
    note,
    markedAt: Date.now(),
  })
}
