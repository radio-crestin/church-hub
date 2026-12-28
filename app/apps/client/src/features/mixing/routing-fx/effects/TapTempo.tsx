import { type MouseEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { TAP_RESET_MS, tapInterval } from './tapInterval'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'

interface TapTempoProps {
  /** The delay's Time, in ms. */
  time: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}

/** X AIR Edit's Tap: tapped in time with the music, it sets the delay's Time to the beat (from the second tap on). */
export function TapTempo({ time, disabled, onWrite }: TapTempoProps) {
  const { t } = useTranslation('mixing')
  const taps = useRef<number[]>([])
  const infoProps = useInfo(t('routingFx.effects.tapInfo'))
  const range = time.type.kind === 'linf' ? time.type : { min: 1, max: 3000 }

  const tap = (event: MouseEvent) => {
    // When it was pressed, not when a busy page got to it: the beat is the hand's.
    const now = event.timeStamp
    const last = taps.current.at(-1)
    if (last !== undefined && now - last > TAP_RESET_MS) taps.current = []
    taps.current.push(now)
    const beat = tapInterval(taps.current)
    if (beat === null) return
    const ms = Math.round(Math.min(range.max, Math.max(range.min, beat)))
    onWrite(time, ms)
  }

  return (
    <button
      type="button"
      onClick={tap}
      disabled={disabled || time.readonly}
      data-testid={`mixing-fx-tap-${time.target.kind === 'fx' ? time.target.number : 0}`}
      className="h-8 min-w-16 rounded-lg bg-field px-3 text-xs font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus active:bg-selected disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11"
      {...infoProps}
    >
      {t('routingFx.effects.tap')}
    </button>
  )
}
