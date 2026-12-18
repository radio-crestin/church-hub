import { guidedSessions } from './guidedSessions'
import type { PlaybookStatus } from '../playbookTypes'

/** The session a playbook runs in here: its run's, else the one Guide me started for it on this device. */
export function playbookSessionOf(playbook: PlaybookStatus): string | null {
  return playbook.run?.sessionId ?? guidedSessions()[playbook.id] ?? null
}
