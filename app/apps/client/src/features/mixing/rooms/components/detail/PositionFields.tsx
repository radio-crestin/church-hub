import { useTranslation } from 'react-i18next'

import type { Vec3 } from '../../types'
import { NumberField } from '../fields/NumberField'

interface PositionFieldsProps {
  position: Vec3 | undefined
  onCommit: (position: Vec3) => void
  disabled: boolean
  testId: string
}

const AXES = ['x', 'y', 'z'] as const

/** Where it stands, in metres from the front-left floor corner (x across, y back, z up). */
export function PositionFields({
  position,
  onCommit,
  disabled,
  testId,
}: PositionFieldsProps) {
  const { t } = useTranslation('mixing')
  const at = position ?? { x: 0, y: 0, z: 0 }
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-fg-label">
        {t('rooms.detail.position')}
      </legend>
      <div className="grid grid-cols-3 gap-2">
        {AXES.map((axis) => (
          <NumberField
            key={axis}
            label={t(`rooms.detail.axis.${axis}`)}
            value={position?.[axis]}
            onCommit={(value) => onCommit({ ...at, [axis]: value })}
            disabled={disabled}
            suffix={t('rooms.units.metres')}
            decimals={2}
            min={axis === 'z' ? 0 : undefined}
            testId={`${testId}-${axis}`}
          />
        ))}
      </div>
      <p className="text-xs text-fg-hint">{t('rooms.detail.axisHint')}</p>
    </fieldset>
  )
}
