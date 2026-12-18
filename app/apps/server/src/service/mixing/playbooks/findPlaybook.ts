import { builtinPlaybook } from './builtinPlaybook'
import { readStoredPlaybook } from './readStoredPlaybooks'
import { toPlaybookDetail } from './toPlaybookDetail'
import type { PlaybookDetail } from './types'

/** The playbook as the agent should follow it (the user's copy first, then the built-in), or null. */
export function findPlaybook(id: string): PlaybookDetail | null {
  return toPlaybookDetail(id, readStoredPlaybook(id), builtinPlaybook(id))
}
