import { usePermissions } from '~/provider/permissions-provider'
import { useTerminals } from './useTerminals'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import type { TerminalInfo } from '../types'

/** The sessions running here that wait on the person (a question, a permission), for who may watch them. */
export function useWaitingSessions(): TerminalInfo[] {
  const { hasAnyPermission } = usePermissions()
  const list = useTerminals(hasAnyPermission(TERMINAL_VIEW_PERMISSIONS))
  return (list.data?.terminals ?? []).filter(
    (terminal) => terminal.running && terminal.waiting,
  )
}
