import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalUsers } from '~/features/users/hooks'
import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { MonitorFields } from './MonitorFields'
import { VoiceFields } from './VoiceFields'
import { EditorActions } from '../../stage/components/EditorActions'
import { NotesField } from '../../stage/components/NotesField'
import { StageField } from '../../stage/components/StageField'
import { useSavePerformer } from '../hooks/useSavePerformer'
import { PERFORMER_ROLES, type Performer } from '../types'
import { enumOptions } from '../utils/enumOptions'
import { type PerformerDraft, performerDraft } from '../utils/performerDraft'

interface PerformerFormProps {
  /** The performer to change; null adds one. */
  performer: Performer | null
  canEdit: boolean
  onSaved: (performer: Performer) => void
  onClose: () => void
  onRemove?: () => void
}

/** A performer's profile: name, role, the Church Hub user they are, voice, monitor and notes. */
export function PerformerForm({
  performer,
  canEdit,
  onSaved,
  onClose,
  onRemove,
}: PerformerFormProps) {
  const { t } = useTranslation('mixing')
  const users = useLocalUsers().data ?? []
  const save = useSavePerformer()
  const [draft, setDraft] = useState(() => performerDraft(performer))
  const set = (patch: Partial<PerformerDraft>) => {
    save.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.save(draft, onSaved)
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4"
      data-testid="mixing-people-editor"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <StageField id="people-name" label={t('people.name')}>
          <Input
            id="people-name"
            value={draft.name}
            placeholder={t('people.namePlaceholder')}
            disabled={!canEdit}
            onChange={(e) => set({ name: e.target.value })}
            className="max-md:h-11"
            data-testid="mixing-people-name"
          />
        </StageField>
        <StageField id="people-role" label={t('people.role')}>
          <NativeSelect
            id="people-role"
            testId="mixing-people-role"
            value={draft.role}
            disabled={!canEdit}
            options={enumOptions(PERFORMER_ROLES, (r) =>
              t(`people.roles.${r}`),
            )}
            onChange={(role) => set({ role })}
          />
        </StageField>
        <StageField
          id="people-user"
          label={t('people.user')}
          hint={t('people.userHint')}
        >
          <NativeSelect
            id="people-user"
            testId="mixing-people-user"
            value={draft.userId === null ? '' : String(draft.userId)}
            disabled={!canEdit}
            options={[
              { value: '', label: t('people.noUser') },
              ...users.map((u) => ({ value: String(u.id), label: u.name })),
            ]}
            onChange={(id) => set({ userId: id ? Number(id) : null })}
          />
        </StageField>
      </div>
      <VoiceFields
        value={draft.voice}
        disabled={!canEdit}
        onChange={(patch) => set({ voice: { ...draft.voice, ...patch } })}
      />
      <MonitorFields
        value={draft.monitor}
        disabled={!canEdit}
        onChange={(patch) => set({ monitor: { ...draft.monitor, ...patch } })}
      />
      <StageField id="people-notes" label={t('stage.notes')}>
        <NotesField
          id="people-notes"
          value={draft.notes}
          disabled={!canEdit}
          placeholder={t('people.notesPlaceholder')}
          onChange={(notes) => set({ notes })}
        />
      </StageField>
      {save.error && (
        <p className="text-sm text-fg" role="alert">
          {save.error.message}
        </p>
      )}
      {save.isSuccess && (
        <p
          className="text-sm text-fg-label"
          role="status"
          data-testid="mixing-people-saved"
        >
          {t('people.saved')}
        </p>
      )}
      <EditorActions
        canEdit={canEdit}
        canSave={draft.name.trim().length > 0}
        saving={save.isPending}
        onRemove={onRemove}
        onCancel={onClose}
        testId="mixing-people"
      />
    </form>
  )
}
