import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ToolError } from './ToolError'
import { useRecordingAction } from '../hooks/useRecordingAction'

interface NoteAddFieldProps {
  recordingId: string
  /** Where it goes; left out: the current moment of the recording or playback. */
  atMs?: () => number
  testId: string
}

/** "Add a note": typed, then added at the current moment, as the operator's own words. */
export function NoteAddField({ recordingId, atMs, testId }: NoteAddFieldProps) {
  const { t } = useTranslation('mixing')
  const [text, setText] = useState('')
  const add = useRecordingAction<object>('recording_note_add')
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const clean = text.trim()
    if (!clean) return
    add.mutate(
      {
        recordingId,
        text: clean,
        by: 'user',
        ...(atMs && { atMs: Math.round(atMs()) }),
      },
      { onSuccess: () => setText('') },
    )
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('recordings.notes.addPlaceholder')}
          aria-label={t('recordings.notes.add')}
          data-testid={testId}
          className="h-9 min-w-0 flex-1 rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!text.trim() || add.isPending}
          className="h-9 max-md:h-11"
        >
          {t('recordings.notes.addButton')}
        </Button>
      </div>
      <ToolError error={add.error} />
    </form>
  )
}
