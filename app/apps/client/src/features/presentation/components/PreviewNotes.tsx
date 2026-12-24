import { useTranslation } from 'react-i18next'

interface PreviewNotesProps {
  /** The operator hid the background in their previews */
  backgroundHidden: boolean
  /** The song shows with the operator's own chords (showsOwnChords) */
  ownChords: boolean
}

/**
 * What the preview draws differently from the screen because the operator
 * asked for it, so any other difference is known not to be one. In the
 * preview's corner, over the picture: nothing there means the same picture.
 */
export function PreviewNotes({
  backgroundHidden,
  ownChords,
}: PreviewNotesProps) {
  const { t } = useTranslation('presentation')
  const notes = [
    ownChords && t('livePreview.ownChords'),
    backgroundHidden && t('livePreview.backgroundHidden'),
  ].filter((note) => note !== false)
  if (notes.length === 0) return null

  return (
    <ul
      data-testid="preview-notes"
      className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-wrap gap-1"
    >
      {notes.map((note) => (
        <li
          key={note}
          className="rounded-md border border-line bg-panel px-1.5 py-0.5 text-xs text-fg-label"
        >
          {note}
        </li>
      ))}
    </ul>
  )
}
