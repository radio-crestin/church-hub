import { usePermissions } from '~/provider/permissions-provider'
import { TERMINAL_VIEW_PERMISSIONS } from '../terminals/constants'
import type { MixingView } from '../types'
import { MIXING_VIEWS } from '../utils/isMixingView'

/** The views this person can open, in order; Agents only to who may watch the terminals (or while it is open). */
export function useVisibleMixingViews(current?: MixingView): MixingView[] {
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  return MIXING_VIEWS.filter(
    (view) => view !== 'agents' || view === current || canWatch,
  )
}
