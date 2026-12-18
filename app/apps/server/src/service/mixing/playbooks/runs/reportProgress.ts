import { deletePlaybookRunsBefore } from './deletePlaybookRunsBefore'
import { runKey } from './runKey'
import { upsertPlaybookRun } from './upsertPlaybookRun'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { RUN_MAX_AGE_MS } from '../constants'
import { getPlaybook } from '../getPlaybook'
import type { RunStatus } from '../types'

/**
 * Records where the caller is in a playbook, so Mixing shows it, and says
 * what the step asks for: "Step n/N: title." and whether the user must act.
 */
export function reportProgress(
  progress: {
    playbookId: string
    step: number
    status: RunStatus
    note?: string
  },
  caller: ToolCaller,
): string {
  const { playbook } = getPlaybook(progress.playbookId)
  const { steps } = playbook
  const current = steps[progress.step - 1]
  if (!current) {
    throw new MixingInputError(
      `No step ${progress.step}; "${progress.playbookId}" has ${steps.length} steps`,
    )
  }
  const now = Date.now()
  deletePlaybookRunsBefore(now - RUN_MAX_AGE_MS)
  upsertPlaybookRun({
    key: runKey(caller),
    agent: caller.kind === 'agent' ? caller.agent : null,
    playbookId: progress.playbookId,
    playbookTitle: playbook.title,
    step: progress.step,
    totalSteps: steps.length,
    stepTitle: current.title,
    status: progress.status,
    ...(progress.note && { note: progress.note }),
    updatedAt: new Date(now).toISOString(),
  })
  const heading = `Step ${progress.step}/${steps.length}: ${current.title}.`
  if (progress.status === 'waiting-for-user') {
    return `${heading} Waiting for the user: ${current.user ?? 'ask them in the chat and wait for the answer.'}`
  }
  if (progress.status !== 'running') return 'Noted.'
  const userMustAct = current.user
    ? ' The user must act in this step: ask them in the chat and wait for the answer.'
    : ''
  const last = progress.step === steps.length ? ' This is the last step.' : ''
  return `${heading}${userMustAct}${last}`
}
