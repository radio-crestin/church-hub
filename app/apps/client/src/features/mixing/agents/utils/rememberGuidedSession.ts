import { GUIDED_SESSIONS_KEY, guidedSessions } from './guidedSessions'

/** Remembers the session Guide me started for a playbook, so its chat shows in the agent pane before the agent reports a step. */
export function rememberGuidedSession(
  playbookId: string,
  sessionId: string,
): void {
  localStorage.setItem(
    GUIDED_SESSIONS_KEY,
    JSON.stringify({ ...guidedSessions(), [playbookId]: sessionId }),
  )
}
