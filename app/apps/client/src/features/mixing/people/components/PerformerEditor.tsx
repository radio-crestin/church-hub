import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EditorPanel } from './EditorPanel'
import { PerformerForm } from './PerformerForm'
import { RemoveConfirm } from './RemoveConfirm'
import { SavedSounds } from './SavedSounds'
import { SubjectNotes } from './SubjectNotes'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBands } from '../hooks/useBands'
import { usePerformer } from '../hooks/usePerformer'
import type { Performer } from '../types'

interface PerformerEditorProps {
  /** null adds a performer. */
  performerId: string | null
  onOpen: (performerId: string) => void
  onClose: () => void
}

/** An open performer: their profile, then their saved sounds and the sound notes about them. */
export function PerformerEditor({
  performerId,
  onOpen,
  onClose,
}: PerformerEditorProps) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const performer = usePerformer(performerId)
  const bands = useBands().data ?? []
  const [confirming, setConfirming] = useState(false)
  const remove = useMixingToolAction<{ performerId: string; confirm: true }>(
    'performers',
    'performer_remove',
  )
  const data = performer.data
  if (performerId && !data)
    return (
      <p className="text-sm text-fg-hint">
        {performer.isError ? performer.error.message : t('people.loading')}
      </p>
    )
  const mics = data?.rooms[0]?.mics ?? []
  const where = mics.map((m) =>
    m.channel ? t('people.onMic', { mic: m.name, n: m.channel }) : m.name,
  )

  return (
    <div className="flex flex-col gap-3">
      <EditorPanel>
        <div className="mb-4">
          <h3 className="text-base font-semibold text-fg">
            {data?.name ?? t('people.new')}
          </h3>
          {data && (
            <p className="text-xs text-fg-hint">
              {[
                t(`people.roles.${data.role}`),
                ...data.bands.map((b) => b.name),
                ...where,
              ].join(' · ')}
            </p>
          )}
        </div>
        <PerformerForm
          key={performerId ?? 'new'}
          performer={data ?? null}
          canEdit={canSetup}
          onSaved={(saved: Performer) => onOpen(saved.id)}
          onClose={onClose}
          onRemove={data ? () => setConfirming(true) : undefined}
        />
        {remove.error && (
          <p className="pt-2 text-sm text-fg" role="alert">
            {remove.error.message}
          </p>
        )}
      </EditorPanel>
      {data && (
        <>
          <EditorPanel>
            <SavedSounds
              performer={data}
              bands={bands.filter((b) => data.bandIds.includes(b.id))}
            />
          </EditorPanel>
          <EditorPanel>
            <SubjectNotes
              subject={{ performerId: data.id }}
              name={data.name}
              testId="mixing-people-notes"
            />
          </EditorPanel>
          <RemoveConfirm
            name={confirming ? data.name : null}
            message={t('people.removePerformer')}
            removing={remove.isPending}
            onCancel={() => setConfirming(false)}
            onConfirm={() =>
              remove.mutate(
                { performerId: data.id, confirm: true },
                {
                  onSuccess: onClose,
                  onSettled: () => setConfirming(false),
                },
              )
            }
            testId="mixing-people-remove-confirm"
          />
        </>
      )}
    </div>
  )
}
