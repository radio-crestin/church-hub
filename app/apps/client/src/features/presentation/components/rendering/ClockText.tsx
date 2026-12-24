import { useNow } from '~/hooks/useNow'
import { AnimatedText } from './AnimatedText'
import type { AnimationConfig, TextStyle } from '../../types'
import { formatClockTime } from '../../utils/formatClockTime'
import { NO_ANIMATION } from '../../utils/noAnimation'

interface ClockTextProps {
  /** Whether to show seconds in the time display */
  showSeconds?: boolean
  /** Text styling */
  style: TextStyle
  /** Container width in pixels */
  width: number
  /** Container height in pixels */
  height: number
  /** Position left in pixels */
  left: number
  /** Position top in pixels */
  top: number
  /** Animation for when content first appears */
  animationIn?: AnimationConfig
  /** Animation for when content disappears */
  animationOut?: AnimationConfig
  /** Animation for old content exiting during slide transitions */
  slideTransitionOut?: AnimationConfig
  /** Animation for new content entering during slide transitions */
  slideTransitionIn?: AnimationConfig
}

/** The screen's clock, updated every second. */
export function ClockText({
  showSeconds = false,
  style,
  width,
  height,
  left,
  top,
  animationIn = NO_ANIMATION,
  animationOut = NO_ANIMATION,
  slideTransitionIn = NO_ANIMATION,
  slideTransitionOut = NO_ANIMATION,
}: ClockTextProps) {
  const now = useNow()

  return (
    <AnimatedText
      key="clock"
      content={formatClockTime(now, showSeconds)}
      contentKey="clock"
      isVisible={true}
      style={style}
      width={width}
      height={height}
      left={left}
      top={top}
      isHtml={false}
      animationIn={animationIn}
      animationOut={animationOut}
      slideTransitionIn={slideTransitionIn}
      slideTransitionOut={slideTransitionOut}
    />
  )
}
