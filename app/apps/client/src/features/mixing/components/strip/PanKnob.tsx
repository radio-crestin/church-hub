import { useTranslation } from 'react-i18next'

import { linearScale } from '../../utils/valueScale'
import { Knob } from '../controls/Knob'

interface PanKnobProps {
  /** -100 (left) to 100 (right), 0 centre. */
  pan: number
  name: string
  disabled?: boolean
  onChange: (value: number, end: boolean) => void
  testId?: string
}

/** Ten steps each side: a drag or an arrow key moves the pan by 10, Shift by 1. */
const PAN_SCALE = linearScale(-100, 100, 10)

/** A strip's pan: "L40", "C", "R25"; double-click centres it. */
export function PanKnob({
  pan,
  name,
  disabled,
  onChange,
  testId,
}: PanKnobProps) {
  const { t } = useTranslation('mixing')
  const format = (value: number) => {
    const amount = Math.round(Math.abs(value))
    if (amount === 0) return t('strip.panCentre')
    return value < 0
      ? t('strip.panLeft', { amount })
      : t('strip.panRight', { amount })
  }
  return (
    <Knob
      value={pan}
      scale={PAN_SCALE}
      defaultValue={0}
      format={format}
      unit={null}
      label={t('strip.pan')}
      ariaLabel={t('strip.panLabel', { name })}
      info={t('strip.panInfo', { name })}
      disabled={disabled}
      onChange={onChange}
      testId={testId}
      compact
    />
  )
}
