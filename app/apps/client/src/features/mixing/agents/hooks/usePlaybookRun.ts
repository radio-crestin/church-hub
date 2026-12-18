import { useMixingTool } from './useMixingTool'
import type { PlaybookInbox, PlaybookRun } from '../playbookTypes'

/** The newest run of a playbook in the last 12 hours, whoever runs it; follows each report live. */
export function usePlaybookRun(playbookId: string): PlaybookRun | undefined {
  const inbox = useMixingTool<PlaybookInbox>('playbooks', 'app_playbook_inbox')
  return inbox.data?.runs.find((run) => run.playbookId === playbookId)
}
