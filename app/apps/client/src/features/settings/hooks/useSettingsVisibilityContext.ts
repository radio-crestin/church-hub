import { isLocalhost, isMobile } from '~/config'
import { usePermissions } from '~/provider/permissions-provider'
import type { SettingsVisibilityContext } from '../registry'

/** Who is looking at Settings, for the registry's visibility predicates. */
export function useSettingsVisibilityContext(): SettingsVisibilityContext {
  const { hasPermission } = usePermissions()
  return { hasPermission, isMobile: isMobile(), isLocalhost: isLocalhost() }
}
