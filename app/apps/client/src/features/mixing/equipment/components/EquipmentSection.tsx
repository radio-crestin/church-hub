import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { AddMicForm } from './AddMicForm'
import { MicDetail } from './MicDetail'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupCard } from '../../components/setup/SetupCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { SubjectList } from '../../people/components/SubjectList'
import { useEquipmentMics } from '../hooks/useEquipmentMics'
import { type EquipmentMic, MIC_FILTERS, type MicFilter } from '../types'
import { filterMics } from '../utils/filterMics'
import { micMeta } from '../utils/micMeta'

/**
 * Setup › Equipment: the mic library and the mics people added, each with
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
    <div className="flex flex-col gap-3" data-testid="mixing-equipment">
      <SetupCard
        title={t('equipment.title')}
        description={t('equipment.description')}
        actions={
          <Button
            variant="secondary"
            className="h-11 md:h-9"
            disabled={!canSetup}
            onClick={() => setOpen('new')}
            data-testid="mixing-equipment-add"
          >
            {t('equipment.add.button')}
          </Button>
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
      </SetupCard>
      {remove.error && (
        <MixingNotice testId="mixing-equipment-remove-failed">
          {remove.error.message}
        </MixingNotice>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section
          aria-label={t('equipment.list')}
          className={`rounded-xl border border-line bg-panel p-2 lg:w-72 lg:shrink-0 ${open ? 'hidden lg:block' : ''}`}
        >
          <SubjectList
            key={filter}
            rows={shown.map((mic) => ({
              id: mic.id,
              name: mic.name,
              meta: micMeta(mic, t),
            }))}
            selectedId={open}
            onOpen={setOpen}
            searchLabel={t('equipment.search')}
            empty={t(`equipment.empty.${filter}`)}
            testId="mixing-equipment-list"
          />
        </section>
        {open && (
          <div
            className="min-w-0 flex-1"
            role="region"
            aria-label={t('equipment.open')}
          >
            <Button
              variant="ghost"
              className="mb-2 h-11 lg:hidden"
              onClick={close}
            >
              {t('people.back')}
            </Button>
            {open === 'new' ? (
              <AddMicForm onAdded={setOpen} onClose={close} />
            ) : selected ? (
              <MicDetail
                key={selected.id}
                mic={selected}
                canSetup={canSetup}
                onRemove={() => setRemoving(selected)}
              />
            ) : null}
          </div>
        )}
      </div>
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
