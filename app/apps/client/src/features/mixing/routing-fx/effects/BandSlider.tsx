import { useTranslation } from 'react-i18next'

import { BandFace } from './BandFace'
import { DragReadout } from '../../components/controls/DragReadout'
import { useValueGesture } from '../../components/controls/useValueGesture'
import { useInfo } from '../../hooks/useInfoLine'
import { formatParamNumber } from '../../utils/formatParamNumber'
import type { ValueScale } from '../../utils/valueScale'

interface BandSliderProps {
  /** The band's gain in dB. */
  value: number
  scale: ValueScale
  /** Its frequency as shown under it ("1.25k"). */
  label: string
  disabled?: boolean
  onChange: (db: number, end: boolean) => void
  testId?: string
}

/**
 * One graphic EQ band as a thin vertical fader around 0 dB, with the shared
 * value-control behaviour (drag in steps, Shift fine, arrows, double-click
 * back to 0 dB, the wheel while focused). The fill runs from 0 dB to the cap.
 */
export function BandSlider({
  value,
  scale,
  label,
  disabled,
  onChange,
  testId,
}: BandSliderProps) {
  const { t } = useTranslation('mixing')
  const gesture = useValueGesture({
    value,
    scale,
    defaultValue: 0,
    disabled,
    travelPx: 120,
    onChange,
  })
  const shown = gesture.shown
  const position = scale.toPosition(shown)
  const zero = scale.toPosition(0)
  const text = formatParamNumber(shown, 'dB')
  const infoProps = useInfo(
    t('routingFx.effects.bandInfo', { band: label, value: text }),
  )
  return (
    <div className="flex w-7 shrink-0 flex-col items-center gap-1">
      <div
        ref={gesture.ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={t('routingFx.effects.band', { band: label })}
        aria-orientation="vertical"
        aria-valuemin={scale.min}
        aria-valuemax={scale.max}
        aria-valuenow={shown}
        aria-valuetext={text}
        aria-disabled={disabled || undefined}
        data-testid={testId}
        {...gesture.handlers}
        {...infoProps}
        onBlur={() => {
          gesture.handlers.onBlur()
          infoProps.onBlur()
        }}
        className={`group relative h-32 w-6 touch-pan-x rounded-md outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-ns-resize'
        }`}
      >
        <BandFace
          position={position}
          zero={zero}
          capRing={
            gesture.pointer
              ? 'shadow-[0_0_0_1.5px_var(--color-focus)]'
              : 'shadow-[0_0_0_1px_var(--color-line-strong)] group-hover:shadow-[0_0_0_1px_var(--color-fg-hint)] group-focus-visible:shadow-[0_0_0_1.5px_var(--color-focus)]'
          }
        />
        <DragReadout pointer={gesture.pointer} text={text} />
      </div>
      <span className="text-[11px] leading-none text-fg-hint tabular-nums">
        {label}
      </span>
    </div>
  )
}
