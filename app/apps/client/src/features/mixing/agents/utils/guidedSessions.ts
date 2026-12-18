export const GUIDED_SESSIONS_KEY = 'mixing.guidedSessions'

/** The session Guide me started for each playbook on this device (playbook id → session id), until its run reports in. */
export function guidedSessions(): Record<string, string> {
  return JSON.parse(localStorage.getItem(GUIDED_SESSIONS_KEY) ?? '{}')
}
