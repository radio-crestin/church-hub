import { Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LetterChoice } from './LetterChoice'
import { COMMON_CHORDS } from '../../utils/commonChords'
import {
  deLocalizeChordName,
  localizeChordName,
} from '../../utils/localizeChordName'

interface ChordPickerProps {
  /** The word the chord goes on, named in the picker's title. */
  word: string
  current: string | null
  /** The song's own chords, offered first. */
  songChords: string[]
  /** A chord, or null to take the word's chord off. */
  onPick: (chord: string | null) => void
  /** The letter of the word its chord starts on, offered once it has one. */
  letters?: {
    word: string
    /** Its offset in the word */
    at: number
    onPick: (at: number) => void
  }
  onClose: () => void
}

/**
 * The chord list for one word: big enough to hit with a thumb, the song's own
 * chords on top. The filter takes focus only with a mouse, so a tap on a word
 * never pops the phone's keyboard over the list.
 */
export function ChordPicker({
  word,
  current,
  songChords,
  onPick,
  onClose,
  letters,
}: ChordPickerProps) {
  const { t, i18n } = useTranslation('songs')
  const language = i18n.language?.split('-')[0] || 'en'
  const [filter, setFilter] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const [autoFocus] = useState(
    () => window.matchMedia('(pointer: fine)').matches,
  )

  // Opened low on the screen, the list would run under the toolbar: the
  // word moves to the top, with the list right under it.
  // The word and its list in sight, under the header and above the toolbar;
  // after the frame, so a picker just closed above has stopped moving the page.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const root = rootRef.current
      if (!root) return
      const word = root.parentElement?.parentElement?.querySelector(
        '[data-selected-word]',
      )
      const top = (word ?? root).getBoundingClientRect().top
      const bottom = root.getBoundingClientRect().bottom
      if (top >= 64 && bottom <= window.innerHeight - 140) return
      ;(word ?? root).scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const matching = useMemo(() => {
    const lower = filter.trim().toLowerCase()
    const all = [
      ...songChords,
      ...COMMON_CHORDS.filter((c) => !songChords.includes(c)),
    ]
    return lower
      ? all.filter(
          (c) =>
            c.toLowerCase().includes(lower) ||
            localizeChordName(c, language).toLowerCase().includes(lower),
        )
      : all
  }, [filter, songChords, language])
  const ownCount = filter.trim() ? 0 : songChords.length
  const custom = deLocalizeChordName(filter.trim(), language)

  const chordButton = (chord: string) => (
    <button
      key={chord}
      type="button"
      onClick={() => onPick(chord)}
      aria-pressed={chord === current}
      data-testid="slide-chord-option"
      className={`min-h-11 rounded-md px-1 text-sm font-semibold transition-colors sm:min-h-8 ${
        chord === current
          ? 'bg-panel text-key ring-2 ring-inset ring-key'
          : 'text-fg hover:bg-hover'
      }`}
    >
      {localizeChordName(chord, language)}
    </button>
  )

  return (
    <div
      ref={rootRef}
      data-testid="slide-chord-picker"
      className="rounded-lg border border-line bg-field p-2"
    >
      <div className="mb-2 flex items-center gap-2">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              const chord = matching[0] ?? custom
              if (chord) onPick(chord)
            }
            if (e.key === 'Escape') {
              e.stopPropagation()
              onClose()
            }
          }}
          placeholder={t('chords.chordFor', { word })}
          aria-label={t('chords.chordFor', { word })}
          data-testid="slide-chord-filter"
          autoFocus={autoFocus}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-panel px-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-focus sm:min-h-8 sm:text-sm"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common:buttons.close')}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-fg-label hover:bg-hover sm:size-8"
        >
          <X size={16} />
        </button>
      </div>

      {ownCount > 0 && (
        <>
          <p className="mb-1 px-1 text-xs text-fg-hint">
            {t('chords.inThisSong')}
          </p>
          <div className="mb-2 grid grid-cols-5 gap-1 sm:grid-cols-10">
            {matching.slice(0, ownCount).map(chordButton)}
          </div>
        </>
      )}
      {ownCount > 0 && (
        <p className="mb-1 px-1 text-xs text-fg-hint">
          {t('chords.allChords')}
        </p>
      )}
      <div className="grid max-h-48 grid-cols-5 gap-1 overflow-y-auto overscroll-contain sm:max-h-36 sm:grid-cols-10">
        {matching.slice(ownCount).map(chordButton)}
      </div>
      {filter.trim() && matching.length === 0 && (
        <button
          type="button"
          onClick={() => onPick(custom)}
          className="mt-1 min-h-11 w-full rounded-md bg-panel px-2 text-sm font-medium text-fg hover:bg-hover sm:min-h-8"
        >
          {t('chords.useCustom', { chord: filter.trim() })}
        </button>
      )}
      {current && letters && (
        <LetterChoice
          word={letters.word}
          at={letters.at}
          onPick={letters.onPick}
        />
      )}
      {current && (
        <button
          type="button"
          onClick={() => onPick(null)}
          data-testid="slide-chord-remove"
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md text-sm font-medium text-danger hover:bg-hover sm:min-h-8"
        >
          <Trash2 size={14} />
          {t('chords.removeChord')}
        </button>
      )}
    </div>
  )
}
