import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddSlotDialog } from './AddSlotDialog'
import { MeasureLatencyDialog } from './MeasureLatencyDialog'
import { ReapplyDialog } from './ReapplyDialog'
import { RemoveSlotDialog } from './RemoveSlotDialog'
import { SlotChain } from './SlotChain'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import type { StripTarget } from '../../types'
import { useHostFxEffects } from '../hooks/useHostFxEffects'
import { useHostFxLive } from '../hooks/useHostFxLive'
import { useHostFxRouting } from '../hooks/useHostFxRouting'
import { useRestorePing } from '../hooks/useRestorePing'
import type { SlotRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'
import { slotIsOnStrip } from '../utils/slotIsOnStrip'

type Dialog = { kind: 'measure' | 'reapply' | 'remove'; slot: SlotRouting }

interface HostFxSlotsProps {
  /** Only what changes this strip's sound; without it, every slot. */
  strip?: StripTarget
  /** "Add" was pressed: the new slot's window is open. */
  isAdding: boolean
  onAddingDone: () => void
}

/**
 * The effects this computer runs on the console's USB audio, each slot as a
 * device chain, with what sets it up. Its meters stream only while it is on
 * screen.
 */
export function HostFxSlots({
  strip,
  isAdding,
  onAddingDone,
}: HostFxSlotsProps) {
  const { t } = useTranslation('mixing')
  const { canControl, canSetup } = useMixingConsole()
  const routing = useHostFxRouting(true)
  const live = useHostFxLive(true)
  const { data: catalog } = useHostFxEffects()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const restorePing = useRestorePing()
  const all = routing.data?.slots ?? []
  const slots = strip
    ? all.filter((slot) => slotIsOnStrip(slot.request, strip))
    : all
  useMeterWatch(
    ['hostfx'],
    null,
    slots.some((s) => s.chain.length > 0),
  )
  const close = () => setDialog(null)

  return (
    <>
      {routing.error && !strip && (
        <p role="alert" className="text-sm text-fg-label">
          {hostFxErrorText(routing.error, t)}
        </p>
      )}
      {slots.map((slot) => (
        <SlotChain
          key={slot.slotId}
          slot={slot}
          live={live.data?.slots.find((s) => s.slotId === slot.slotId)}
          effects={catalog?.effects ?? []}
          canControl={canControl}
          canSetup={canSetup}
          actions={{
            onMeasure: () => setDialog({ kind: 'measure', slot }),
            onReapply: () => setDialog({ kind: 'reapply', slot }),
            onRemove: () => setDialog({ kind: 'remove', slot }),
            onRestorePing: () => restorePing(slot.slotId),
          }}
        />
      ))}
      {isAdding && (
        <AddSlotDialog
          slots={all}
          strip={strip}
          onClose={onAddingDone}
          onAdded={onAddingDone}
        />
      )}
      {dialog?.kind === 'measure' && (
        <MeasureLatencyDialog slot={dialog.slot} onClose={close} />
      )}
      {dialog?.kind === 'reapply' && (
        <ReapplyDialog slot={dialog.slot} onClose={close} />
      )}
      {dialog?.kind === 'remove' && (
        <RemoveSlotDialog slot={dialog.slot} onClose={close} />
      )}
    </>
  )
}
