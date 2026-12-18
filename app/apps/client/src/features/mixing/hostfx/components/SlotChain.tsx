import { useTranslation } from 'react-i18next'

import { ChainDropZone } from './ChainDropZone'
import { EffectCard } from './EffectCard'
import { SlotHeader } from './SlotHeader'
import { SlotMeters } from './SlotMeters'
import { SlotNotices } from './SlotNotices'
import { MAX_CHAIN } from '../constants'
import { useChainActions } from '../hooks/useChainActions'
import type { EffectInfo, LiveSlot, SlotRouting } from '../types'

export interface SlotChainActions {
  onMeasure: () => void
  onReapply: () => void
  onRemove: () => void
  onRestorePing: () => void
  /** Choose an effect for this slot in the browser (a sheet on a phone). */
  onBrowse: () => void
  onTarget: () => void
}

interface SlotChainProps {
  slot: SlotRouting
  live: LiveSlot | undefined
  effects: EffectInfo[]
  /** The browser adds to this slot. */
  targeted: boolean
  canControl: boolean
  canSetup: boolean
  actions: SlotChainActions
}

/**
 * One Host FX slot as a device chain, like Ableton's: its name and routing
 * in words, what needs the operator (a lost routing, a ping left), then its
 * meters in and out, one card per effect in signal order, and the drop zone.
 */
export function SlotChain({
  slot,
  live,
  effects,
  targeted,
  canControl,
  canSetup,
  actions,
}: SlotChainProps) {
  const { t } = useTranslation('mixing')
  const chain = useChainActions(slot.slotId)

  return (
    <section
      aria-label={slot.name}
      data-testid={`hostfx-slot-${slot.slotId}`}
      data-state={slot.state}
      onFocusCapture={actions.onTarget}
      onPointerDown={actions.onTarget}
      className={`rounded-xl border bg-panel ${
        targeted ? 'border-line-strong' : 'border-line'
      }`}
    >
      <SlotHeader
        slot={slot}
        live={live}
        canSetup={canSetup}
        onMeasure={actions.onMeasure}
        onRemove={actions.onRemove}
      />
      <SlotNotices
        slot={slot}
        problem={live?.problem ?? null}
        pluginsOff={live?.pluginsOff.length ?? 0}
        faulted={live?.faulted.length ?? 0}
        canSetup={canSetup}
        onReapply={actions.onReapply}
        onRestorePing={actions.onRestorePing}
      />
      <div
        className="flex items-stretch gap-2 overflow-x-auto p-2.5 scrollbar-thin max-sm:flex-col"
        data-testid={`hostfx-chain-${slot.slotId}`}
      >
        <SlotMeters slotId={slot.slotId} name={slot.name} />
        {slot.chain.map((effect) => (
          <EffectCard
            key={effect.id}
            slotId={slot.slotId}
            effect={effect}
            info={effects.find((e) => e.id === effect.effect)}
            live={live?.chain.find((e) => e.id === effect.id)}
            canControl={canControl}
            onSet={(change) => chain.setEffect(effect.id, change)}
            onRemove={() => chain.removeEffect(effect.id)}
          />
        ))}
        {canControl ? (
          <ChainDropZone
            slotName={slot.name}
            full={slot.chain.length >= MAX_CHAIN}
            onDropEffect={chain.addEffect}
            onBrowse={actions.onBrowse}
            testId={`hostfx-drop-${slot.slotId}`}
          />
        ) : (
          slot.chain.length === 0 && (
            <p className="self-center px-2 text-sm text-fg-hint">
              {t('hostFx.chain.empty')}
            </p>
          )
        )}
      </div>
    </section>
  )
}
