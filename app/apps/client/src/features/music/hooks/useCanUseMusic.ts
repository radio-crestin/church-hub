import { hasPcMedia } from '~/features/app-runtime'
import { BUILTIN_ITEMS } from '~/features/sidebar-config'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Whether this app controls the church computer's music: the computer (or
 * the demo's stand-in player) is behind it, and the user may use Music.
 * Every music control (the page, the sidebar row, the header and the
 * phone's bar) goes by it; the sound always plays on the computer.
 */
export function useCanUseMusic(): boolean {
  const { hasPermission } = usePermissions()
  const { permission } = BUILTIN_ITEMS.music
  return hasPcMedia() && (!permission || hasPermission(permission))
}
