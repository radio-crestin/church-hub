import { useTranslation } from 'react-i18next'

import { formatDb } from '../../utils/formatDb'

interface FaderLevelProps {
  level: number
  /** The strip's name. */
  name: string
  testId?: string
}

/**
 * The fader's level over it. How to move the fader is this readout's tooltip:
 * on the fader itself it would cover the Mute buttons beside it.
 */
export function FaderLevel({ level, name, testId }: FaderLevelProps) {
  const { t } = useTranslation('mixing')
  const text = `${formatDb(level)} dB`
  return (
    <p
      data-testid={testId}
      data-tooltip={t('controls.info', {
        info: t('controls.fader', { name: t('strip.faderLabel', { name }) }),
        value: text,
        hint: t('controls.faderHint'),
      })}
      data-tooltip-side="top"
      className="whitespace-nowrap rounded-md bg-field py-0.5 text-center text-xs tabular-nums tracking-tight text-fg"
    >
      {text}
    </p>
  )
}
