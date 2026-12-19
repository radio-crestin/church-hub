import { useTranslation } from 'react-i18next'

import type { MixStrip } from '../../types'
import { formatDb } from '../../utils/formatDb'

interface FxSlotUseProps {
  /** The strips that insert this slot. */
  inserts: MixStrip[]
  /** The FX return that brings it back into the mix. */
  fxReturn: MixStrip | undefined
}

/** Where an effects slot is heard: the strips that insert it, and its return's level. */
export function FxSlotUse({ inserts, fxReturn }: FxSlotUseProps) {
  const { t } = useTranslation('mixing')
  const nameOf = (strip: MixStrip) =>
    strip.name || t(`strip.${strip.kind}`, { number: strip.number })
  const parts = [
    inserts.length > 0 &&
      t('routingFx.effects.insertedOn', {
        strips: inserts.map(nameOf).join(', '),
      }),
    fxReturn &&
      (fxReturn.on && fxReturn.level > -90
        ? t('routingFx.effects.returnAt', {
            name: nameOf(fxReturn),
            level: `${formatDb(fxReturn.level)} dB`,
          })
        : // Inserted somewhere, it is heard there all the same.
          t(
            inserts.length > 0
              ? 'routingFx.effects.returnDown'
              : 'routingFx.effects.notHeard',
            { name: nameOf(fxReturn) },
          )),
  ].filter(Boolean)
  return <p className="text-sm text-fg-label">{parts.join(' · ')}</p>
}
