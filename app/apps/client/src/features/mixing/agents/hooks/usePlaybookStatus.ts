import { useMixingTool } from './useMixingTool'
import type { PlaybookStatus, SundayStatus } from '../playbookTypes'

/** A playbook's steps as they stand today, ticked live as the app's state and the marks change. */
export function usePlaybookStatus(playbookId: string | undefined) {
  return useMixingTool<PlaybookStatus>(
    'playbooks',
    'playbook_status',
    { playbookId },
    Boolean(playbookId),
  )
}

/** The Sunday's playbooks in order, each with its steps as they stand. */
export function useSundayStatus() {
  return useMixingTool<SundayStatus>('playbooks', 'playbook_status')
}
