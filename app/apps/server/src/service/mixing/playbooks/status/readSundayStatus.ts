import { readPlaybookStatus } from './readPlaybookStatus'
import type { PlaybookStatus } from './types'
import { readPlaybookChecks } from '../checks/readPlaybookChecks'
import type { PlaybookCheck } from '../checks/types'
import { readPlaybookRuns } from '../runs/readPlaybookRuns'
import { SUNDAY_PLAYBOOK_IDS } from '../sundayPlaybooks'

const GOING = new Set(['running', 'waiting-for-user'])

export interface SundayStatus {
  /** The Sunday playbooks in order, each with its steps as they stand. */
  playbooks: PlaybookStatus[]
  /** Other playbooks someone runs now (a line check, a ring-out). */
  others: PlaybookStatus[]
  /** Every check as Church Hub reads it now. */
  checks: PlaybookCheck[]
}

/** Where the Sunday stands: each of its playbooks, the others running now, and every check. */
export function readSundayStatus(): SundayStatus {
  const sunday = new Set<string>(SUNDAY_PLAYBOOK_IDS)
  const running = [
    ...new Set(
      readPlaybookRuns()
        .filter((run) => GOING.has(run.status) && !sunday.has(run.playbookId))
        .map((run) => run.playbookId),
    ),
  ]
  return {
    playbooks: SUNDAY_PLAYBOOK_IDS.map(readPlaybookStatus),
    others: running.flatMap((id) => {
      try {
        return [readPlaybookStatus(id)]
      } catch {
        // A run of a playbook deleted since: nothing to show.
        return []
      }
    }),
    checks: readPlaybookChecks(),
  }
}
