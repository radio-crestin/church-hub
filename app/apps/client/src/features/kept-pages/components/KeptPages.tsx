import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useRouter, useRouterState } from '@tanstack/react-router'
import {
  type ReactNode,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'

import { watchTypedText } from '~/features/app-runtime/service/unsavedText'
import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import { KeptPageView } from './KeptPageView'
import { useIsAnotherUser } from '../hooks/useIsAnotherUser'
import { useOpenPage } from '../hooks/useOpenPage'
import { afterPaint } from '../service/afterPaint'
import { askBeforeClosing } from '../service/askBeforeClosing'
import { createKeptPage } from '../service/createKeptPage'
import { onTextFieldEntered } from '../service/onTextFieldEntered'
import { openPage } from '../service/openPage'
import { watchPresses } from '../service/presses'
import type { KeptEntry } from '../types'
import { areLoading } from '../utils/areLoading'
import { pagesToKeep } from '../utils/pagesToKeep'

/**
 * The app's pages (`children`, the router's outlet, for each). A page the
 * user leaves is hidden, not closed, so going back to it shows it at once as
 * it was left; it does no work until then. The one shown again is painted
 * first and starts its work right after, at the latest as the user enters a
 * text field in it. When something else is live by now, it runs from its first
 * frame, so it never shows the old slide as live. Another person signing in
 * finds none of them.
 */
export function KeptPages({ children }: { children: ReactNode }) {
  const router = useRouter()
  const client = useQueryClient()
  const open = useOpenPage()
  const address = useRouterState({
    // While another page is on its way, this is already that one's. Known with
    // the page's first frame: the router's own `resolvedLocation` comes later,
    // on a busy computer after the user typed there and left.
    select: ({ isLoading, matches, location }) =>
      isLoading || areLoading(matches) ? undefined : location,
  })
  const slot = useRef<HTMLDivElement>(null)
  const [limit] = useState(pagesToKeep)
  const [kept, setKept] = useState<KeptEntry[]>([])
  const [runningId, setRunningId] = useState<number>()

  const isAnotherUser = useIsAnotherUser()
  const own = isAnotherUser ? [] : kept
  const next = open
    ? openPage(own, open, {
        limit,
        live: client.getQueryData(presentationStateQueryKey),
        create: () => createKeptPage(router, open),
      })
    : own
  if (next !== kept) {
    setKept(next)
    // Nothing of a page opened for the first time is on screen yet: its
    // effects run with its first paint, as any component's.
    const last = next.at(-1)
    const before = kept.find(({ page }) => page === last?.page)
    if (before?.liveReturns !== last?.liveReturns) setRunningId(last?.page.id)
  }

  const shown = open && next.at(-1)?.page
  const shownId = shown?.id
  useEffect(watchTypedText, [])
  useEffect(askBeforeClosing, [])
  useEffect(watchPresses, [])
  useLayoutEffect(() => {
    if (shown && address) shown.address = address
  }, [shown, address])
  useLayoutEffect(() => {
    if (shownId === undefined || shownId === runningId) return
    const run = () => setRunningId(shownId)
    const stopWaiting = afterPaint(() => startTransition(run))
    // Typed in a page that doesn't run yet, letters are lost: React puts them
    // off, and the field takes its old text back.
    const stopListening = onTextFieldEntered(() => flushSync(run))
    return () => {
      stopWaiting()
      stopListening()
    }
  }, [shownId, runningId])

  return (
    <>
      <div ref={slot} className="contents" />
      {[...next]
        .sort((a, b) => a.page.id - b.page.id)
        .map(({ page, liveReturns }) => (
          <KeptPageView
            key={page.id}
            page={page}
            liveReturns={liveReturns}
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
