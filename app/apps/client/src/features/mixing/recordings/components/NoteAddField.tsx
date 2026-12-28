import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ToolError } from './ToolError'
import { useNoteAdd } from '../hooks/useNoteAdd'

interface NoteAddFieldProps {
  recordingId: string
  /** Where it goes; left out: the current moment of the recording or playback. */
  atMs?: () => number
  /** The track it is about; left out: all tracks. */
  track?: number
  /** What the empty field says; left out: that it goes at this moment. */
  placeholder?: string
  onAdded?: () => void
  testId: string
}

/** "Add a note": typed, then added at the current moment, as the operator's own words. */
export function NoteAddField({
  recordingId,
  atMs,
  track,
  placeholder,
  onAdded,
  testId,
}: NoteAddFieldProps) {
  const { t } = useTranslation('mixing')
  const [text, setText] = useState('')
  const { add, isPending, error } = useNoteAdd()
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const clean = text.trim()
    if (!clean || isPending) return
    const added = await add({
      recordingId,
      text: clean,
      track,
      ...(atMs && { atMs: Math.round(atMs()) }),
    })
    if (!added) return
    setText('')
    onAdded?.()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder ?? t('recordings.notes.addPlaceholder')}
          aria-label={t('recordings.notes.add')}
          data-testid={testId}
          className="h-9 min-w-0 flex-1 rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!text.trim() || isPending}
          className="h-9 max-md:h-11"
        >
          {t('recordings.notes.addButton')}
        </Button>
      </div>
      <ToolError error={error} />
    </form>
  )
}
