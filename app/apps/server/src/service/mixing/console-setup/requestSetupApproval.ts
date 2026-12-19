import { requireOpenSetup } from './requireOpenSetup'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { summarizeDiff } from './summarizeDiff'

/**
 * An agent never applies a setup itself: its apply marks the plan as waiting
 * for a person, who reviews the diff in the app and applies it there.
 */
export function requestSetupApproval(setupId: string, agent: string) {
  const setup = requireOpenSetup(setupId)
  upsertConsoleSetup({
    ...setup,
    status: 'awaiting-approval',
    requestedBy: agent,
  })
  return {
    status: 'awaiting-approval' as const,
    setupId,
    summary: summarizeDiff(setup.diff.groups, setup.plan),
    next: 'The user reviews and applies it in Mixing › Settings › Console setup',
  }
}
