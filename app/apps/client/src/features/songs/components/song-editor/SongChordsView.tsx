import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnVersionNote } from '~/features/chord-versions'
import { SlideChordEditor } from './SlideChordEditor'
import { useSlideChords } from '../../hooks/useSlideChords'
import type { LocalSlide } from '../../types'
import { songChordNames } from '../../utils/songChordNames'

interface SongChordsViewProps {
  /** The saved song, whose chord version the user may be editing. */
  songId: number | null
  slides: LocalSlide[]
  /** Each slide's label (V1, C1, …), shown beside it. */
  labels: string[]
  /** A tap on a slide's label, to change it. */
  onLabelTap: (slide: number) => void
  onSlidesChange: (slides: LocalSlide[]) => void
}

/**
 * The song's text with its chords over the words, slide under slide, each
 * with its label beside it, for the text editor's Chords button: a tap on a
 * word puts, changes or takes off its chord.
 */
export function SongChordsView({
  songId,
  slides,
  labels,
  onLabelTap,
  onSlidesChange,
}: SongChordsViewProps) {
  const { t } = useTranslation('songs')
  const songChords = useMemo(() => songChordNames(slides), [slides])
  const slideChords = useSlideChords(songId, slides, onSlidesChange)
  // One picker open at a time, across all the slides.
  const [open, setOpen] = useState<{ slide: number; word: number } | null>(null)

  if (slides.length === 0) {
    return (
      <p
        data-testid="song-chords-view"
        className="px-4 py-6 text-sm text-fg-hint"
      >
        {t('songEditor.chords.empty')}
      </p>
    )
  }

  return (
    <div data-testid="song-chords-view" className="divide-y divide-line">
      {slideChords.versionName && (
        <OwnVersionNote name={slideChords.versionName} />
      )}
      {slides.map((slide, index) => (
        <section key={slide.id} className="flex gap-1 py-2 pr-1">
          <button
            type="button"
            onClick={() => onLabelTap(index)}
            aria-label={t('textEditor.labelOf', {
              number: index + 1,
              label: labels[index],
            })}
            data-testid="song-text-slide-label"
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-md px-0.5 text-xs font-semibold text-fg-label hover:bg-hover"
          >
            <span className="truncate">{labels[index]}</span>
          </button>
          <div className="min-w-0 flex-1">
            <SlideChordEditor
              content={slide.content}
              chords={slideChords.chordsOf(index)}
              songChords={songChords}
              allowClearAll={false}
              selectedWord={open?.slide === index ? open.word : null}
              onSelectWord={(word) =>
                setOpen(word === null ? null : { slide: index, word })
              }
              onChordsChange={(chords) =>
                slideChords.setChordsOf(index, chords)
              }
            />
          </div>
        </section>
      ))}
    </div>
  )
}
