import { useTranslation } from 'react-i18next'

import { EqThumbnail } from './EqThumbnail'
import { useTargetParams } from '../../hooks/useTargetParams'
import type { MixStrip, MixValue } from '../../types'
import { deviceChain } from '../../utils/deviceChain'
import { eqBands } from '../../utils/eqBands'
import { stripTarget } from '../../utils/stripTarget'

interface StripChainProps {
  strip: MixStrip
  name: string
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

/** A tall strip's processing at a glance: its EQ curve and each device's on/off. */
export function StripChain({
  strip,
  name,
  disabled,
  onWrite,
}: StripChainProps) {
  const { t } = useTranslation('mixing')
  const target = stripTarget(strip)
  const { data } = useTargetParams(target)
  const devices = deviceChain(data ?? []).filter((device) => device.activator)
  const eq = devices.find((device) => device.kind === 'eq')
  const bands = eq ? eqBands(eq.params) : []

  return (
    <div
      className="flex flex-col gap-1"
      data-testid={`mixing-strip-${strip.id}-chain`}
    >
      {eq && bands.length > 0 && (
        <EqThumbnail
          bands={bands}
          isOff={eq.activator?.value !== true}
          label={t('strip.eqCurve', { name })}
        />
      )}
      <div className="grid grid-cols-2 gap-1">
        {devices.map(({ kind, activator }) => {
          if (!activator) return null
          const isOn = activator.value === true
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={isOn}
              aria-label={t('strip.chainLabel', {
                name,
                device: t(`detail.device.${kind}`),
              })}
              disabled={disabled}
              onClick={() =>
                onWrite({
                  target: activator.target,
                  param: activator.param,
                  value: !isOn,
                })
              }
              data-testid={`mixing-strip-${strip.id}-chain-${kind}`}
              className={`h-6 truncate rounded-md px-1 text-xs focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11 ${
                isOn
                  ? 'bg-selected text-fg'
                  : 'bg-field text-fg-hint enabled:hover:text-fg'
              }`}
            >
              {t(`strip.chain.${kind}`)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
