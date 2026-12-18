import { readPlaybookStatus } from './readPlaybookStatus'
import type { PlaybookStatus } from './types'
import { readPlaybookChecks } from '../checks/readPlaybookChecks'
import type { PlaybookCheck } from '../checks/types'
import { SUNDAY_PLAYBOOK_IDS } from '../sundayPlaybooks'

export interface SundayStatus {
  /** The Sunday playbooks in order, each with its steps as they stand. */
  playbooks: PlaybookStatus[]
  /** Every check as Church Hub reads it now. */
  checks: PlaybookCheck[]
}

/** Where the Sunday stands: each of its playbooks, and every check now. */
export function readSundayStatus(): SundayStatus {
  return {
    playbooks: SUNDAY_PLAYBOOK_IDS.map(readPlaybookStatus),
    checks: readPlaybookChecks(),
  }
}
