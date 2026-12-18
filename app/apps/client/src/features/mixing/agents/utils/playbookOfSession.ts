import { playbookSessionOf } from './playbookSessionOf'
import type { PlaybookStatus } from '../playbookTypes'

/** The playbook a session runs: the one whose run (or Guide me) is in it. */
export function playbookOfSession(
  playbooks: PlaybookStatus[],
  sessionId: string,
): PlaybookStatus | undefined {
  return (
    playbooks.find((playbook) => playbook.run?.sessionId === sessionId) ??
    playbooks.find((playbook) => playbookSessionOf(playbook) === sessionId)
  )
}
