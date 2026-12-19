import { type RefObject, useEffect, useRef, useState } from 'react'

import { useTheme } from '~/provider/theme-provider'
import { CUSTOM_UI_FIRST_HEIGHT, CUSTOM_UI_RENDER_MS } from '../constants'
import type { UiAnswer } from '../types'

export type UiFrameState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'failed'; message: string }

interface UiFrameMessage {
  type: 'church-hub-ui'
  action: 'ready' | 'answer' | 'size' | 'error'
  value?: unknown
  height?: unknown
  message?: unknown
}

const isUiMessage = (data: unknown): data is UiFrameMessage =>
  typeof data === 'object' &&
  data !== null &&
  (data as { type?: unknown }).type === 'church-hub-ui'

/**
 * Talks to an agent-made component's frame (question-ui/custom/uiBridge.ts
 * on the server): only messages from that frame count. It must say it is
 * ready within CUSTOM_UI_RENDER_MS of loading, or it has failed; an error
 * after that fails it too. Its answers count only while `answering`.
 */
export function useUiFrameBridge(
  frame: RefObject<HTMLIFrameElement | null>,
  {
    loaded,
    answering,
    onAnswer,
  }: {
    loaded: boolean
    answering: boolean
    onAnswer: (answer: UiAnswer) => void
  },
) {
  const { theme } = useTheme()
  const [state, setState] = useState<UiFrameState>({ status: 'loading' })
  const [height, setHeight] = useState(CUSTOM_UI_FIRST_HEIGHT)
  const latest = useRef({ answering, onAnswer })
  latest.current = { answering, onAnswer }

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return
      if (!isUiMessage(event.data)) return
      const { action } = event.data
      if (action === 'ready') {
        setState((now) =>
          now.status === 'loading' ? { status: 'ready' } : now,
        )
      } else if (action === 'error') {
        setState({
          status: 'failed',
          message: String(event.data.message ?? ''),
        })
      } else if (action === 'size' && typeof event.data.height === 'number') {
        setHeight(event.data.height)
      } else if (action === 'answer' && latest.current.answering) {
        const value = String(event.data.value ?? '')
          .slice(0, 1000)
          .trim()
        latest.current.onAnswer(value || null)
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [frame])

  // One deadline while it draws, none once it has (CH-259: no idle timers).
  useEffect(() => {
    if (!loaded || state.status !== 'loading') return
    const deadline = window.setTimeout(
      () => setState({ status: 'failed', message: 'timeout' }),
      CUSTOM_UI_RENDER_MS,
    )
    return () => window.clearTimeout(deadline)
  }, [loaded, state.status])

  useEffect(() => {
    if (state.status !== 'ready') return
    frame.current?.contentWindow?.postMessage(
      { type: 'church-hub-host', action: 'theme', value: theme },
      '*',
    )
  }, [frame, theme, state.status])

  return { state, height }
}
