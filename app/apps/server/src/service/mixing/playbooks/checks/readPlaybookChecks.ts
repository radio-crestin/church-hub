import { PLAYBOOK_CHECK_IDS, type PlaybookCheckId } from './checkIds'
import { CHECK_READERS } from './checkReaders'
import type { PlaybookCheck } from './types'
import { mixingLogger } from '../../logger'

/** One check now; one that can't be read is not done, and its error is logged. */
export function readPlaybookCheck(id: PlaybookCheckId): PlaybookCheck {
  try {
    return { id, ...CHECK_READERS[id].read() }
  } catch (error) {
    mixingLogger.warn('A playbook check could not be read', {
      id,
      error: String(error),
    })
    return { id, ok: false, detail: 'Church Hub could not read it' }
  }
}

/** Every check now. */
export function readPlaybookChecks(): PlaybookCheck[] {
  return PLAYBOOK_CHECK_IDS.map(readPlaybookCheck)
}
