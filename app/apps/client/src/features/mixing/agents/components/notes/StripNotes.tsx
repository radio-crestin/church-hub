import { useTranslation } from 'react-i18next'

import { NoteItem } from './NoteItem'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import { useStripNotes } from '../../hooks/useStripNotes'
import type { NoteKind } from '../../noteTypes'
import { InlineTextForm } from '../InlineTextForm'

interface StripNotesProps {
  /** The strip's key (`channel:3`). */
  stripKey: string
  name: string
}

/** In the Detail pane: the strip's sound notes, newest first, and a field to add one (how it sounds, in the person's words). */
export function StripNotes({ stripKey, name }: StripNotesProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const notes = useStripNotes(stripKey)
  const add = useMixingToolAction<{
    strip: string
    kind: NoteKind
    text: string
  }>('notes', 'sound_note_add')

  return (
    <section data-testid="mixing-notes-strip" className="flex flex-col gap-1">
      <h3 className="text-sm font-medium text-fg">
        {t('agents.notes.title')}
        {notes.length > 0 && (
          <span className="ml-1.5 text-xs font-normal tabular-nums text-fg-hint">
            {notes.length}
          </span>
        )}
      </h3>
      {canControl && (
        <InlineTextForm
          label={t('agents.notes.addLabel', { name })}
          placeholder={t('agents.notes.addPlaceholder')}
          submitLabel={t('agents.notes.add')}
          onSubmit={(text) =>
            add.mutateAsync({ strip: stripKey, kind: 'heard', text })
          }
          testId="mixing-note-add"
        />
      )}
      {add.error && (
        <p role="alert" className="text-sm text-fg">
          {add.error.message}
        </p>
      )}
      {notes.length === 0 ? (
        <p className="text-xs text-fg-hint">{t('agents.notes.empty')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} canEdit={canControl} />
          ))}
        </ul>
      )}
    </section>
  )
}
