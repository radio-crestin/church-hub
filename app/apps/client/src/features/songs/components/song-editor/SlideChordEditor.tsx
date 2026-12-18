import { X } from 'lucide-react'
import { useMemo, useState } from 'react'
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
}

/**
 * The slide's words with their chords above them. A tap on a word (or on its
 * chord) opens the chord list under the words: the song's own chords first,
 * then the common ones, a filter (Enter takes the first match, anything typed
 * can be used as it is) and, when the word has a chord, Remove.
 */
export function SlideChordEditor({
  content,
  chords,
  onChordsChange,
  songChords = [],
  allowClearAll = true,
}: SlideChordEditorProps) {
  const { t, i18n } = useTranslation('songs')
  const language = i18n.language?.split('-')[0] || 'en'
  const [selectedWord, setSelectedWord] = useState<number | null>(null)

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

  return (
    <div data-testid="slide-chord-editor" className="space-y-2 px-2 py-1.5">
      <div className="flex flex-wrap items-end leading-tight">
        {words.map((word, index) => {
          if (word === '\n') {
            return <div key={`br-${index}`} className="h-0 w-full" />
          }
          const chord = chordAt.get(index)
          const selected = selectedWord === index
          return (
            <button
              key={index}
              type="button"
              data-testid="slide-chord-word"
              aria-pressed={selected}
              aria-label={chord ? `${word} (${chord})` : word}
              onClick={() => setSelectedWord(selected ? null : index)}
              className={`flex min-h-11 flex-col items-center justify-end rounded-md px-1 pb-1 transition-colors sm:min-h-0 ${
                selected ? 'bg-selected' : 'hover:bg-hover'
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
          )
        })}
      </div>

      {selectedWord !== null && (
        <ChordPicker
          key={selectedWord}
          word={words[selectedWord]}
          current={chordAt.get(selectedWord) ?? null}
          songChords={songChords}
          onPick={(chord) => setChord(selectedWord, chord)}
          onClose={() => setSelectedWord(null)}
        />
      )}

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
