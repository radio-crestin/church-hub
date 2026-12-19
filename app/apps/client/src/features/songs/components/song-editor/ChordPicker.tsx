import { Plus, Trash2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LetterChoice } from './LetterChoice'
import { PickerDialog } from './PickerDialog'
import { COMMON_CHORDS } from '../../utils/commonChords'
import {
  deLocalizeChordName,
  localizeChordName,
} from '../../utils/localizeChordName'
import { typedChordName } from '../../utils/typedChordName'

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
 * The chord list for one word, in a modal (PickerDialog) with its search
 * field focused, so a chord can be typed at once: the song's own chords on
 * top, then the common ones, each big enough to hit with a thumb. Any chord
 * typed that is not in the lists ("Asus", "C/E") is offered first, to create
 * it.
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
  const searchRef = useRef<HTMLInputElement>(null)

  // Still in the tap that opened the picker (just shown by PickerDialog), so a
  // phone brings its keyboard up for the search.
  useLayoutEffect(() => {
    searchRef.current?.focus()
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
  const typed = typedChordName(filter, language)
  // A typed chord not listed yet; text that is no chord only when nothing
  // matches it.
  const custom =
    typed ??
    (matching.length === 0 ? deLocalizeChordName(filter.trim(), language) : '')
  const create = custom && !matching.includes(custom) ? custom : null

  const chordButton = (chord: string) => (
    <button
      key={chord}
      type="button"
      onClick={() => onPick(chord)}
      aria-pressed={chord === current}
      data-testid="slide-chord-option"
      className={`min-h-11 rounded-md px-1 text-sm font-semibold transition-colors sm:min-h-9 ${
        chord === current
          ? 'bg-field text-key ring-2 ring-inset ring-key'
          : 'text-fg hover:bg-hover'
      }`}
    >
      {localizeChordName(chord, language)}
    </button>
  )

  return (
    <PickerDialog
      title={t('chords.chordFor', { word })}
      onClose={onClose}
      testId="slide-chord-picker"
    >
      <div className="px-3 pb-2">
        <input
          ref={searchRef}
          type="search"
          enterKeyHint="done"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            const chord = create ?? (typed || matching[0])
            if (chord) onPick(chord)
          }}
          placeholder={t('chords.searchChord')}
          aria-label={t('chords.searchChord')}
          data-testid="slide-chord-filter"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="min-h-11 w-full rounded-md border border-line bg-field px-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-2 focus:ring-focus sm:min-h-9 sm:text-sm"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {create && (
          <button
            type="button"
            onClick={() => onPick(create)}
            data-testid="slide-chord-create"
            className="mb-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md bg-field px-2 text-sm font-medium text-fg hover:bg-hover sm:min-h-9"
          >
            <Plus size={14} />
            {t('chords.useCustom', {
              chord: localizeChordName(create, language),
            })}
          </button>
        )}
        {ownCount > 0 && (
          <>
            <p className="mb-1 px-1 text-xs text-fg-hint">
              {t('chords.inThisSong')}
            </p>
            <div className="mb-2 grid grid-cols-5 gap-1 sm:grid-cols-6">
              {matching.slice(0, ownCount).map(chordButton)}
            </div>
            <p className="mb-1 px-1 text-xs text-fg-hint">
              {t('chords.allChords')}
            </p>
          </>
        )}
        <div className="grid grid-cols-5 gap-1 sm:grid-cols-6">
          {matching.slice(ownCount).map(chordButton)}
        </div>
      </div>

      {current && (
        <div className="border-t border-line px-3 pb-2">
          {letters && (
            <LetterChoice
              word={letters.word}
              at={letters.at}
              onPick={letters.onPick}
            />
          )}
          <button
            type="button"
            onClick={() => onPick(null)}
            data-testid="slide-chord-remove"
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md text-sm font-medium text-danger hover:bg-hover sm:min-h-9"
          >
            <Trash2 size={14} />
            {t('chords.removeChord')}
          </button>
        </div>
      )}
    </PickerDialog>
  )
}
