import { usePermissions } from '~/provider/permissions-provider'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'
import { useTerminals } from '../../terminals/hooks/useTerminals'
import type { TerminalInfo } from '../../terminals/types'
import type { PlaybookRun } from '../playbookTypes'

/**
 * The session a waiting run's agent asks from, when its question can be
 * answered in the app (an agent Church Hub started, and someone who may
 * watch sessions); else null.
 */
export function useRunQuestion(
  run: PlaybookRun | null | undefined,
): { terminal: TerminalInfo; canInput: boolean } | null {
  const { hasAnyPermission } = usePermissions()
  const sessionId = run?.status === 'waiting-for-user' ? run.sessionId : null
  const list = useTerminals(
    sessionId !== null && hasAnyPermission(TERMINAL_VIEW_PERMISSIONS),
  )
  const terminal = list.data?.terminals.find(
    (candidate) => candidate.id === sessionId,
  )
  if (!terminal?.waiting?.question) return null
  return { terminal, canInput: list.data?.canRun ?? false }
}
