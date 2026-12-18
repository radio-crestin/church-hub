import { useTranslation } from 'react-i18next'

import type { MixStrip } from '../../types'
import { formatDb } from '../../utils/formatDb'

interface FxSlotUseProps {
  /** The strips that insert this slot. */
  inserts: MixStrip[]
  /** The FX return that brings it back into the mix (none while it is only inserted). */
  fxReturn: MixStrip | undefined
}

/** Where an effects slot is heard: the strips that insert it, and its return's level. */
export function FxSlotUse({ inserts, fxReturn }: FxSlotUseProps) {
  const { t } = useTranslation('mixing')
  const names = inserts.map(
    (strip) => strip.name || t(`strip.${strip.kind}`, { number: strip.number }),
  )
  const returnUp = fxReturn && fxReturn.on && fxReturn.level > -90
  return (
    <p className="text-sm text-fg-label">
      {names.length > 0
        ? t('routingFx.effects.insertedOn', { strips: names.join(', ') })
        : fxReturn &&
          (returnUp
            ? t('routingFx.effects.returnAt', {
                name:
                  fxReturn.name ||
                  t('strip.fxreturn', { number: fxReturn.number }),
                level: `${formatDb(fxReturn.level)} dB`,
              })
            : t('routingFx.effects.returnDown', {
                name:
                  fxReturn.name ||
                  t('strip.fxreturn', { number: fxReturn.number }),
              }))}
    </p>
  )
}
