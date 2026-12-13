import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { ChurchMenuPanel } from './ChurchMenuPanel'
import { signInNoticeOf } from './ChurchMenuSignIn'
import { ChurchMenuSurface } from './ChurchMenuSurface'
import { ChurchMenuTrigger } from './ChurchMenuTrigger'
import { useSwitcherChurches } from '../../hooks/useSwitcherChurches'
import {
  clearChurchMenuRequest,
  pendingChurchMenuRequest,
} from '../../service/churchMenuRequest'
import { goToChurch } from '../../service/goToChurch'
import { pageChurch } from '../../service/pageChurch'
import { signInProviders } from '../../service/signInProviders'
import { fetchMemberChurches } from '../../service/webSignIn'

const JoinOrStartDialog = lazy(() =>
  import('../join/JoinOrStartDialog').then((module) => ({
    default: module.JoinOrStartDialog,
  })),
)

/**
 * The web app's church menu, at the foot of its sidebar (bottom left):
 * signing in with Apple or Google, the church open here and the others to switch
 * to, joining or starting one, and signing out. It opens by itself when
 * the app was asked to (`?signin`, a sign-in just back, a shared page to
 * sign in for: churchMenuRequest).
 */
export function ChurchMenu({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('sidebar')
  const queryClient = useQueryClient()
  const [request] = useState(pendingChurchMenuRequest)
  const [open, setOpen] = useState(request !== null && request.kind !== 'add')
  const [joining, setJoining] = useState(request?.kind === 'add')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const account = useSwitcherChurches('', joining)

  useEffect(clearChurchMenuRequest, [])

  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }
  useCloseOnEscape(open, close)

  /** After the church's admin added this email: its church opens, or the menu lists them. */
  const checkAgain = async () => {
    const page = await fetchMemberChurches()
    await queryClient.invalidateQueries({ queryKey: ['church-switcher'] })
    const own = page.churches.filter((church) => church.access === 'member')
    if (own.length === 0) return false
    if (own.length === 1 && !pageChurch()) {
      await goToChurch(own[0])
      return true
    }
    setJoining(false)
    setOpen(true)
    return true
  }

  return (
    <>
      <ChurchMenuTrigger
        ref={triggerRef}
        isCollapsed={isCollapsed}
        open={open}
        onClick={() => setOpen((was) => !was)}
        // Asked as the menu is reached for, so its sign-in buttons are there when it opens.
        onReach={() => void signInProviders()}
      />
      {open && (
        <ChurchMenuSurface
          trigger={triggerRef}
          label={t('churchMenu.label')}
          onClose={close}
        >
          <ChurchMenuPanel
            notice={signInNoticeOf(request)}
            signInFor={request?.kind === 'signInFor' ? request : null}
            onJoin={() => {
              setOpen(false)
              setJoining(true)
            }}
          />
        </ChurchMenuSurface>
      )}
      {joining && !account.loading && (
        <Suspense fallback={null}>
          <JoinOrStartDialog
            email={account.email}
            onCheckAgain={checkAgain}
            onClose={() => setJoining(false)}
          />
        </Suspense>
      )}
    </>
  )
}
