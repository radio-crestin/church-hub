import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { formatDb } from '../../utils/formatDb'
import { mixTargetKey } from '../../utils/mixValueKey'
import { scaleFor } from '../../utils/valueScale'
import { DragReadout } from '../controls/DragReadout'
import { useValueGesture } from '../controls/useValueGesture'

interface GeqBandProps {
  info: MixParamInfo
  /** Its frequency: "31.5", "1k", "1.25k". */
  short: string
  /** Its frequency is written under it (every third band, an octave apart). */
  labelled: boolean
  disabled?: boolean
  onWrite: ParamWrite
}

/**
 * One graphic EQ band as a small vertical fader around 0 dB, with the shared
 * value-control behaviour (drag from where it is touched, arrows, double-click
 * back to 0). The bar grows up for a boost, down for a cut.
 */
export function GeqBand({
  info,
  short,
  labelled,
  disabled,
  onWrite,
}: GeqBandProps) {
  const { t } = useTranslation('mixing')
  const scale = scaleFor(info.type)
  const gesture = useValueGesture({
    value: typeof info.value === 'number' ? info.value : 0,
    scale,
    defaultValue: 0,
    disabled: disabled || info.readonly,
    onChange: (value, end) => onWrite(info, value, end),
  })
  const shown = gesture.shown
  const position = scale.toPosition(shown)
  const zero = scale.toPosition(0)
  const name = deviceParamLabel(info.param, t)
  const text = `${formatDb(shown)} dB`
  const infoProps = useInfo(
    t('controls.info', {
      info: name,
      value: text,
      hint: t('detail.geq.hint'),
    }),
  )
  return (
    <div className="flex w-5 shrink-0 flex-col items-center gap-1 [@media(pointer:coarse)]:w-9">
      <div
        ref={gesture.ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={name}
        aria-orientation="vertical"
        aria-valuemin={scale.min}
        aria-valuemax={scale.max}
        aria-valuenow={shown}
        aria-valuetext={text}
        aria-disabled={disabled || undefined}
        data-testid={paramTestId(info, mixTargetKey(info.target))}
        {...gesture.handlers}
        {...infoProps}
        onBlur={() => {
          gesture.handlers.onBlur()
          infoProps.onBlur()
        }}
        className={`relative h-32 w-full touch-pan-x rounded-md bg-field outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-ns-resize'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 h-px bg-line-strong"
          style={{ bottom: `${zero * 100}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-fg-hint"
          style={{
            bottom: `${Math.min(zero, position) * 100}%`,
            height: `${Math.abs(position - zero) * 100}%`,
          }}
        />
        <span
          aria-hidden="true"
          className={`absolute left-1/2 h-1.5 w-4 -translate-x-1/2 translate-y-1/2 rounded-full bg-fg-label ${
            gesture.pointer ? 'shadow-[0_0_0_1.5px_var(--color-focus)]' : ''
          }`}
          style={{ bottom: `${position * 100}%` }}
        />
        <DragReadout pointer={gesture.pointer} text={`${short} · ${text}`} />
      </div>
      <span
        aria-hidden="true"
        className="h-4 whitespace-nowrap text-xs tabular-nums text-fg-hint"
      >
        {labelled ? short : ''}
      </span>
    </div>
  )
}
