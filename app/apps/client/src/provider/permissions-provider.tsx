import { isAdministrator } from '@church-hub/permissions'
import { createContext, useContext, useEffect, useRef, useState } from 'react'

import { pcSearchNow } from '~/features/app-runtime/service/pcSearch'
import { recallUser, rememberUser } from './rememberedUser'
import { rememberSignedInUser } from './signedInUser'
import { getCurrentUser } from '../features/users/service'
import type {
  CurrentUser,
  PagePermission,
  Permission,
} from '../features/users/types'
import { ALL_PERMISSIONS } from '../features/users/types'
import { userHasPermission } from '../features/users/utils/userHasPermission'
import { getStoredUserToken } from '../service/api-url/userToken'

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

/** While the app waits for its computer: the user it knew last, null once signed out. */
const waitingUser = (): CurrentUser | null =>
  pcSearchNow() === 'found' ? null : recallUser()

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
  // The app is open before its computer is reached: as the user it knew last.
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(
    waitingUser,
  )
  const [isLoading, setIsLoading] = useState(currentUser === null)
  const [isConnectionError, setIsConnectionError] = useState(false)

  const isGone = useRef(false)

  const loadPermissions = async () => {
    // Signed out while the computer is away: nobody is, before it answers.
    if (pcSearchNow() !== 'found' && !getStoredUserToken()) setCurrentUser(null)
    try {
      const user = await getCurrentUser()
      if (isGone.current) return
      rememberSignedInUser(user)
      rememberUser(user)
      setCurrentUser(user)
      setIsConnectionError(false)
    } catch (error) {
      // Not reached yet: asked again once it is, the app drawn anew.
      if (isGone.current || waitingUser()) return
      rememberSignedInUser(null)
      setCurrentUser(null)
      setIsConnectionError(isNetworkError(error))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    isGone.current = false
    rememberSignedInUser(currentUser)
    loadPermissions()
    return () => {
      isGone.current = true
    }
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
