import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DragReadout } from './DragReadout'
import { KnobFace } from './KnobFace'
import { TypeInField } from './TypeInField'
import { useValueGesture } from './useValueGesture'
import { useInfo } from '../../hooks/useInfoLine'
import type { ValueScale } from '../../utils/valueScale'

export interface ValueControlProps {
  value: number
  scale: ValueScale
  defaultValue: number
  /** The value as read: "-6.0 dB", "120 Hz". */
  format: (value: number) => string
  unit: string | null
  /** Its name: "Threshold". */
  label: string
  /** Its name for screen readers when the label alone is ambiguous ("Lead Vox pan"); the label otherwise. */
  ariaLabel?: string
  /** What it does, for the info line: "Gate: closes below this level." */
  info: string
  disabled?: boolean
  onChange: (value: number, end: boolean) => void
  testId?: string
  /** In a narrow strip: as wide as the strip, the name for screen readers only. */
  compact?: boolean
}

/** Drag up a knob's full turn in this many pixels. */
const KNOB_TRAVEL_PX = 160
/**
 * A rotary control: drag up or down, Shift for fine, double-click to reset,
 * arrows, the wheel while focused; click its value (or press Enter) to type one.
 */
export const Knob = memo(function Knob(props: ValueControlProps) {
  const {
    scale,
    format,
    unit,
    label,
    ariaLabel,
    info,
    disabled,
    testId,
    compact,
  } = props
  const { t } = useTranslation('mixing')
  const [typing, setTyping] = useState(false)
  const gesture = useValueGesture({ ...props, travelPx: KNOB_TRAVEL_PX })
  const position = scale.toPosition(gesture.shown)
  const text = format(gesture.shown)
  const infoProps = useInfo(
    t('controls.info', { info, value: text, hint: t('controls.hint') }),
  )

  return (
    <div
      className={`relative flex flex-col items-center ${compact ? 'w-full gap-0.5' : 'w-16 gap-1'}`}
      data-testid={testId}
    >
      <div
        ref={gesture.ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel ?? label}
        aria-valuemin={scale.min}
        aria-valuemax={scale.max}
        aria-valuenow={gesture.shown}
        aria-valuetext={text}
        aria-disabled={disabled || undefined}
        {...gesture.handlers}
        {...infoProps}
        onBlur={() => {
          gesture.handlers.onBlur()
          infoProps.onBlur()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !disabled) setTyping(true)
          else gesture.handlers.onKeyDown(event)
        }}
        className={`grid h-11 w-11 touch-none place-items-center rounded-full outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-ns-resize'
        }`}
      >
        <KnobFace
          position={position}
          className={compact ? 'h-9 w-9' : 'h-10 w-10'}
        />
      </div>
      <p
        className={
          compact
            ? 'sr-only'
            : 'w-full truncate text-center text-xs text-fg-label'
        }
      >
        {label}
      </p>
      {typing ? (
        <TypeInField
          initial={String(gesture.shown)}
          unit={unit}
          label={ariaLabel ?? label}
          onCommit={(next) => gesture.commit(next, true)}
          onClose={() => setTyping(false)}
        />
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setTyping(true)}
          aria-label={t('controls.typeLabel', { name: ariaLabel ?? label })}
          className="h-6 w-full truncate rounded-md text-xs tabular-nums text-fg hover:bg-hover max-md:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed"
        >
          {text}
        </button>
      )}
      <DragReadout pointer={gesture.pointer} text={text} />
    </div>
  )
})
