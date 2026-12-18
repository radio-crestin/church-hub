import { Bold, Italic, Music, Underline } from 'lucide-react'
import type { MouseEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { SongTextMark } from '../../utils/songTextMarks'

const MARK_ICONS = [
  ['bold', Bold],
  ['italic', Italic],
  ['underline', Underline],
] as const

interface SongTextToolbarProps {
  /** Which marks the selection already has; null while chords are shown. */
  pressed: Record<SongTextMark, boolean> | null
  onMark: (mark: SongTextMark) => void
  chordsOn: boolean
  onChordsChange: (on: boolean) => void
}

/**
 * Bold, italic and underline for the selection (or the word at the caret),
 * and the button that shows the chords over the words. The buttons never take
 * the focus, so the text keeps its selection and the phone keeps its
 * keyboard up.
 */
export function SongTextToolbar({
  pressed,
  onMark,
  chordsOn,
  onChordsChange,
}: SongTextToolbarProps) {
  const { t } = useTranslation('songs')

  return (
    <div
      role="toolbar"
      aria-label={t('textEditor.toolbar')}
      data-testid="song-text-toolbar"
      className="flex items-center gap-1 rounded-xl border border-line bg-panel p-1"
    >
      {pressed ? (
        MARK_ICONS.map(([mark, Icon]) => (
          <button
            key={mark}
            type="button"
            data-testid={`song-text-${mark}`}
            onPointerDown={keepFocus}
            onMouseDown={keepFocus}
            onClick={() => onMark(mark)}
            aria-pressed={pressed[mark]}
            aria-label={t(`stageEditor.style.${mark}`)}
            title={t(`stageEditor.style.${mark}`)}
            className={`flex size-11 items-center justify-center rounded-lg transition-colors md:size-9 ${
              pressed[mark]
                ? 'bg-selected text-fg'
                : 'text-fg-label hover:bg-hover hover:text-fg'
            }`}
          >
            <Icon size={18} />
          </button>
        ))
      ) : (
        <p className="min-w-0 flex-1 px-2 text-xs text-fg-label">
          {t('textEditor.chordsHint')}
        </p>
      )}
      <button
        type="button"
        data-testid="song-text-chords-toggle"
        onPointerDown={keepFocus}
        onMouseDown={keepFocus}
        onClick={() => onChordsChange(!chordsOn)}
        aria-pressed={chordsOn}
        className={`ml-auto inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors md:h-9 ${
          chordsOn
            ? 'bg-selected text-fg'
            : 'text-fg-label hover:bg-hover hover:text-fg'
        }`}
      >
        <Music size={16} className={chordsOn ? 'text-key' : undefined} />
        {t('songEditor.chords.title')}
      </button>
    </div>
  )
}

/** Keeps the textarea focused (and its selection) when a button is pressed. */
function keepFocus(event: PointerEvent | MouseEvent) {
  event.preventDefault()
}
