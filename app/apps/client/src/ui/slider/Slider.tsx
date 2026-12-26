import { forwardRef, useRef } from 'react'

interface SliderProps {
  value?: number[]
  onValueChange?: (value: number[]) => void
  /** The value the user settles on: at the end of a drag, or each key press */
  onValueCommit?: (value: number[]) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  className?: string
  showValue?: boolean
  formatValue?: (value: number) => string
  /** What the slider sets, for screen readers */
  label?: string
  /** Test id of the range input */
  testId?: string
  /** What a screen reader says for the value, e.g. "160 words a minute". */
  ariaValueText?: string
  /** `touch`: a thick track with a handle a thumb can grab, filled so far. */
  size?: 'default' | 'touch'
}

/** The `touch` handle, 28px, as WebKit and Firefox each name it. */
const TOUCH_HANDLE =
  'touch-pan-y [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-0 [&::-webkit-slider-thumb]:bg-primary [&::-moz-range-thumb]:h-7 [&::-moz-range-thumb]:w-7 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary'
const TOUCH_HANDLE_REM = 1.75

export const Slider = forwardRef<HTMLInputElement, SliderProps>(
  (
    {
      value = [0],
      onValueChange,
      onValueCommit,
      min = 0,
      max = 100,
      step = 1,
      disabled,
      className = '',
      showValue = true,
      formatValue,
      label,
      testId,
      ariaValueText,
      size = 'default',
    },
    ref,
  ) => {
    const drag = useRef<{ value: number | null } | null>(null)

    const startDrag = () => {
      const current = { value: null as number | null }
      drag.current = current
      const controller = new AbortController()
      const endDrag = () => {
        controller.abort()
        drag.current = null
        if (current.value !== null) onValueCommit?.([current.value])
      }
      window.addEventListener('pointerup', endDrag, controller)
      window.addEventListener('pointercancel', endDrag, controller)
    }

    const change = (next: number) => {
      onValueChange?.([next])
      if (drag.current) drag.current.value = next
      else onValueCommit?.([next])
    }

    const isTouch = size === 'touch'
    const filled = max > min ? (value[0] - min) / (max - min) : 0

    return (
      <div
        className={`flex items-center ${showValue ? 'gap-3' : ''} ${className}`}
      >
        {/* The track is drawn behind the input, which is a finger tall on
            a touch screen so a tap beside the thin track still moves it. */}
        <div
          className={`relative flex w-full items-center touch:h-11 before:absolute before:inset-x-0 before:top-1/2 before:-translate-y-1/2 before:rounded-lg before:bg-field ${
            isTouch ? 'h-11 before:h-2.5' : 'before:h-1.5'
          }`}
        >
          {isTouch && (
            // Up to the middle of the handle, which stays inside the track.
            <div
              aria-hidden="true"
              className="absolute left-0 h-2.5 rounded-lg bg-primary"
              style={{
                width: `calc(${filled * 100}% + ${(0.5 - filled) * TOUCH_HANDLE_REM}rem)`,
              }}
            />
          )}
          <input
            ref={ref}
            type="range"
            data-testid={testId}
            aria-label={label}
            aria-valuetext={ariaValueText}
            value={value[0]}
            onChange={(e) => {
              // The user's moves are input events; the change event that ends a
              // drag can carry the value shown after the commit, not the user's.
              if (e.nativeEvent.type === 'input')
                change(parseFloat(e.target.value))
            }}
            onPointerDown={startDrag}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            className={`relative w-full bg-transparent rounded-lg appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isTouch
                ? `h-11 ${TOUCH_HANDLE}`
                : 'h-1.5 touch:h-11 accent-primary'
            }`}
          />
        </div>
        {showValue && (
          <span className="min-w-12 whitespace-nowrap text-right text-xs tabular-nums text-fg-hint">
            {formatValue ? formatValue(value[0]) : Math.round(value[0])}
          </span>
        )}
      </div>
    )
  },
)

Slider.displayName = 'Slider'
