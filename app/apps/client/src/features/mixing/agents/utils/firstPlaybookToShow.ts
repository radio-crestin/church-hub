import type { PlaybookStatus } from '../playbookTypes'

/** The playbook to show first: one someone runs now, else the first with steps still to do, else the last. */
export function firstPlaybookToShow(
  playbooks: PlaybookStatus[],
): string | undefined {
  return (
    playbooks.find((playbook) => playbook.run)?.id ??
    playbooks.find((playbook) => playbook.doneCount < playbook.steps.length)
      ?.id ??
    playbooks.at(-1)?.id
  )
}
