import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

interface LetterChoiceProps {
  word: string
  /** The offset in the word of the letter the chord starts on */
  at: number
  onPick: (at: number) => void
}

const LETTER = /[\p{L}\p{N}]/u

/**
 * The word's letters, to start its chord on one of them: a chord played on
 * the second syllable ("Doa-mne") sits over that syllable's letter.
 */
export function LetterChoice({ word, at, onPick }: LetterChoiceProps) {
  const { t } = useTranslation('songs')
  const letters = useMemo(() => {
    const segments = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    }).segment(word)
    return [...segments].filter(({ segment }) => LETTER.test(segment))
  }, [word])
  if (letters.length < 2) return null
  // A word opening on punctuation starts its chord on its first letter.
  const current = Math.max(at, letters[0].index)

  return (
    <div className="mt-2">
      <p className="mb-1 px-1 text-xs text-fg-hint">{t('chords.startsOn')}</p>
      <div
        role="group"
        aria-label={t('chords.startsOn')}
        className="flex flex-wrap gap-1"
      >
        {letters.map(({ segment, index }) => (
          <button
            key={index}
            type="button"
            onClick={() => onPick(index === letters[0].index ? 0 : index)}
            aria-pressed={index === current}
            data-testid="slide-chord-letter"
            className={`min-h-11 min-w-9 rounded-md px-1 text-base font-medium transition-colors sm:min-h-8 sm:min-w-7 sm:text-sm ${
              index === current
                ? 'bg-panel text-key ring-2 ring-inset ring-key'
                : 'text-fg hover:bg-hover'
            }`}
          >
            {segment}
          </button>
        ))}
      </div>
    </div>
  )
}
