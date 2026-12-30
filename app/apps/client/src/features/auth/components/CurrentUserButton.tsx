import { useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Plus,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { hasChurchPc } from '~/features/app-runtime'
import { useAskToLeaveText } from '~/features/app-runtime/hooks/useAskToLeaveText'
import { DeviceAppearanceChoices } from '~/features/device-appearance'
import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { leavePhoneAccount } from '~/features/phone-accounts/service/leavePhoneAccount'
import { joinedDevice } from '~/features/phone-join/service/joinedDevice'
import { nameOfJoinedChurch } from '~/features/phone-join/service/nameOfJoinedChurch'
import { NewUserDialog } from '~/features/users/components/NewUserDialog'
import { UserEmail } from '~/features/users/components/UserEmail'
import {
  getLocalUsers,
  login,
  PairingRequiredError,
  performLogout,
} from '~/features/users/service'
import type { LocalUser } from '~/features/users/types'
import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { usePermissions } from '~/provider/permissions-provider'
import { getStoredApiUrl } from '~/service/api-url'
import { captureActivity } from '~/utils/activity-logger'
import { UserAvatar } from './UserAvatar'

interface CurrentUserButtonProps {
  isCollapsed: boolean
}

// The menu opens ABOVE the trigger, left-aligned with the sidebar so it reads
// as an extension of it. Its width tracks the sidebar's actual width
// (content-fit, min-w-56 = 14rem) but never drops below this floor — so even a
// collapsed 80px icon rail yields a comfortable panel.
const PANEL_MIN_WIDTH = 224 // 14rem, matches the sidebar's md:min-w-56
const PANEL_GAP = 8 // space between the trigger and the panel

// A group of the menu's rows, under a line; one with nothing to show has none.
const MENU_GROUP = '-mx-1 mt-1 border-t border-line px-1 pt-1 empty:hidden'

/**
 * Sidebar account button that opens a dropdown to switch between the local
 * accounts on this device and to log out. Selecting another account signs in
 * immediately — passwordless accounts switch on click, password-protected
 * accounts reveal an inline password prompt first.
 *
 * The dropdown is rendered through a portal with fixed positioning so it floats
 * above the sidebar regardless of overflow / width constraints (the surrounding
 * `<nav>` has `overflow-y-auto` and the collapsed sidebar is only 80px wide,
 * which would otherwise clip the panel).
 */
export function CurrentUserButton({ isCollapsed }: CurrentUserButtonProps) {
  const { t } = useTranslation('users')
  const {
    userId,
    userName,
    userEmail,
    isApp,
    isAuthenticated,
    needsNewCode,
    refresh,
  } = usePermissions()
  const queryClient = useQueryClient()
  const { askToLeaveText, isAsking, question } = useAskToLeaveText()
  const [open, setOpen] = useState(false)
  // The super admin adds a user from here too (the Settings › Users form).
  const [adding, setAdding] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<{
    bottom: number
    left: number
    width: number
  } | null>(null)

  // Other accounts available to switch into (everyone but the current user).
  const [accounts, setAccounts] = useState<LocalUser[] | null>(null)
  // The account chosen for a password-protected switch (inline prompt).
  const [selected, setSelected] = useState<LocalUser | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // A passwordless account chosen on a phone: the church computer shows a
  // code to type here (the server's pairing), so no phone takes it alone.
  const [pairingId, setPairingId] = useState<string | null>(null)
  const codeMode = pairingId !== null

  // Load the account list each time the dropdown opens; clear it on close so a
  // freshly created/removed account is reflected next time.
  useEffect(() => {
    if (!open) {
      setAccounts(null)
      setSelected(null)
      setPassword('')
      setShowPassword(false)
      setError(false)
      setSubmitting(false)
      setPairingId(null)
      return
    }
    // On the phone's own copy of the church, only the invite's person signs in.
    if (!hasChurchPc()) {
      setAccounts([])
      return
    }
    let cancelled = false
    getLocalUsers()
      .then((list) => {
        if (!cancelled) setAccounts(list.filter((u) => u.id !== userId))
      })
      .catch(() => {
        if (!cancelled) setAccounts([])
      })
    return () => {
      cancelled = true
    }
  }, [open, userId])

  // Recompute panel position whenever it opens, on resize, or on scroll.
  useLayoutEffect(() => {
    if (!open) return
    const update = () => {
      const el = triggerRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      // Match the sidebar's current (content-fit) width, never below the floor
      // so a collapsed icon rail still yields a usable panel.
      const sidebarWidth = el.closest('aside')?.getBoundingClientRect().width
      const width = Math.max(sidebarWidth ?? 0, PANEL_MIN_WIDTH)
      // Open above the trigger, left-aligned with it, clamped into the viewport.
      // Anchoring by `bottom` (just above the trigger's top) lets the panel grow
      // upward as its content gets taller.
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
      const bottom = window.innerHeight - r.top + PANEL_GAP
      setCoords({ bottom, left, width })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open])

  // Escape steps back from the password prompt, else closes the menu; the
  // projection stays as it is. The question over it closes by itself.
  useCloseOnEscape(open && !isAsking, () => {
    if (selected) backToList()
    else setOpen(false)
  })

  if (!isAuthenticated) return null

  const displayName = userName ?? t('profile.user')
  // A phone that joined by an invite says of which church its person is.
  const church = nameOfJoinedChurch(joinedDevice(getStoredApiUrl()))
  const underName = church ?? (isApp ? t('superAdmin') : t('profile.user'))

  // Logout via fetch + a context refresh (re-read /api/auth/me) rather than a
  // top-level navigation to the sidecar, which the packaged desktop webview
  // blocks (app on `tauri.localhost`, API on `localhost`) — that's what made
  // the old redirect-based logout do nothing.
  async function handleLogout() {
    captureActivity('logout', { source: 'sidebar-account-menu', userId })
    await performLogout()
    queryClient.clear()
    await refresh()
    setOpen(false)
  }

  // Switch account via fetch + context refresh — `login()` already set the
  // session cookie via its fetch response, so a plain `refresh()` renders the
  // app as the new user. No page navigation/reload (unreliable on desktop).
  async function switchTo(
    user: LocalUser,
    pw?: string,
    pairing?: { pairingId: string; code: string },
  ) {
    setSubmitting(true)
    setError(false)
    try {
      await login(user.id, pw, pairing)
      captureActivity('account-switch', {
        source: 'sidebar-account-menu',
        toUserId: user.id,
      })
      queryClient.clear()
      await refresh()
      setOpen(false)
    } catch (err) {
      setSubmitting(false)
      if (err instanceof PairingRequiredError) {
        setSelected(user)
        setPairingId(err.pairingId)
        setPassword('')
        return
      }
      setError(true)
    }
  }

  function backToList() {
    setSelected(null)
    setPairingId(null)
    setError(false)
  }

  function handleSelect(user: LocalUser) {
    setError(false)
    setPassword('')
    setShowPassword(false)
    setPairingId(null)
    if (user.hasPassword) {
      setSelected(user)
    } else {
      void switchTo(user)
    }
  }

  function handleSubmitPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    if (pairingId)
      void switchTo(selected, undefined, { pairingId, code: password })
    else void switchTo(selected, password)
  }

  const panel = open && coords && (
    <>
      {/* Click-outside backdrop */}
      <div
        className="fixed inset-0 z-[60]"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* Menu panel — fixed-positioned so it floats above the sidebar and
          ignores the nav's `overflow-y-auto`. Opens above the trigger,
          left-aligned with it. */}
      <div
        ref={panelRef}
        className="ph-no-capture fixed z-[61] overflow-hidden rounded-[10px] border border-line bg-panel p-1 shadow-popover"
        style={{
          bottom: coords.bottom,
          left: coords.left,
          width: coords.width,
        }}
        role="menu"
      >
        {/* Header — the signed-in user */}
        <div className="flex items-center gap-2 px-1.5 py-1.5">
          <UserAvatar name={displayName} isSuperAdmin={isApp} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-fg">
              {displayName}
            </p>
            <p className="truncate text-xs text-fg-hint">{underName}</p>
            {userEmail ? <UserEmail email={userEmail} /> : null}
          </div>
        </div>

        {selected ? (
          /* Inline password prompt for a protected account */
          <form
            onSubmit={handleSubmitPassword}
            className="-mx-1 mt-1 border-t border-line px-2.5 pb-1.5 pt-1.5"
          >
            <div className="mb-3 flex items-center gap-3">
              <UserAvatar
                name={selected.name}
                isSuperAdmin={selected.isSuperAdmin}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">
                  {selected.name}
                </p>
                {selected.email ? <UserEmail email={selected.email} /> : null}
              </div>
            </div>
            {codeMode && (
              <p className="mb-2 text-xs text-fg-hint">{t('login.codeHint')}</p>
            )}
            <div className="relative">
              <Lock
                strokeWidth={1.5}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
              />
              <input
                type={codeMode || showPassword ? 'text' : 'password'}
                inputMode={codeMode ? 'numeric' : undefined}
                autoComplete={codeMode ? 'one-time-code' : undefined}
                maxLength={codeMode ? 6 : undefined}
                data-testid="account-menu-secret"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError(false)
                }}
                disabled={submitting}
                placeholder={
                  codeMode ? '000000' : t('login.passwordPlaceholder')
                }
                aria-label={
                  codeMode ? t('login.codeLabel') : t('login.passwordLabel')
                }
                className={`h-9 w-full rounded-[10px] bg-field pl-9 pr-9 text-sm text-fg outline-none transition-colors placeholder:text-fg-hint disabled:opacity-60 ${
                  error
                    ? 'ring-1 ring-inset ring-live'
                    : 'focus:ring-1 focus:ring-inset focus:ring-focus'
                }`}
              />
              {!codeMode && (
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  tabIndex={-1}
                  aria-label={
                    showPassword ? t('password.hide') : t('password.show')
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-fg-label transition-colors hover:bg-hover hover:text-fg"
                >
                  {showPassword ? (
                    <EyeOff strokeWidth={1.5} className="h-4 w-4" />
                  ) : (
                    <Eye strokeWidth={1.5} className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
            {error ? (
              <p
                role="alert"
                className="mt-2 flex items-center gap-1.5 text-xs font-medium text-live"
              >
                <AlertCircle
                  strokeWidth={1.75}
                  className="h-3.5 w-3.5 shrink-0"
                />
                {codeMode ? t('login.wrongCode') : t('login.wrongPassword')}
              </p>
            ) : null}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={backToList}
                disabled={submitting}
                className="h-8 flex-1 rounded-lg bg-field px-3 text-sm font-medium text-fg transition-colors hover:bg-hover disabled:opacity-60"
              >
                {t('login.back')}
              </button>
              <button
                type="submit"
                disabled={submitting || password.length === 0}
                className="flex h-8 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                {t('login.signIn')}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Switch-user list */}
            <div className={MENU_GROUP}>
              {accounts === null ? (
                <div className="flex items-center justify-center py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-fg-hint" />
                </div>
              ) : accounts.length > 0 ? (
                <>
                  <p className="px-1.5 pb-1 pt-0.5 text-xs font-medium text-fg-hint">
                    {t('switchUser')}
                  </p>
                  {error && (
                    <p
                      role="alert"
                      className="px-1.5 pb-1 text-xs font-medium text-live"
                    >
                      {t('login.failed')}
                    </p>
                  )}
                  <ul className="max-h-64 space-y-0.5 overflow-y-auto scrollbar-thin">
                    {accounts.map((user) => (
                      <li key={user.id}>
                        <button
                          type="button"
                          onClick={() =>
                            askToLeaveText(() => handleSelect(user))
                          }
                          disabled={submitting}
                          className="flex min-h-8 w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm text-fg-body transition-colors hover:bg-hover disabled:opacity-60"
                        >
                          <UserAvatar
                            name={user.name}
                            isSuperAdmin={user.isSuperAdmin}
                            size="xs"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{user.name}</span>
                            {user.email ? (
                              <UserEmail email={user.email} />
                            ) : null}
                          </span>
                          {user.hasPassword ? (
                            <Lock
                              strokeWidth={1.75}
                              className="h-3.5 w-3.5 shrink-0 text-fg-hint"
                            />
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

              {isApp && !needsNewCode && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setAdding(true)
                  }}
                  data-testid="account-menu-add-user"
                  className="flex min-h-8 w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm text-fg-label transition-colors hover:bg-hover hover:text-fg"
                >
                  <span
                    aria-hidden
                    className="flex size-5 shrink-0 items-center justify-center rounded-full bg-field"
                  >
                    <Plus strokeWidth={1.75} className="size-3" />
                  </span>
                  {t('settings:sections.users.addUser')}
                </button>
              )}
            </div>
            <DeviceAppearanceChoices />
            <div className={MENU_GROUP}>
              {/* The phone's other accounts, on its start screen. */}
              {isMobile() && (
                <button
                  type="button"
                  onClick={() => askToLeaveText(leavePhoneAccount)}
                  data-testid="account-menu-change-account"
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-fg-body hover:bg-hover touch:min-h-11"
                >
                  <ArrowLeftRight strokeWidth={1.5} className="h-4 w-4" />
                  {t('settings:sections.apiUrl.accounts.change')}
                </button>
              )}

              {/* Log out */}
              <button
                type="button"
                onClick={() => askToLeaveText(handleLogout)}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-danger hover:bg-hover"
              >
                <LogOut strokeWidth={1.5} className="h-4 w-4" />
                {t('logout')}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )

  return (
    // The signed-in person's name and email: left out of the screen recording.
    <div className="ph-no-capture relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-3 px-3 py-2 md:px-2 rounded-lg transition-colors w-full text-fg hover:bg-hover ${open ? 'bg-selected' : ''} ${isCollapsed ? 'md:justify-center' : ''}`}
        data-tooltip={isCollapsed ? displayName : undefined}
        aria-label={t('profile.title')}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <UserAvatar name={displayName} isSuperAdmin={isApp} size="sm" />
        <span className="flex-1 min-w-0 text-left md:hidden">
          <span className="block truncate text-sm font-medium">
            {displayName}
          </span>
        </span>
        {!isCollapsed && (
          <>
            <span className="hidden flex-1 min-w-0 flex-col text-left md:flex">
              <span className="truncate text-sm font-medium leading-5">
                {displayName}
              </span>
              <span className="truncate text-xs leading-4 text-fg-hint">
                {underName}
              </span>
            </span>
            <ChevronsUpDown
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 text-fg-hint"
            />
          </>
        )}
      </button>

      {panel && createPagePortal(panel, document.body)}
      {question}
      {/* The user made is listed in the menu, which opens again on it. */}
      <NewUserDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={() => setOpen(true)}
      />
    </div>
  )
}
