import { useTranslation } from 'react-i18next'

import type { MicPlacementUi } from '../types'
import { formatQuantity } from '../utils/formatQuantity'
import { micHeightsCm } from '../utils/micHeightsCm'

interface MicPlacementFactsProps {
  ui: MicPlacementUi
}

/** The placement in words: the mic, its pattern, distance, angle, offset, height and tilt. */
export function MicPlacementFacts({ ui }: MicPlacementFactsProps) {
  const { t, i18n } = useTranslation('questionUi')
  const format = (value: number, unit: string) =>
    formatQuantity(value, unit, i18n.language)
  const angle = format(Math.abs(ui.offAxisDeg), '°')
  const offset = format(Math.abs(ui.offsetCm), 'cm')
  const tilt = format(Math.abs(ui.tiltDeg), '°')
  const type = t(`mic.types.${ui.mic.type}`)
  const facts: [string, string | null][] = [
    [t('mic.facts.mic'), ui.mic.model ? `${ui.mic.model} · ${type}` : type],
    [t('mic.facts.pattern'), t(`mic.patterns.${ui.mic.pattern}`)],
    [t('mic.facts.distance'), format(ui.distanceCm, 'cm')],
    [
      t('mic.facts.angle'),
      ui.offAxisDeg === 0
        ? t('mic.angle.straight')
        : t(ui.offAxisDeg > 0 ? 'mic.angle.right' : 'mic.angle.left', {
            angle,
          }),
    ],
    [
      t('mic.facts.offset'),
      ui.offsetCm === 0
        ? null
        : t(ui.offsetCm > 0 ? 'mic.offset.right' : 'mic.offset.left', {
            offset,
          }),
    ],
    [t('mic.facts.height'), format(micHeightsCm(ui).mic, 'cm')],
    [
      t('mic.facts.tilt'),
      ui.tiltDeg === 0
        ? t('mic.tilt.level')
        : t(ui.tiltDeg > 0 ? 'mic.tilt.up' : 'mic.tilt.down', { angle: tilt }),
    ],
  ]

  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
      {facts.map(([name, value]) =>
        value === null ? null : (
          <div key={name} className="contents">
            <dt className="text-fg-hint">{name}</dt>
            <dd className="text-fg-body tabular-nums [overflow-wrap:anywhere]">
              {value}
            </dd>
          </div>
        ),
      )}
    </dl>
  )
}
