import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SlideChordEditor } from '~/features/songs/components/song-editor/SlideChordEditor'
import type { ChordMapping, SongSlide } from '~/features/songs/types'
import type { ChordVersion } from '../types'

interface ChordVersionEditorDialogProps {
  version: ChordVersion
  slides: SongSlide[]
  onSlideChordsChange: (slideId: number, chords: ChordMapping[] | null) => void
  onClose: () => void
}

/**
 * The owner's chords of a version, slide by slide, in the song's one chord
 * editor; each change is saved as it is made. Shown while mounted.
 */
export function ChordVersionEditorDialog({
  version,
  slides,
  onSlideChordsChange,
  onClose,
}: ChordVersionEditorDialogProps) {
  const { t } = useTranslation('songs')
  const dialogRef = useRef<HTMLDialogElement>(null)
  // What the editor shows at once; the server's copy is what was typed here.
  const [chords, setChords] = useState(version.chordsBySlideId)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const change = (slideId: number, next: ChordMapping[] | null) => {
    setChords((current) => ({ ...current, [slideId]: next }))
    onSlideChordsChange(slideId, next)
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="chord-version-editor"
      className="fixed inset-0 m-auto max-h-[85vh] w-[min(640px,calc(100vw-2rem))] p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="border-b border-line p-4">
          <h2 className="text-base font-semibold text-fg">
            {t('chordVersions.editTitle', { name: version.name })}
          </h2>
          <p className="mt-1 text-sm text-fg-label">
            {t('chordVersions.editHint')}
          </p>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {slides.map((slide) => (
            <section
              key={slide.id}
              data-testid={`chord-version-slide-${slide.id}`}
              className="space-y-1.5"
            >
              {slide.label && (
                <p className="text-xs text-fg-hint">{slide.label}</p>
              )}
              <SlideChordEditor
                content={slide.content}
                chords={chords[String(slide.id)] ?? null}
                onChordsChange={(next) => change(slide.id, next)}
              />
            </section>
          ))}
        </div>
        <div className="flex justify-end border-t border-line p-3">
          <button
            type="button"
            onClick={onClose}
            data-testid="chord-version-editor-done"
            className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            {t('chordVersions.done')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
