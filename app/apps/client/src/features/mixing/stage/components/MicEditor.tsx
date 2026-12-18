import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { EditorActions } from './EditorActions'
import { InputPicker } from './InputPicker'
import { NotesField } from './NotesField'
import { StageField } from './StageField'
import { type MicDraft, useSaveMic } from '../hooks/useSaveMic'
import type { LibraryMic, LiveInput, Stage, StageMic } from '../types'

interface MicEditorProps {
  stage: Stage
  /** The mic to change; null adds one. */
  mic: StageMic | null
  inputs: LiveInput[]
  library: LibraryMic[]
  performers: { id: string; name: string }[]
  canEdit: boolean
  onClose: () => void
  onRemove: (mic: StageMic) => void
}

/** A mic on the stage: its name, model, the input it is plugged into, what it points at and who sings into it. */
export function MicEditor({
  stage,
  mic,
  inputs,
  library,
  performers,
  canEdit,
  onClose,
  onRemove,
}: MicEditorProps) {
  const { t } = useTranslation('mixing')
  const save = useSaveMic(stage)
  const [draft, setDraft] = useState<MicDraft>(() => ({
    id: mic?.id ?? null,
    name: mic?.name ?? '',
    profileId: mic?.profileId ?? null,
    channel: mic?.input?.channel ?? null,
    sourceId: mic?.sourceId ?? null,
    singerId:
      stage.performers.find((l) => mic && l.micIds.includes(mic.id))
        ?.performerId ?? null,
    notes: mic?.notes ?? '',
  }))
  const set = (patch: Partial<MicDraft>) =>
    setDraft((d) => ({ ...d, ...patch }))
  const profile = library.find((m) => m.id === draft.profileId)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(draft, { onSuccess: onClose })
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3"
      data-testid="mixing-stage-mic-editor"
    >
      <h2 className="text-sm font-semibold text-fg">
        {mic ? mic.name : t('stage.mic.new')}
      </h2>
      <StageField id="stage-mic-name" label={t('stage.mic.name')}>
        <Input
          id="stage-mic-name"
          className="max-md:h-11"
          value={draft.name}
          placeholder={t('stage.mic.namePlaceholder')}
          disabled={!canEdit}
          onChange={(e) => set({ name: e.target.value })}
          data-testid="mixing-stage-mic-name"
        />
      </StageField>
      <StageField
        id="stage-mic-model"
        label={t('stage.mic.model')}
        hint={
          profile
            ? [
                profile.micType && t(`stage.micTypes.${profile.micType}`),
                profile.patterns[0],
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
      >
        <NativeSelect
          id="stage-mic-model"
          testId="mixing-stage-mic-model"
          value={draft.profileId ?? ''}
          disabled={!canEdit}
          options={[
            { value: '', label: t('stage.mic.noModel') },
            ...library.map((m) => ({ value: m.id, label: m.name })),
          ]}
          onChange={(value) => set({ profileId: value || null })}
        />
      </StageField>
      <StageField id="stage-mic-input" label={t('stage.mic.input')}>
        <InputPicker
          id="stage-mic-input"
          testId="mixing-stage-mic-input"
          value={draft.channel}
          inputs={inputs}
          disabled={!canEdit}
          onChange={(channel) => set({ channel })}
        />
      </StageField>
      <StageField id="stage-mic-source" label={t('stage.mic.source')}>
        <NativeSelect
          id="stage-mic-source"
          value={draft.sourceId ?? ''}
          disabled={!canEdit}
          options={[
            { value: '', label: t('stage.nothing') },
            ...stage.sources.map((s) => ({ value: s.id, label: s.name })),
          ]}
          onChange={(value) => set({ sourceId: value || null })}
        />
      </StageField>
      <StageField
        id="stage-mic-singer"
        label={t('stage.mic.singer')}
        hint={t('stage.mic.singerHint')}
      >
        <NativeSelect
          id="stage-mic-singer"
          testId="mixing-stage-mic-singer"
          value={draft.singerId ?? ''}
          disabled={!canEdit}
          options={[
            { value: '', label: t('stage.nobody') },
            ...performers.map((p) => ({ value: p.id, label: p.name })),
          ]}
          onChange={(value) => set({ singerId: value || null })}
        />
      </StageField>
      <StageField id="stage-mic-notes" label={t('stage.notes')}>
        <NotesField
          id="stage-mic-notes"
          value={draft.notes}
          disabled={!canEdit}
          placeholder={t('stage.mic.notesPlaceholder')}
          onChange={(notes) => set({ notes })}
        />
      </StageField>
      {save.error && (
        <p className="text-sm text-fg" role="alert">
          {save.error.message}
        </p>
      )}
      <EditorActions
        canEdit={canEdit}
        canSave={draft.name.trim().length > 0}
        saving={save.isPending}
        onRemove={mic ? () => onRemove(mic) : undefined}
        onCancel={onClose}
        testId="mixing-stage-mic"
      />
    </form>
  )
}
