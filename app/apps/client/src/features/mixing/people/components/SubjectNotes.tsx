import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
import { InlineTextForm } from '../../agents/components/InlineTextForm'
import { NoteItem } from '../../agents/components/notes/NoteItem'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { NoteKind } from '../../agents/noteTypes'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSubjectNotes } from '../hooks/useSubjectNotes'
import type { NoteSubject } from '../types'

const KINDS: NoteKind[] = ['heard', 'wanted', 'changed']

interface SubjectNotesProps {
  subject: NoteSubject
  /** Who or what it is about, for the field's label. */
  name: string
  testId: string
}

/** The sound notes about a performer or a band, newest first, and a line to add one (heard, wanted or changed). */
export function SubjectNotes({ subject, name, testId }: SubjectNotesProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const notes = useSubjectNotes(subject)
  const [kind, setKind] = useState<NoteKind>('heard')
  const add = useMixingToolAction<
    NoteSubject & { kind: NoteKind; text: string }
  >('notes', 'sound_note_add')

  return (
    <section data-testid={testId} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-fg">
        {t('agents.notes.title')}
        {notes.length > 0 && (
          <span className="ml-1.5 text-xs font-normal tabular-nums text-fg-hint">
            {notes.length}
          </span>
        )}
      </h3>
      {canControl ? (
        <InlineTextForm
          label={t('agents.notes.addLabel', { name })}
          placeholder={t('agents.notes.addPlaceholder')}
          submitLabel={t('agents.notes.add')}
          before={
            <div className="w-32 shrink-0">
              <label htmlFor={`${testId}-kind`} className="sr-only">
                {t('people.noteKind')}
              </label>
              <NativeSelect
                id={`${testId}-kind`}
                testId={`${testId}-kind`}
                value={kind}
                options={KINDS.map((k) => ({
                  value: k,
                  label: t(`agents.notes.kinds.${k}`),
                }))}
                onChange={setKind}
              />
            </div>
          }
          onSubmit={(text) => add.mutateAsync({ ...subject, kind, text })}
          testId={`${testId}-add`}
        />
      ) : (
        <p className="text-xs text-fg-hint">{t('people.notesLocked')}</p>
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
