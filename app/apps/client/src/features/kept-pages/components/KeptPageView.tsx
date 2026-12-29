import { useQueryClient } from '@tanstack/react-query'
import { RouterContextProvider } from '@tanstack/react-router'
import {
  Activity,
  memo,
  type ReactNode,
  type RefObject,
  useEffect,
} from 'react'
import { createPortal } from 'react-dom'

import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import { EffectEdge } from './EffectEdge'
import { LayoutEdge } from './LayoutEdge'
import { KeptPageContext } from '../context/KeptPageContext'
import { LiveReturnsContext } from '../context/LiveReturnsContext'
import { hidePage } from '../service/hidePage'
import { holdData } from '../service/holdData'
import { letGoOfPage } from '../service/letGoOfPage'
import { endPressesIn } from '../service/presses'
import { resumePage } from '../service/resumePage'
import { showPage } from '../service/showPage'
import type { KeptPage } from '../types'

interface KeptPageViewProps {
  page: KeptPage
  liveReturns: number
  /** On screen, as it was left. */
  isShown: boolean
  /** Its effects run: it follows what changes and answers the keys. */
  isRunning: boolean
  /** Where the page shown goes in the document. */
  slot: RefObject<HTMLElement | null>
  children: ReactNode
}

/**
 * One kept page. Hidden, its effects are cleaned up as if it had closed
 * (React's Activity), so it polls, listens and draws nothing, while its state
 * and its elements stay. The order of the edges matters: its box is in the
 * document before its effects start and until they stopped, so nothing in it
 * measures a page that isn't there.
 */
export const KeptPageView = memo(function KeptPageView({
  page,
  liveReturns,
  isShown,
  isRunning,
  slot,
  children,
}: KeptPageViewProps) {
  const client = useQueryClient()
  useEffect(() => () => letGoOfPage(page), [page])

  return (
    <KeptPageContext.Provider value={page}>
      <LayoutEdge
        isOn={isShown}
        onStart={() => slot.current && showPage(page, slot.current)}
        onEnd={() => {
          page.isShown = false
        }}
      />
      <Activity mode={isRunning ? 'visible' : 'hidden'}>
        {/* Activity hides the first element it finds: this one, empty. The
            page itself is drawn in its box, shown before it runs. */}
        <div className="contents">
          {createPortal(
            <>
              <EffectEdge
                onEnd={() => {
                  if (page.isLetGo) return
                  endPressesIn(page)
                  page.data = holdData(client)
                  page.live = client.getQueryData(presentationStateQueryKey)
                }}
              />
              <RouterContextProvider router={page.router}>
                <LiveReturnsContext.Provider value={liveReturns}>
                  {children}
                </LiveReturnsContext.Provider>
              </RouterContextProvider>
              <EffectEdge
                onStart={() => {
                  page.data?.release()
                  page.data = null
                }}
                onEnd={() => page.data?.hold()}
              />
              <LayoutEdge isOn onStart={() => resumePage(page)} />
            </>,
            page.box,
          )}
        </div>
      </Activity>
      <LayoutEdge isOn={isShown} onEnd={() => hidePage(page)} />
    </KeptPageContext.Provider>
  )
})
