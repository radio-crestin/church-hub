import { Outlet, useRouter, useRouterState } from '@tanstack/react-router'
import {
  type ReactNode,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { watchTypedText } from '~/features/app-runtime/service/unsavedText'
import { KeptPageView } from './KeptPageView'
import { useIsAnotherUser } from '../hooks/useIsAnotherUser'
import { useOpenPage } from '../hooks/useOpenPage'
import { afterPaint } from '../service/afterPaint'
import { askBeforeClosing } from '../service/askBeforeClosing'
import { createKeptPage } from '../service/createKeptPage'
import { openPage } from '../service/openPage'
import type { KeptEntry } from '../types'
import { pagesToKeep } from '../utils/pagesToKeep'

/**
 * The app's pages (`children`, the router's outlet, for each). A page the
 * user leaves is hidden, not closed, so going back to it shows it at once as
 * it was left; it does no work until then. The one shown again is painted
 * first and starts its work right after. Another person signing in finds none
 * of them.
 */
export function KeptPages({ children }: { children: ReactNode }) {
  const router = useRouter()
  const open = useOpenPage()
  const address = useRouterState({
    // While another page is on its way, this is already that one's.
    select: ({ status, resolvedLocation }) =>
      status === 'idle' ? resolvedLocation : undefined,
  })
  const slot = useRef<HTMLDivElement>(null)
  const [limit] = useState(pagesToKeep)
  const [kept, setKept] = useState<KeptEntry[]>([])
  const [runningId, setRunningId] = useState<number>()

  const isAnotherUser = useIsAnotherUser()
  const own = isAnotherUser ? kept.filter(({ page }) => page.isShown) : kept
  const next = open
    ? openPage(own, open, {
        limit,
        create: () => createKeptPage(router, open),
      })
    : own
  if (next !== kept) {
    setKept(next)
    // Nothing of a page opened for the first time is on screen yet: its
    // effects run with its first paint, as any component's.
    const isNew = !kept.some(({ page }) => page === next.at(-1)?.page)
    if (isNew) setRunningId(next.at(-1)?.page.id)
  }

  const shown = open && next.at(-1)?.page
  const shownId = shown?.id
  useEffect(watchTypedText, [])
  useEffect(askBeforeClosing, [])
  useLayoutEffect(() => {
    if (shown && address) shown.address = address
  }, [shown, address])
  useLayoutEffect(() => {
    if (shownId === undefined || shownId === runningId) return
    return afterPaint(() => startTransition(() => setRunningId(shownId)))
  }, [shownId, runningId])

  return (
    <>
      <div ref={slot} className="contents" />
      {next
        .map(({ page }) => page)
        .sort((a, b) => a.id - b.id)
        .map((page) => (
          <KeptPageView
            key={page.id}
            page={page}
            isShown={page.id === shownId}
            isRunning={page.id === shownId && page.id === runningId}
            slot={slot}
          >
            {children}
          </KeptPageView>
        ))}
      {/* No page has this address: the router says so. */}
      {!open && <Outlet />}
    </>
  )
}
