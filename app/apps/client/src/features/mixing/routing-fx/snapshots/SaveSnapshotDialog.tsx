import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { ConfirmModal } from '~/ui/modal'
import type { ConsoleSnapshotSlot } from './types'

interface SaveSnapshotDialogProps {
  /** The slot to save into; null: closed. */
  slot: number | null
  slots: ConsoleSnapshotSlot[]
  /** Saving from a row: that slot only. From the header: any. */
  fixed: boolean
  onSave: (slot: number, name: string) => void
  onCancel: () => void
}

const FIELD =
  'h-9 w-full rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base'

/** Saves the live mix into a slot, under a name; says so when it replaces a saved one. */
export function SaveSnapshotDialog({
  slot,
  slots,
  fixed,
  onSave,
  onCancel,
}: SaveSnapshotDialogProps) {
  const { t } = useTranslation('mixing')
  const [chosen, setChosen] = useState(slot ?? 1)
  const [name, setName] = useState('')
  const held = slots.find((s) => s.slot === chosen)?.name ?? ''

  useEffectOnChange(() => {
    if (slot === null) return
    setChosen(slot)
    setName(slots.find((s) => s.slot === slot)?.name ?? '')
  }, [slot, slots])

  return (
    <ConfirmModal
      isOpen={slot !== null}
      title={t('routingFx.snapshots.saveTitle')}
      message={
        held
          ? t('routingFx.snapshots.saveReplaces', { slot: chosen, name: held })
          : t('routingFx.snapshots.saveMessage', { slot: chosen })
      }
      confirmLabel={t('routingFx.snapshots.save')}
      onConfirm={() => name.trim() && onSave(chosen, name.trim())}
      onCancel={onCancel}
      variant={held ? 'danger' : 'default'}
      isLoading={!name.trim()}
      testId="mixing-console-snapshot-save-dialog"
    >
      <div className="flex flex-col gap-3">
        {!fixed && (
          <label className="flex flex-col gap-1 text-sm text-fg-label">
            {t('routingFx.snapshots.slotLabel')}
            <select
              value={chosen}
              onChange={(event) => {
                const next = Number(event.target.value)
                setChosen(next)
                setName(slots.find((s) => s.slot === next)?.name ?? '')
              }}
              data-testid="mixing-console-snapshot-save-slot"
              className={FIELD}
            >
              {slots.map((s) => (
                <option key={s.slot} value={s.slot}>
                  {s.name
                    ? `${s.slot} · ${s.name}`
                    : t('routingFx.snapshots.emptySlot', { slot: s.slot })}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm text-fg-label">
          {t('routingFx.snapshots.nameLabel')}
          <input
            value={name}
            maxLength={31}
            onChange={(event) => setName(event.target.value)}
            data-testid="mixing-console-snapshot-save-name"
            className={FIELD}
          />
        </label>
      </div>
    </ConfirmModal>
  )
}
