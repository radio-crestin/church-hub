import { isAdministrator } from '@church-hub/permissions'
import { createContext, useContext, useEffect, useState } from 'react'

import { rememberSignedInUser } from './signedInUser'
import { getCurrentUser } from '../features/users/service'
import type {
  CurrentUser,
  PagePermission,
  Permission,
} from '../features/users/types'
import { ALL_PERMISSIONS } from '../features/users/types'
import { userHasPermission } from '../features/users/utils/userHasPermission'

/** What the app itself (the church's computer) may do: everything. */
const EVERY_PERMISSION: Permission[] = [...ALL_PERMISSIONS]

interface PermissionsContextType {
  permissions: Permission[]
  /** Whether the user holds it, or any of several. */
  hasPermission: (permission: PagePermission | string) => boolean
  hasAnyPermission: (permissions: (Permission | string)[]) => boolean
  hasAllPermissions: (permissions: (Permission | string)[]) => boolean
  isAdmin: boolean
  isApp: boolean
  isAuthenticated: boolean
  isLoading: boolean
  isConnectionError: boolean
  userId: number | null
  userName: string | null
  /** The signed-in user's own linked Google email, or null. */
  userEmail: string | null
  /** This device's sign-in manages no people or codes (CurrentUser). */
  needsNewCode: boolean
  refresh: () => Promise<void>
}

const PermissionsContext = createContext<PermissionsContextType | undefined>(
  undefined,
)

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError && error.message.includes('fetch')) {
    return true
  }
  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    return (
      message.includes('network') ||
      message.includes('failed to fetch') ||
      message.includes('connection') ||
      message.includes('timeout') ||
      message.includes('econnrefused')
    )
  }
  return false
}

export function PermissionsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isConnectionError, setIsConnectionError] = useState(false)

  const loadPermissions = async () => {
    try {
      const user = await getCurrentUser()
      rememberSignedInUser(user)
      setCurrentUser(user)
      setIsConnectionError(false)
    } catch (error) {
      rememberSignedInUser(null)
      setCurrentUser(null)
      setIsConnectionError(isNetworkError(error))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadPermissions()
  }, [])

  const permissions = currentUser?.permissions ?? []
  const isApp = currentUser?.isApp ?? false

  // App auth has all permissions
  const effectivePermissions = isApp ? EVERY_PERMISSION : permissions

  const hasPermission = (permission: PagePermission | string): boolean =>
    userHasPermission(currentUser, permission)

  const hasAnyPermission = (perms: (Permission | string)[]): boolean => {
    if (isApp) return true
    return perms.some((p) => hasPermission(p))
  }

  const hasAllPermissions = (perms: (Permission | string)[]): boolean => {
    if (isApp) return true
    return perms.every((p) => hasPermission(p))
  }

  const isAdmin = isApp || isAdministrator(effectivePermissions)

  const value: PermissionsContextType = {
    permissions: effectivePermissions,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    isAdmin,
    isApp,
    isAuthenticated: currentUser !== null,
    isLoading,
    isConnectionError,
    userId: currentUser?.id ?? null,
    userName: currentUser?.name ?? null,
    userEmail: currentUser?.email ?? null,
    needsNewCode: currentUser?.needsNewCode ?? false,
    refresh: loadPermissions,
  }

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  )
}

export function usePermissions() {
  const context = useContext(PermissionsContext)
  if (context === undefined) {
    throw new Error('usePermissions must be used within a PermissionsProvider')
  }
  return context
}

/**
 * The permissions where a page has them; undefined on a page outside the
 * provider (a screen window, ScreenLayout), which asks the server as is.
 */
export function useOptionalPermissions(): PermissionsContextType | undefined {
  return useContext(PermissionsContext)
}

/**
 * Whether the signed-in user holds `permission`, so a page asks only for what
 * it may read (a phone's member gets no wall of refusals). Display windows
 * have no permissions provider: they run on the church computer, which may.
 */
export function useHasPermission(permission: Permission): boolean {
  const context = useContext(PermissionsContext)
  if (!context) return true
  return !context.isLoading && context.hasPermission(permission)
}
