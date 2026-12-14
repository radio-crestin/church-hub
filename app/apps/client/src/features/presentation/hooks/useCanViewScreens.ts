import { useOptionalPermissions } from '~/provider/permissions-provider'

/**
 * Whether this user may see the screens (`displays.view`, as the server
 * checks it), and whether that is still being found out: the screens'
 * queries ask nothing of a signed-in user who may not see them (Public,
 * Worship team), so their pages never wait on an answer that is always
 * 403. Nobody known (the server out of reach) or no permissions on the
 * page (a screen window): they ask, as before.
 */
export function useCanViewScreens(): { canView: boolean; isLoading: boolean } {
  const permissions = useOptionalPermissions()
  if (!permissions) return { canView: true, isLoading: false }
  const { hasPermission, isAuthenticated, isLoading } = permissions
  return {
    canView: !isLoading && (!isAuthenticated || hasPermission('displays.view')),
    isLoading,
  }
}
