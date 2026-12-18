import { X } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChordPicker } from './ChordPicker'
import type { ChordMapping } from '../../types'
import { getSlideWords } from '../../utils/getSlideWords'
import { localizeChordName } from '../../utils/localizeChordName'

interface SlideChordEditorProps {
  content: string
  chords: ChordMapping[] | null | undefined
  onChordsChange: (chords: ChordMapping[] | null) => void
  /** The song's own chords, offered first. */
  songChords?: string[]
  /** Offer to clear every chord of the slide. */
  allowClearAll?: boolean
  /**
   * The word whose picker is open, when a list of slides keeps one picker
   * open across all of them; the editor keeps its own otherwise.
   */
  selectedWord?: number | null
  onSelectWord?: (wordIndex: number | null) => void
}

/** A word without the punctuation stuck to it, to name it in the picker. */
const bareWord = (word: string) =>
  word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || word

/**
 * The slide's words with their chords above them. A tap on a word (or on its
 * chord) opens the chord list right under its line, so the word stays in
 * sight: the song's own chords first, then the common ones, a filter (Enter
 * takes the first match, anything typed can be used as it is) and, when the
 * word has a chord, Remove.
 */
export function SlideChordEditor({
  content,
  chords,
  onChordsChange,
  songChords = [],
  allowClearAll = true,
  selectedWord: controlledWord,
  onSelectWord,
}: SlideChordEditorProps) {
  const { t, i18n } = useTranslation('songs')
  const language = i18n.language?.split('-')[0] || 'en'
  const [ownWord, setOwnWord] = useState<number | null>(null)
  const selectedWord = onSelectWord ? (controlledWord ?? null) : ownWord
  const setSelectedWord = onSelectWord ?? setOwnWord

  const words = useMemo(() => getSlideWords(content), [content])
  const chordAt = useMemo(
    () => new Map((chords ?? []).map((c) => [c.wordIndex, c.chord] as const)),
    [chords],
  )

  const setChord = (wordIndex: number, chord: string | null) => {
    const others = (chords ?? []).filter((c) => c.wordIndex !== wordIndex)
    const next = chord ? [...others, { wordIndex, chord }] : others
    onChordsChange(next.length > 0 ? next : null)
    setSelectedWord(null)
  }

  if (words.length === 0) {
    return (
      <p className="px-3 py-2 text-xs text-fg-hint">
        {t('songEditor.chords.empty')}
      </p>
    )
  }

  // The picker opens after the selected word's line.
  let pickerAfter = -1
  if (selectedWord !== null) {
    const lineEnd = words.indexOf('\n', selectedWord)
    pickerAfter = lineEnd < 0 ? words.length - 1 : lineEnd - 1
  }
  const picker = selectedWord !== null && (
    <div className="w-full min-w-0 basis-full py-1">
      <ChordPicker
        key={selectedWord}
        word={bareWord(words[selectedWord])}
        current={chordAt.get(selectedWord) ?? null}
        songChords={songChords}
        onPick={(chord) => setChord(selectedWord, chord)}
        onClose={() => setSelectedWord(null)}
      />
    </div>
  )

  return (
    <div data-testid="slide-chord-editor" className="space-y-2 px-2 py-1.5">
      <div className="flex flex-wrap items-end leading-tight">
        {words.map((word, index) => {
          if (word === '\n') {
            // A little room between lines, none where a long line wraps.
            return <div key={`br-${index}`} className="h-2 w-full" />
          }
          const chord = chordAt.get(index)
          const selected = selectedWord === index
          return (
            <Fragment key={index}>
              <button
                type="button"
                data-testid="slide-chord-word"
                aria-pressed={selected}
                data-selected-word={selected || undefined}
                aria-label={chord ? `${word} (${chord})` : word}
                onClick={() => setSelectedWord(selected ? null : index)}
                className={`flex min-h-11 min-w-8 scroll-mt-20 flex-col items-center justify-end rounded-md px-1 pb-1 transition-colors sm:min-h-0 sm:min-w-0 ${
                  selected ? 'bg-selected ring-2 ring-focus' : 'hover:bg-hover'
                }`}
              >
                <span
                  data-testid={chord ? 'slide-chord' : undefined}
                  className="h-4 text-xs font-bold text-key"
                >
                  {chord ? localizeChordName(chord, language) : ''}
                </span>
                <span className="text-[15px] text-fg">{word}</span>
              </button>
              {index === pickerAfter && picker}
            </Fragment>
          )
        })}
      </div>

      {allowClearAll && chords && chords.length > 0 && (
        <button
          type="button"
          onClick={() => onChordsChange(null)}
          className="flex min-h-11 items-center gap-1 text-xs text-danger hover:underline sm:min-h-0"
        >
          <X className="h-3 w-3" />
          {t('chords.clearAll')}
        </button>
      )}
    </div>
  )
}
