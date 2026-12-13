import { usePermissions } from '~/provider/permissions-provider'
import { useHasPermission } from '~/ui/PermissionGate'
import type { ShareKind } from '../types'

/**
 * What this user may share: screens with displays.edit; access to the app
 * only as the super admin (or the computer itself), the one who may list
 * the users and add them.
 */
export function useShareKinds(): ShareKind[] {
  const canShareScreens = useHasPermission('displays.edit')
  const { isApp: canGiveAccess } = usePermissions()
  return [
    ...(canShareScreens ? (['screen'] as const) : []),
    ...(canGiveAccess ? (['access'] as const) : []),
  ]
}
