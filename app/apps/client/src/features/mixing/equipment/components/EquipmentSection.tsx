import { AudioLines } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { AddMicForm } from './AddMicForm'
import { MicDetail } from './MicDetail'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupAddButton } from '../../components/setup/SetupAddButton'
import { SetupToolbar } from '../../components/setup/SetupToolbar'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { SubjectColumns } from '../../people/components/SubjectColumns'
import { useEquipmentMics } from '../hooks/useEquipmentMics'
import { type EquipmentMic, MIC_FILTERS, type MicFilter } from '../types'
import { filterMics } from '../utils/filterMics'
import { micMeta } from '../utils/micMeta'

/**
 * Settings › Mixing › Equipment: the mic library and the mics people added, each with
 * its response chart, pickup pattern, the EQ that evens it out and where
 * its values come from; a measurement mic's calibration is imported here.
 */
export function EquipmentSection() {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const mics = useEquipmentMics()
  const [filter, setFilter] = useState<MicFilter>('all')
  /** The open mic's id, 'new' for the add form, null for none. */
  const [open, setOpen] = useState<string | null>(null)
  const [removing, setRemoving] = useState<EquipmentMic | null>(null)
  const remove = useMixingToolAction<{ id: string }>(
    'equipment',
    'equipment_remove_profile',
  )

  if (mics.isError) return <MixingNotice>{t('equipment.failed')}</MixingNotice>
  if (!mics.data)
    return <p className="text-sm text-fg-hint">{t('equipment.loading')}</p>

  const shown = filterMics(mics.data, filter)
  const selected = mics.data.find((m) => m.id === open)
  const close = () => setOpen(null)

  return (
    <div
      className="flex flex-1 flex-col gap-3"
      data-fills-page
      data-testid="mixing-equipment"
    >
      <SetupToolbar
        actions={
          <SetupAddButton
            disabled={!canSetup}
            onClick={() => setOpen('new')}
            testId="mixing-equipment-add"
          >
            {t('equipment.add.button')}
          </SetupAddButton>
        }
      >
        <SegmentedTabs
          label={t('equipment.filters.label')}
          options={MIC_FILTERS}
          value={filter}
          onChange={setFilter}
          optionLabel={(f) => t(`equipment.filters.${f}`)}
          testId="mixing-equipment-filter"
        />
      </SetupToolbar>
      {remove.error && (
        <MixingNotice testId="mixing-equipment-remove-failed">
          {remove.error.message}
        </MixingNotice>
      )}
      <SubjectColumns
        listKey={filter}
        label={t('equipment.list')}
        editorLabel={t('equipment.open')}
        icon={AudioLines}
        rows={shown.map((mic) => ({
          id: mic.id,
          name: mic.name,
          meta: micMeta(mic, t),
        }))}
        selectedId={open}
        onOpen={setOpen}
        onBack={close}
        searchLabel={t('equipment.search')}
        empty={t(`equipment.empty.${filter}`)}
        testId="mixing-equipment-list"
        editor={
          open === 'new' ? (
            <AddMicForm onAdded={setOpen} onClose={close} />
          ) : (
            selected && (
              <MicDetail
                key={selected.id}
                mic={selected}
                canSetup={canSetup}
                onRemove={() => setRemoving(selected)}
              />
            )
          )
        }
      />
      <ConfirmModal
        isOpen={removing !== null}
        title={t('people.removeTitle', { name: removing?.name ?? '' })}
        message={t('equipment.removeMessage')}
        confirmLabel={t('stage.remove')}
        variant="danger"
        isLoading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          remove.mutate(
            { id: removing.id },
            { onSuccess: close, onSettled: () => setRemoving(null) },
          )
        }
        testId="mixing-equipment-remove-confirm"
      />
    </div>
  )
}
