import { useTranslation } from 'react-i18next'

import { FaderFace } from './FaderFace'
import { useInfo } from '../../hooks/useInfoLine'
import { dbToPosition } from '../../utils/faderPosition'
import { formatDb } from '../../utils/formatDb'
import { FADER_SCALE } from '../../utils/valueScale'
import { DragReadout } from '../controls/DragReadout'
import { useValueGesture } from '../controls/useValueGesture'

interface FaderProps {
  level: number
  /** What the fader sets, for screen readers ("Lead Vox fader"). */
  label: string
  disabled?: boolean
  /** Each move, and the drag's last value (`end`): one change in the log. */
  onChange: (db: number, end: boolean) => void
  testId?: string
}

/**
 * A console fader with the shared value-control behaviour: drag it from
 * wherever it is touched (a tap alone never moves it), Shift for fine, arrow
 * keys for 1 dB (Shift 0.1), Page Up/Down, Home for -∞, double-click for
 * 0 dB, the wheel while focused. A drag moves in clear steps (half a dB
 * near 0, coarser further down; Shift for fine). A sideways swipe scrolls the
 * strips. It follows the console except while it is being dragged.
 */
export function Fader({
  level,
  label,
  disabled,
  onChange,
  testId,
}: FaderProps) {
  const { t } = useTranslation('mixing')
  const gesture = useValueGesture({
    value: level,
    scale: FADER_SCALE,
    defaultValue: 0,
    disabled,
    onChange,
  })
  const shown = gesture.shown
  const position = dbToPosition(shown)
  const text = `${formatDb(shown)} dB`
  const infoProps = useInfo(
    t('controls.info', {
      info: t('controls.fader', { name: label }),
      value: text,
      hint: t('controls.faderHint'),
    }),
  )

  return (
    <div
      ref={gesture.ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={FADER_SCALE.min}
      aria-valuemax={FADER_SCALE.max}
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
      className={`group relative h-full min-h-28 w-11 touch-pan-x rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-ns-resize'
      }`}
    >
      <FaderFace
        position={position}
        capRing={
          gesture.pointer
            ? 'shadow-[0_0_0_1.5px_var(--color-focus)]'
            : 'shadow-[0_0_0_1px_var(--color-line-strong)] group-hover:shadow-[0_0_0_1px_var(--color-fg-hint)] group-focus-visible:shadow-[0_0_0_1.5px_var(--color-focus)]'
        }
      />
      <DragReadout pointer={gesture.pointer} text={text} />
    </div>
  )
}
