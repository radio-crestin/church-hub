import { useRef } from 'react'

import { TextContent } from '~/features/presentation/components/rendering/TextContent'
import { clockBounds } from '~/features/presentation/components/rendering/utils/clockBounds'
import type {
  ContentType,
  ScreenWithConfigs,
  TextStyle,
} from '~/features/presentation/types'
import { useSecondsLeft } from '../hooks/useSecondsLeft'
import type { ShownCountdown } from '../types'
import { countdownLayout } from '../utils/countdownLayout'
import { formatTimeLeft, hasHours } from '../utils/formatTimeLeft'

interface CountdownOverlayProps {
  countdown: ShownCountdown | undefined
  screen: ScreenWithConfigs
  /** The kind of slide it stands over: whether the clock shows is its own. */
  contentType: ContentType
  containerWidth: number
  containerHeight: number
  isVisible: boolean
}

/**
 * The countdown over what a screen shows, in the church's announcement
 * design: on an empty announcement it is a slide of its own; over a slide it
 * stands on a dark plate, readable on any of them. It stays put while the
 * slides under it change, but for a clock coming up in its place.
 */
export function CountdownOverlay({
  countdown,
  contentType,
  isVisible,
  ...props
}: CountdownOverlayProps) {
  const shown = isVisible && !!countdown
  // Kept while it fades out, over what may be another kind of slide already.
  const last =
    useRef<Pick<CountdownTextProps, 'countdown' | 'contentType'>>(null)
  if (shown) last.current = { countdown, contentType }
  if (!last.current) return null
  return (
    <div
      data-testid="countdown-overlay"
      data-shown={shown}
      aria-hidden={!shown}
      className="absolute inset-0 transition-opacity duration-300 ease-out starting:opacity-0 motion-reduce:transition-none"
      style={{ opacity: shown ? 1 : 0 }}
    >
      <CountdownText {...props} {...last.current} />
    </div>
  )
}

type CountdownTextProps = Omit<
  CountdownOverlayProps,
  'isVisible' | 'countdown'
> & { countdown: ShownCountdown }

function CountdownText({
  countdown,
  screen,
  contentType,
  containerWidth,
  containerHeight,
}: CountdownTextProps) {
  const seconds = useSecondsLeft(countdown)
  const { config } = countdown
  const over = config.display === 'over'
  const container = { width: containerWidth, height: containerHeight }
  const layout = countdownLayout(
    config,
    container,
    hasHours(seconds),
    clockBounds(screen, contentType, container),
  )
  const { box, padding } = layout
  const width = box.width - 2 * padding.x
  const announcement = screen.contentConfigs.announcement.mainText.style
  const style: TextStyle = {
    ...announcement,
    ...(over && { color: '#ffffff', shadow: false }),
    alignment: layout.align,
    verticalAlignment: 'middle',
    autoScale: true,
    minFontSize: 1,
    lineHeight: 1,
    compressLines: false,
    underline: false,
  }
  return (
    <div
      className={`absolute flex flex-col ${over ? 'bg-black/60' : ''}`}
      style={{
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        padding: `${padding.y}px ${padding.x}px`,
        gap: layout.gap,
        borderRadius: layout.digits * 0.2,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {layout.wordsHeight > 0 && (
        <div className="shrink-0" style={{ height: layout.wordsHeight }}>
          <TextContent
            content={config.title}
            style={{ ...style, maxFontSize: layout.words, lineHeight: 1.2 }}
            containerWidth={width}
            containerHeight={layout.wordsHeight}
          />
        </div>
      )}
      <div
        className="shrink-0"
        style={{ height: layout.digits * 1.05 }}
        data-testid="countdown-time"
      >
        <TextContent
          content={formatTimeLeft(seconds)}
          style={{ ...style, bold: true, maxFontSize: layout.digits }}
          containerWidth={width}
          containerHeight={layout.digits * 1.05}
        />
      </div>
    </div>
  )
}
