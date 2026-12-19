import { readPlaybookCheck } from '../checks/readPlaybookChecks'
import type { Playbook, ProgressStatus } from '../types'

const MIXER_NAMES = {
  console: 'on the console',
  virtual: "in Church Hub's virtual mixer",
} as const

/**
 * What playbook_progress tells the agent: the step it starts, the mixer it
 * acts on, whether Church Hub already sees it done, and whether the person
 * must act in it.
 */
export function stepHint(
  playbook: Playbook,
  number: number,
  status: ProgressStatus,
): string {
  const step = playbook.steps[number - 1]!
  const heading = `Step ${number}/${playbook.steps.length}: ${step.title}.`
  if (status === 'waiting-for-user') {
    return `${heading} Waiting for the user: ${step.user ?? 'ask them with ask_user and wait for the answer.'}`
  }
  if (status === 'step-done' || status === 'skipped') {
    return number === playbook.steps.length
      ? 'Noted. That was the last step: report status "done".'
      : `Noted. Next: step ${number + 1}, ${playbook.steps[number]!.title}.`
  }
  if (status !== 'running') return 'Noted.'
  const parts = [heading]
  if (step.mixer) {
    parts.push(`It acts ${MIXER_NAMES[step.mixer]}: say so with every change.`)
  }
  if (step.check) {
    const check = readPlaybookCheck(step.check)
    parts.push(
      check.ok
        ? `Church Hub already sees it done (${check.detail}): say so in one line and go on.`
        : `Church Hub doesn't see it done yet (${check.detail}).`,
    )
  }
  if (step.user) {
    parts.push(
      'The user must act in this step: ask them with ask_user and wait for the answer.',
    )
  }
  if (number === playbook.steps.length) parts.push('This is the last step.')
  return parts.join(' ')
}
