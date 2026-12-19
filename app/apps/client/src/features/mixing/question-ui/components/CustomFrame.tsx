import { useMemo, useRef, useState } from 'react'

import { useTheme } from '~/provider/theme-provider'
import { CustomUiFallback } from './CustomUiFallback'
import { CustomUiHeld } from './CustomUiHeld'
import { CUSTOM_UI_MAX_HEIGHT } from '../constants'
import { useFrameLoadMemory } from '../hooks/useFrameLoadMemory'
import { useSeenOnce } from '../hooks/useSeenOnce'
import { useUiFrameBridge } from '../hooks/useUiFrameBridge'
import { useUiFrameHtml } from '../hooks/useUiFrameHtml'
import type { CustomUi, UiAnswer } from '../types'
import { framesLeftLoading } from '../utils/framesLeftLoading'
import { themedFrameHtml } from '../utils/themedFrameHtml'

interface CustomFrameProps {
  ui: CustomUi
  disabled: boolean
  onAnswer: (answer: UiAnswer) => void
}

/**
 * An agent-made component (TSX + Tailwind compiled by the server), loaded
 * when it first comes on screen, in a frame with scripts only: no
 * same-origin, so it can't reach the app, and its CSP allows no network.
 * It answers by postMessage; if it fails or takes too long to draw, a
 * readable fallback takes its place and the frame goes. One that froze the
 * app last time (it never finished loading) waits for a tap instead.
 */
export default function CustomFrame({
  ui,
  disabled,
  onAnswer,
}: CustomFrameProps) {
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [held, setHeld] = useState(() => framesLeftLoading().includes(ui.hash))
  const seen = useSeenOnce(box)
  const html = useUiFrameHtml(ui.hash, seen && !held)
  // The theme it opens in; a later change goes in as a message, not a reload.
  const { theme } = useTheme()
  const [firstTheme] = useState(theme)
  const srcDoc = useMemo(
    () => (html.data ? themedFrameHtml(html.data.html, firstTheme) : null),
    [html.data, firstTheme],
  )
  const { state, height, onLoad } = useUiFrameBridge(frame, {
    loaded: srcDoc !== null,
    answering: !disabled,
    onAnswer,
  })
  useFrameLoadMemory(ui.hash, srcDoc !== null && state.status === 'loading')

  if (held) {
    return <CustomUiHeld title={ui.title} onLoad={() => setHeld(false)} />
  }
  if (html.isError) return <CustomUiFallback title={ui.title} reason="gone" />
  if (state.status === 'failed') {
    return <CustomUiFallback title={ui.title} reason={state.message} />
  }
  return (
    <div
      ref={box}
      data-testid="question-ui-custom"
      data-state={state.status}
      data-hash={ui.hash}
      className={srcDoc === null ? 'min-h-11' : undefined}
    >
      {srcDoc !== null && (
        <iframe
          ref={frame}
          title={ui.title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          onLoad={onLoad}
          data-testid="question-ui-custom-frame"
          style={{
            height: Math.min(CUSTOM_UI_MAX_HEIGHT, Math.max(44, height)),
          }}
          className="block w-full rounded-lg"
        />
      )}
    </div>
  )
}
