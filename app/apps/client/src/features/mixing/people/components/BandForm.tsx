import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { EditorActions } from '../../stage/components/EditorActions'
import { NotesField } from '../../stage/components/NotesField'
import { StageField } from '../../stage/components/StageField'
import type { Band } from '../types'
import {
  type TargetDraft,
  targetDraft,
  targetInput,
} from '../utils/targetInput'

interface BandFormProps {
  /** The band to change; null adds one. */
  band: Band | null
  canEdit: boolean
  onSaved: (band: Band) => void
  onClose: () => void
  onRemove?: () => void
}

const FIELDS = ['genre', 'vocalPlace', 'leadVsBacking'] as const

/** A band's name and the sound it aims for: genre, where the vocals sit, lead over backing, reference recordings. */
export function BandForm({
  band,
  canEdit,
  onSaved,
  onClose,
  onRemove,
}: BandFormProps) {
  const { t } = useTranslation('mixing')
  const save = useMixingToolAction<object, Band>('performers', 'band_set')
  const [name, setName] = useState(band?.name ?? '')
  const [target, setTarget] = useState(() => targetDraft(band?.target))
  const set = (patch: Partial<TargetDraft>) => {
    save.reset()
    setTarget((d) => ({ ...d, ...patch }))
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        ...(band && { id: band.id }),
        name: name.trim(),
        target: targetInput(target),
      },
      { onSuccess: onSaved },
    )
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3"
      data-testid="mixing-band-editor"
    >
      <StageField id="band-name" label={t('people.band.name')}>
        <Input
          id="band-name"
          value={name}
          placeholder={t('people.band.namePlaceholder')}
          disabled={!canEdit}
          onChange={(e) => {
            save.reset()
            setName(e.target.value)
          }}
          className="max-md:h-11"
          data-testid="mixing-band-name"
        />
      </StageField>
      <div className="grid gap-3 sm:grid-cols-3">
        {FIELDS.map((field) => (
          <StageField
            key={field}
            id={`band-${field}`}
            label={t(`people.band.${field}`)}
          >
            <Input
              id={`band-${field}`}
              value={target[field]}
              placeholder={t(`people.band.${field}Placeholder`)}
              disabled={!canEdit}
              onChange={(e) => set({ [field]: e.target.value })}
              className="max-md:h-11"
              data-testid={`mixing-band-${field}`}
            />
          </StageField>
        ))}
      </div>
      <StageField
        id="band-references"
        label={t('people.band.references')}
        hint={t('people.band.referencesHint')}
      >
        <NotesField
          id="band-references"
          value={target.references}
          disabled={!canEdit}
          onChange={(references) => set({ references })}
        />
      </StageField>
      <StageField id="band-notes" label={t('stage.notes')}>
        <NotesField
          id="band-notes"
          value={target.notes}
          disabled={!canEdit}
          onChange={(notes) => set({ notes })}
        />
      </StageField>
      {save.error && (
        <p className="text-sm text-fg" role="alert">
          {save.error.message}
        </p>
      )}
      {save.isSuccess && (
        <p className="text-sm text-fg-label" role="status">
          {t('people.saved')}
        </p>
      )}
      <EditorActions
        canEdit={canEdit}
        canSave={name.trim().length > 0}
        saving={save.isPending}
        onRemove={onRemove}
        onCancel={onClose}
        testId="mixing-band"
      />
    </form>
  )
}
