import { hasChurchPc } from '~/features/app-runtime'
import { BUILTIN_ITEMS } from '~/features/sidebar-config'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Whether this app plays the church computer's music: the computer is behind
 * it, and the user may open the Music page.
 */
export function useCanUseMusic(): boolean {
  const { hasPermission } = usePermissions()
  const { permission } = BUILTIN_ITEMS.music
  return hasChurchPc() && (!permission || hasPermission(permission))
}
