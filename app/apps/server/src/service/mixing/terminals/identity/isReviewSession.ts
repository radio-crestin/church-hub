import { sessionIdentities } from './sessionIdentities'

/** Whether a session is proposals-only (the person approves each change): its agent proposes, and writes to no mixer. */
export function isReviewSession(terminalId: string): boolean {
  return sessionIdentities.get(terminalId)?.review === true
}
