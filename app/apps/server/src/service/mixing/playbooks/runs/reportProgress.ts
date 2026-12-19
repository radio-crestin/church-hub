import { deletePlaybookRunsBefore } from './deletePlaybookRunsBefore'
import { markStep } from './markStep'
import { postStepToChat } from './postStepToChat'
import { readPlaybookRuns } from './readPlaybookRuns'
import { runKey } from './runKey'
import { stepHint } from './stepHint'
import { upsertPlaybookRun } from './upsertPlaybookRun'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { RUN_MAX_AGE_MS } from '../constants'
import { getPlaybook } from '../getPlaybook'
import type { ProgressStatus, RunStatus } from '../types'

const GOING = new Set<RunStatus>(['running', 'waiting-for-user'])

/**
 * Records where the caller is in a playbook, so Mixing shows it: a step
 * started, done or skipped (marked for the playbook's day; starting the next
 * step marks the one before done), or the playbook ended. The caller's
 * Church Hub chat gets each step done. Replies with what the step asks for.
 */
export function reportProgress(
  progress: {
    playbookId: string
    step: number
    status: ProgressStatus
    note?: string
  },
  caller: ToolCaller,
): string {
  const detail = getPlaybook(progress.playbookId)
  const { steps } = detail.playbook
  const current = steps[progress.step - 1]
  if (!current) {
    throw new MixingInputError(
      `No step ${progress.step}; "${progress.playbookId}" has ${steps.length} steps`,
    )
  }
  const now = Date.now()
  deletePlaybookRunsBefore(now - RUN_MAX_AGE_MS)
  const key = runKey(caller)
  const before = readPlaybookRuns(now).find(
    (run) =>
      run.key === key &&
      run.playbookId === progress.playbookId &&
      GOING.has(run.status),
  )
  const note = progress.note ?? null
  const finished = (step: number, status: 'step-done' | 'skipped' | 'done') => {
    markStep(
      detail,
      step,
      status === 'skipped' ? 'skipped' : 'done',
      caller,
      note,
    )
    postStepToChat(caller.sessionId, detail, step, status, note)
  }
  // Going on to a later step: the one it was on is done.
  if (progress.status === 'running' && before && before.step < progress.step) {
    markStep(detail, before.step, 'done', caller, null, { keep: true })
    postStepToChat(
      caller.sessionId,
      detail,
      before.step,
      'step-done',
      before.note ?? null,
    )
  }
  if (progress.status === 'step-done' || progress.status === 'skipped') {
    finished(progress.step, progress.status)
  } else if (progress.status === 'done') {
    finished(progress.step, 'done')
  } else if (progress.status === 'failed' || progress.status === 'stopped') {
    postStepToChat(
      caller.sessionId,
      detail,
      progress.step,
      progress.status,
      note,
    )
  }
  const runStatus: RunStatus =
    progress.status === 'step-done' || progress.status === 'skipped'
      ? 'running'
      : progress.status
  upsertPlaybookRun({
    key,
    agent: caller.kind === 'agent' ? caller.agent : null,
    playbookId: progress.playbookId,
    playbookTitle: detail.playbook.title,
    step: progress.step,
    totalSteps: steps.length,
    stepTitle: current.title,
    status: runStatus,
    ...(note && { note }),
    updatedAt: new Date(now).toISOString(),
    sessionId: caller.sessionId ?? null,
  })
  return stepHint(detail.playbook, progress.step, progress.status)
}
