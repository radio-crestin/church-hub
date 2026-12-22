import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddSlotDialog } from './AddSlotDialog'
import { EngineBar } from './EngineBar'
import { InterfaceDialog } from './InterfaceDialog'
import { MeasureLatencyDialog } from './MeasureLatencyDialog'
import { ReapplyDialog } from './ReapplyDialog'
import { RemoveSlotDialog } from './RemoveSlotDialog'
import { SlotChain } from './SlotChain'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { MixerTag } from '../../mixers/components/MixerTag'
import { useHostFxEffects } from '../hooks/useHostFxEffects'
import { useHostFxLive } from '../hooks/useHostFxLive'
import { useHostFxRouting } from '../hooks/useHostFxRouting'
import { useRestorePing } from '../hooks/useRestorePing'
import { useTargetSlot } from '../hooks/useTargetSlot'
import type { SlotRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

type Dialog =
  | { kind: 'add' }
  | { kind: 'interface' }
  | { kind: 'measure' | 'reapply' | 'remove'; slot: SlotRouting }

interface HostFxPlaceProps {
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

/**
 * Host FX: effects this computer runs on the console's USB audio. The
 * engine bar, then each slot as a device chain; effects come from the
 * browser. Its meters stream only while it is on screen.
 */
export function HostFxPlace({ onBrowse }: HostFxPlaceProps) {
  const { t } = useTranslation('mixing')
  const { isConnected, canControl, canSetup } = useMixingConsole()
  const routing = useHostFxRouting(true)
  const live = useHostFxLive(true)
  const { data: catalog } = useHostFxEffects()
  const [target, setTarget] = useTargetSlot()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const restorePing = useRestorePing()
  const slots = routing.data?.slots ?? []
  useMeterWatch(
    ['hostfx'],
    null,
    slots.some((s) => s.chain.length > 0),
  )
  const targeted = slots.some((s) => s.slotId === target)
    ? target
    : (slots[0]?.slotId ?? null)
  // The browser adds to the slot chosen last, else the first.
  useEffect(() => {
    if (routing.data && targeted !== target) setTarget(targeted)
  }, [routing.data, targeted, target, setTarget])

  return (
    <section
      aria-labelledby="hostfx-title"
      className="flex flex-col gap-3"
      data-testid="mixing-hostfx"
    >
      <h2
        id="hostfx-title"
        className="flex flex-wrap items-center gap-2 text-base font-semibold text-fg"
      >
        {t('hostFx.title')}
        <MixerTag kind="virtual" />
      </h2>
      <EngineBar
        engine={live.data?.engine}
        canSetup={canSetup}
        addBlocked={isConnected ? null : t('hostFx.connectFirst')}
        onInterface={() => setDialog({ kind: 'interface' })}
        onAdd={() => setDialog({ kind: 'add' })}
      />
      {!isConnected && (
        <p className="text-sm text-fg-hint">{t('hostFx.connectFirst')}</p>
      )}
      {routing.error && (
        <p role="alert" className="text-sm text-fg-label">
          {hostFxErrorText(routing.error, t)}
        </p>
      )}
      {routing.data && slots.length === 0 && (
        <div
          className="rounded-xl border border-line bg-panel px-4 py-6 text-sm text-fg-label"
          data-testid="hostfx-empty"
        >
          <p className="font-medium text-fg">{t('hostFx.empty.title')}</p>
          <p className="mt-1 max-w-3xl">{t('hostFx.empty.text')}</p>
        </div>
      )}
      {slots.map((slot) => (
        <SlotChain
          key={slot.slotId}
          slot={slot}
          live={live.data?.slots.find((s) => s.slotId === slot.slotId)}
          effects={catalog?.effects ?? []}
          targeted={slot.slotId === targeted && slots.length > 1}
          canControl={canControl}
          canSetup={canSetup}
          actions={{
            onMeasure: () => setDialog({ kind: 'measure', slot }),
            onReapply: () => setDialog({ kind: 'reapply', slot }),
            onRemove: () => setDialog({ kind: 'remove', slot }),
            onRestorePing: () => restorePing(slot.slotId),
            onTarget: () => setTarget(slot.slotId),
            onBrowse: () => {
              setTarget(slot.slotId)
              onBrowse()
            },
          }}
        />
      ))}
      {dialog?.kind === 'add' && (
        <AddSlotDialog
          slots={slots}
          onClose={() => setDialog(null)}
          onAdded={(slotId) => {
            setTarget(slotId)
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'interface' && (
        <InterfaceDialog
          engine={live.data?.engine}
          canSetup={canSetup}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'measure' && (
        <MeasureLatencyDialog
          slot={dialog.slot}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'reapply' && (
        <ReapplyDialog slot={dialog.slot} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'remove' && (
        <RemoveSlotDialog slot={dialog.slot} onClose={() => setDialog(null)} />
      )}
    </section>
  )
}
