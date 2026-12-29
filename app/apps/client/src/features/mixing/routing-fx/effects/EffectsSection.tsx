import { useTranslation } from 'react-i18next'

import { FxRack } from './FxRack'
import { FxSlotUse } from './FxSlotUse'
import { fxSlotOfReturn } from './fxSlotOfReturn'
import { insertedOn, insertStrips } from './insertedOn'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { stripTarget } from '../../utils/stripTarget'
import { useConsoleSection } from '../hooks/useConsoleSection'

/**
 * The console's effects rack: each slot with the effect it holds, every
 * one of its settings, and where it is heard (the strips that insert it, or
 * its return). An X Air has 4 slots, an X32 8, a WING 16.
 */
export function EffectsSection() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const traits = useMixerTraits()
  const slots = traits?.effects ?? 0
  const strips = insertStrips(mix)
  const inserts = useConsoleSection(strips.map(({ section }) => section))
  const returns = (mix?.returns ?? []).filter(
    (strip) => strip.kind === 'fxreturn',
  )

  return (
    <div
      data-testid="mixing-fx-racks"
      className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] items-start gap-3"
    >
      {Array.from({ length: slots }, (_, i) => i + 1).map((slot) => (
        <section
          key={slot}
          aria-labelledby={`mixing-fx-slot-${slot}`}
          data-testid={`mixing-fx-slot-${slot}`}
          className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3
              id={`mixing-fx-slot-${slot}`}
              className="text-sm font-semibold text-fg"
            >
              {t('routingFx.effects.slot', { number: slot })}
            </h3>
            <FxSlotUse
              inserts={insertedOn(slot, strips, inserts.data)}
              fxReturn={returns.find(
                (strip) =>
                  fxSlotOfReturn(traits?.family, stripTarget(strip)) === slot,
              )}
            />
          </div>
          <FxRack number={slot} disabled={!canControl} />
        </section>
      ))}
    </div>
  )
}
