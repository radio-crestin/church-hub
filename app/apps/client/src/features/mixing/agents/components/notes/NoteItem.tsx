import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type { SoundNote } from '../../noteTypes'
import { formatMoment } from '../../utils/formatMoment'
import { noteMeta } from '../../utils/noteMeta'
import { InlineTextForm } from '../InlineTextForm'

interface NoteItemProps {
  note: SoundNote
  canEdit: boolean
}

/** One sound note in the Detail pane: what it says, why, who and when, with Edit and Delete. */
export function NoteItem({ note, canEdit }: NoteItemProps) {
  const { t, i18n } = useTranslation('mixing')
  const update = useMixingToolAction<{ noteId: string; text: string }>(
    'notes',
    'sound_note_update',
  )
  const remove = useMixingToolAction<{ noteId: string }>(
    'notes',
    'sound_note_delete',
  )
  const [isEditing, setIsEditing] = useState(false)
  const testId = `mixing-note-${note.id}`

  if (isEditing) {
    return (
      <li data-testid={testId} className="py-2">
        <InlineTextForm
          label={t('agents.notes.text')}
          initial={note.text}
          submitLabel={t('agents.notes.save')}
          onSubmit={async (text) => {
            await update.mutateAsync({ noteId: note.id, text })
            setIsEditing(false)
          }}
          onCancel={() => setIsEditing(false)}
          autoFocus
          testId={`${testId}-editor`}
        />
      </li>
    )
  }

  return (
    <li data-testid={testId} className="flex items-start gap-1 py-2">
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-sm text-fg">
          {note.text}
        </p>
        {note.why && (
          <p className="mt-0.5 text-xs text-fg-label">
            {t('agents.notes.why', { why: note.why })}
          </p>
        )}
        <p className="mt-0.5 text-xs text-fg-hint">
          <span className="tabular-nums">
            {formatMoment(note.at, i18n.language)}
          </span>
          {` · ${noteMeta(note, t)}`}
        </p>
      </div>
      {canEdit && (
        <div className="-my-1 flex shrink-0">
          <HeaderIconButton
            label={t('agents.notes.edit')}
            onClick={() => setIsEditing(true)}
            data-testid={`${testId}-edit`}
          >
            <Pencil aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
          <HeaderIconButton
            label={t('agents.notes.delete')}
            disabled={remove.isPending}
            onClick={() => remove.mutate({ noteId: note.id })}
            data-testid={`${testId}-delete`}
          >
            <Trash2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
      )}
    </li>
  )
}
