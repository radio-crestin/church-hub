import { useTranslation } from 'react-i18next'

import { PAN_SCALE } from '../../utils/panScale'
import { panText } from '../../utils/panText'
import { Knob } from '../controls/Knob'

interface PanKnobProps {
  /** -100 (left) to 100 (right), 0 centre. */
  pan: number
  name: string
  disabled?: boolean
  onChange: (value: number, end: boolean) => void
  testId?: string
}

/** A strip's pan: "L40", "C", "R25"; double-click centres it. */
export function PanKnob({
  pan,
  name,
  disabled,
  onChange,
  testId,
}: PanKnobProps) {
  const { t } = useTranslation('mixing')
  const format = (value: number) => panText(value, t)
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
