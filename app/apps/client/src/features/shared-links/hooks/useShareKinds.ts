import { useHasPermission } from '~/ui/PermissionGate'
import type { ShareKind } from '../types'

/** What this user may share: screens with displays.edit, access with users.edit. */
export function useShareKinds(): ShareKind[] {
  const canShareScreens = useHasPermission('displays.edit')
  const canGiveAccess = useHasPermission('users.edit')
  return [
    ...(canShareScreens ? (['screen'] as const) : []),
    ...(canGiveAccess ? (['access'] as const) : []),
  ]
}
