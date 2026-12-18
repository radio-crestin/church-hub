import { slideChordLines } from '@church-hub/song-formats'
import { X } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChordPicker } from './ChordPicker'
import type { ChordMapping } from '../../types'
import { localizeChordName } from '../../utils/localizeChordName'
import { ChordLead } from '../ChordLead'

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
 * The slide's words with their chords above them, each chord starting on its
 * word's first letter as on every screen (slideChordLines). A tap on a word
 * (or on its chord) opens the chord list right under its line, so the word
 * stays in sight: the song's own chords first, then the common ones, a filter (Enter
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

  const lines = useMemo(
    () => slideChordLines(content, chords),
    [content, chords],
  )

  const setChord = (wordIndex: number, chord: string | null) => {
    const own = chords?.find((c) => c.wordIndex === wordIndex)
    const others = (chords ?? []).filter((c) => c.wordIndex !== wordIndex)
    // A new chord on the word keeps the letter the old one started on.
    const next = chord ? [...others, { ...own, wordIndex, chord }] : others
    onChordsChange(next.length > 0 ? next : null)
    setSelectedWord(null)
  }

  const setLetter = (wordIndex: number, charIndex: number) => {
    onChordsChange(
      (chords ?? []).map((c) =>
        c.wordIndex === wordIndex ? withLetter(c, charIndex) : c,
      ),
    )
  }

  if (lines.length === 0) {
    return (
      <p className="px-3 py-2 text-xs text-fg-hint">
        {t('songEditor.chords.empty')}
      </p>
    )
  }

  const selected =
    selectedWord === null
      ? undefined
      : lines.flat().find((w) => w.wordIndex === selectedWord)
  const picker = selected && (
    <div className="w-full min-w-0 basis-full py-1">
      <ChordPicker
        key={selected.wordIndex}
        word={bareWord(selected.word)}
        current={selected.chord ?? null}
        songChords={songChords}
        onPick={(chord) => setChord(selected.wordIndex, chord)}
        letters={{
          word: selected.word,
          at: selected.charIndex ?? 0,
          onPick: (at) => setLetter(selected.wordIndex, at),
        }}
        onClose={() => setSelectedWord(null)}
      />
    </div>
  )

  return (
    <div data-testid="slide-chord-editor" className="space-y-2 px-2 py-1.5">
      <div className="flex flex-wrap items-end leading-tight">
        {lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {/* A little room between lines, none where a long line wraps. */}
            {lineIndex > 0 && <div className="h-2 w-full" />}
            {line.map(({ word, wordIndex, chord, charIndex }) => {
              const isSelected = selectedWord === wordIndex
              return (
                <button
                  key={wordIndex}
                  type="button"
                  data-testid="slide-chord-word"
                  aria-pressed={isSelected}
                  data-selected-word={isSelected || undefined}
                  aria-label={chord ? `${word} (${chord})` : word}
                  onClick={() => setSelectedWord(isSelected ? null : wordIndex)}
                  className={`flex min-h-11 min-w-8 scroll-mt-20 flex-col items-start justify-end rounded-md px-1 pb-1 transition-colors sm:min-h-0 sm:min-w-0 ${
                    isSelected
                      ? 'bg-selected ring-2 ring-focus'
                      : 'hover:bg-hover'
                  }`}
                >
                  <span className="flex h-4 items-end">
                    <ChordLead
                      letters={word.slice(0, charIndex ?? 0)}
                      className="text-[15px]"
                    />
                    <span
                      data-testid={chord ? 'slide-chord' : undefined}
                      data-chord-at={charIndex ?? 0}
                      className="text-xs font-bold text-key"
                    >
                      {chord ? localizeChordName(chord, language) : ''}
                    </span>
                  </span>
                  <span className="text-[15px] text-fg">{word}</span>
                </button>
              )
            })}
            {selected && line.includes(selected) && picker}
          </Fragment>
        ))}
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

/** The chord starting on this letter of its word (0: the first). */
function withLetter(chord: ChordMapping, charIndex: number): ChordMapping {
  const { charIndex: _old, ...rest } = chord
  return charIndex > 0 ? { ...rest, charIndex } : rest
}
