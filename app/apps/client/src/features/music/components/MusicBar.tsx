import { hasChurchPc } from '~/features/app-runtime'
import { BUILTIN_ITEMS } from '~/features/sidebar-config'
import { usePermissions } from '~/provider/permissions-provider'
import { MusicBarPlayer } from './MusicBarPlayer'

/**
 * The music playing on the church computer, at the bottom of every page, for
 * whoever may open the Music page.
 */
export function MusicBar() {
  const { hasPermission } = usePermissions()
  const { permission } = BUILTIN_ITEMS.music
  if (!hasChurchPc() || (permission && !hasPermission(permission))) return null
  return <MusicBarPlayer />
}
