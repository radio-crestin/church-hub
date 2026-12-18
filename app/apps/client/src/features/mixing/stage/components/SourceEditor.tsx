import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { ChannelChips } from './ChannelChips'
import { EditorActions } from './EditorActions'
import { NotesField } from './NotesField'
import { StageField } from './StageField'
import { type SourceDraft, useSaveSource } from '../hooks/useSaveSource'
import {
  type LiveInput,
  SOURCE_KINDS,
  type SourceKind,
  type Stage,
  type StageSource,
} from '../types'

interface SourceEditorProps {
  stage: Stage
  /** The source to change; null adds one. */
  source: StageSource | null
  inputs: LiveInput[]
  performers: { id: string; name: string }[]
  canEdit: boolean
  onClose: () => void
  onRemove: (source: StageSource) => void
}

/** What makes the sound on stage: its kind, the channels it is DI'd into, its kit and who plays it. */
export function SourceEditor({
  stage,
  source,
  inputs,
  performers,
  canEdit,
  onClose,
  onRemove,
}: SourceEditorProps) {
  const { t } = useTranslation('mixing')
  const save = useSaveSource(stage)
  const [draft, setDraft] = useState<SourceDraft>(() => ({
    id: source?.id ?? null,
    name: source?.name ?? '',
    kind: source?.kind ?? 'vocalist',
    channels: (source?.inputs ?? []).map((i) => i.channel),
    partOfId: source?.partOfId ?? null,
    playerId:
      stage.performers.find((l) => source && l.sourceIds.includes(source.id))
        ?.performerId ?? null,
    notes: source?.notes ?? '',
  }))
  const set = (patch: Partial<SourceDraft>) =>
    setDraft((d) => ({ ...d, ...patch }))
  const kits = stage.sources.filter(
    (s) => s.kind === 'drum-kit' && s.id !== source?.id,
  )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(draft, { onSuccess: onClose })
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3"
      data-testid="mixing-stage-source-editor"
    >
      <h2 className="text-sm font-semibold text-fg">
        {source ? source.name : t('stage.source.new')}
      </h2>
      <StageField id="stage-source-name" label={t('stage.source.name')}>
        <Input
          id="stage-source-name"
          className="max-md:h-11"
          value={draft.name}
          placeholder={t('stage.source.namePlaceholder')}
          disabled={!canEdit}
          onChange={(e) => set({ name: e.target.value })}
          data-testid="mixing-stage-source-name"
        />
      </StageField>
      <StageField id="stage-source-kind" label={t('stage.source.kind')}>
        <NativeSelect<SourceKind>
          id="stage-source-kind"
          testId="mixing-stage-source-kind"
          value={draft.kind}
          disabled={!canEdit}
          options={SOURCE_KINDS.map((kind) => ({
            value: kind,
            label: t(`stage.kinds.${kind}`),
          }))}
          onChange={(kind) => set({ kind })}
        />
      </StageField>
      {draft.kind === 'drum' && kits.length > 0 && (
        <StageField id="stage-source-kit" label={t('stage.source.kit')}>
          <NativeSelect
            id="stage-source-kit"
            value={draft.partOfId ?? ''}
            disabled={!canEdit}
            options={[
              { value: '', label: t('stage.nothing') },
              ...kits.map((k) => ({ value: k.id, label: k.name })),
            ]}
            onChange={(value) => set({ partOfId: value || null })}
          />
        </StageField>
      )}
      <StageField
        id="stage-source-input"
        label={t('stage.source.inputs')}
        hint={t('stage.source.inputsHint')}
      >
        <ChannelChips
          id="stage-source-input"
          channels={draft.channels}
          inputs={inputs}
          disabled={!canEdit}
          onChange={(channels) => set({ channels })}
        />
      </StageField>
      <StageField
        id="stage-source-player"
        label={
          draft.kind === 'vocalist'
            ? t('stage.source.singer')
            : t('stage.source.player')
        }
      >
        <NativeSelect
          id="stage-source-player"
          value={draft.playerId ?? ''}
          disabled={!canEdit}
          options={[
            { value: '', label: t('stage.nobody') },
            ...performers.map((p) => ({ value: p.id, label: p.name })),
          ]}
          onChange={(value) => set({ playerId: value || null })}
        />
      </StageField>
      <StageField id="stage-source-notes" label={t('stage.notes')}>
        <NotesField
          id="stage-source-notes"
          value={draft.notes}
          disabled={!canEdit}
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
        onRemove={source ? () => onRemove(source) : undefined}
        onCancel={onClose}
        testId="mixing-stage-source"
      />
    </form>
  )
}
