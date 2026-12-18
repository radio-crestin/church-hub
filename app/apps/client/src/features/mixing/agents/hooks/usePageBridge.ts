import { type RefObject, useCallback, useEffect, useRef } from 'react'

import { useTheme } from '~/provider/theme-provider'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import { useMixingToolAction } from './useMixingToolAction'
import { useMixChanges } from '../../hooks/useMixChanges'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { onLevelsFrame } from '../../meters/service/meterStore'
import type { AgentPageSource, LiveSource } from '../types'
import { pageReadPath } from '../utils/pageReadPath'

type HostMessage =
  | { action: 'event'; name: string; value: unknown }
  | { action: 'read-result'; id: unknown; data?: unknown; error?: string }

const NO_SOURCES: LiveSource[] = []

/**
 * The app's side of a page's bridge (pages/pageBridge.ts on the server):
 * the page's reads of the app's own read API (GET under /api/mixing/ only),
 * its errors, its theme and data, and its live sources, pushed only while
 * the page is on screen. The frame has no network of its own.
 */
export function usePageBridge(
  frame: RefObject<HTMLIFrameElement | null>,
  page: AgentPageSource | undefined,
  onScreen: boolean,
): void {
  const { theme } = useTheme()
  const { isConnected } = useMixingConsole()
  const reportError = useMixingToolAction<{ id: string; message: string }>(
    'pages',
    'app_page_error',
  )
  const latest = useRef({ page, theme })
  latest.current = { page, theme }

  const post = useCallback(
    (message: HostMessage) =>
      frame.current?.contentWindow?.postMessage(
        { type: 'church-hub-host', ...message },
        '*',
      ),
    [frame],
  )

  useEffect(() => {
    const read = async (id: unknown, asked: unknown) => {
      const path = pageReadPath(asked)
      if (!path) {
        post({
          action: 'read-result',
          id,
          error: 'Only reads under /api/mixing/',
        })
        return
      }
      const { status, body } = await fetchJsonWithStatus<{
        data?: unknown
        error?: string
      }>(path)
      post(
        status >= 400
          ? { action: 'read-result', id, error: body.error ?? `HTTP ${status}` }
          : { action: 'read-result', id, data: body.data },
      )
    }
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return
      const message = event.data as {
        type?: string
        action?: string
        id?: unknown
        path?: unknown
        message?: unknown
      }
      if (message?.type !== 'church-hub-page') return
      const current = latest.current
      if (message.action === 'ready') {
        post({ action: 'event', name: 'theme', value: current.theme })
        if (current.page) {
          post({ action: 'event', name: 'data', value: current.page.data })
        }
      } else if (message.action === 'error' && current.page) {
        reportError.mutate({
          id: current.page.id,
          message: String(message.message).slice(0, 4000),
        })
      } else if (message.action === 'read') {
        void read(message.id, message.path)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [frame, post, reportError.mutate])

  useEffect(() => {
    post({ action: 'event', name: 'theme', value: theme })
  }, [theme, post])

  // The agent changed the page's data: in place, no reload.
  const version = page?.version
  useEffect(() => {
    const current = latest.current.page
    if (version !== undefined && current) {
      post({ action: 'event', name: 'data', value: current.data })
    }
  }, [version, post])

  const live =
    onScreen && page?.live && !page.live.stoppedAt
      ? page.live.sources
      : NO_SOURCES
  const wantsLevels = live.includes('levels')
  useMeterWatch(['levels'], null, wantsLevels)
  useEffect(() => {
    if (!wantsLevels) return
    return onLevelsFrame((value) =>
      post({ action: 'event', name: 'levels', value }),
    )
  }, [wantsLevels, post])

  const { mix } = useMixingConsole()
  const wantsState = live.includes('state') && isConnected
  useEffect(() => {
    if (wantsState && mix) post({ action: 'event', name: 'state', value: mix })
  }, [wantsState, mix, post])

  const wantsChanges = live.includes('changes')
  const changes = useMixChanges(wantsChanges).data?.pages[0]?.changes
  useEffect(() => {
    if (wantsChanges && changes) {
      post({ action: 'event', name: 'changes', value: changes })
    }
  }, [wantsChanges, changes, post])
}
