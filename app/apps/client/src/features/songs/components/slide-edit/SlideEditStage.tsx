import { useMemo, useState } from 'react'

import type {
  ScreenWithConfigs,
  TemporaryContent,
} from '~/features/presentation'
import type {
  SlideStyleOverride,
  SongSlide,
  SongWithSlides,
  UpsertSlideInput,
} from '../../types'
import { plainTextToSlideHtml } from '../../utils/plainTextToSlideHtml'
import { SlideStyleToolbar } from '../stage-editor/SlideStyleToolbar'
import { StageCanvas } from '../stage-editor/StageCanvas'

interface SlideEditStageProps {
  screen: ScreenWithConfigs
  song: SongWithSlides
  /** The slide as it was when the editor opened; later copies are ignored. */
  slide: SongSlide
  /** Told the whole slide after every change, ready to save. */
  onChange: (input: UpsertSlideInput) => void
}

/** The frame's padding and border: the only room the stage keeps under it. */
const FRAME_PX = 20

/**
 * The stage's height: a 16:9 slide as wide as the dialog plus its frame, and
 * never more than two thirds of the window.
 */
const STAGE_HEIGHT = `min(68dvh, calc((min(100vw, 72rem) - 3rem) * 9 / 16 + ${FRAME_PX}px))`

function toSaveInput(slide: SongSlide): UpsertSlideInput {
  return {
    id: slide.id,
    songId: slide.songId,
    content: slide.content,
    chords: slide.chords,
    label: slide.label,
    notes: slide.notes,
    styleOverrides: slide.styleOverrides,
  }
}

/**
 * The stage editor for one slide: the slide drawn as the screens draw it, its
 * text typed in place, and the formatting bar over it. It keeps its own copy
 * of the slide from the moment it opens, so its own saves coming back never
 * rewrite what is being typed.
 */
export function SlideEditStage({
  screen,
  song,
  slide,
  onChange,
}: SlideEditStageProps) {
  const [draft, setDraft] = useState(slide)
  // Bumped when the text is rewritten by the formatting bar rather than typed.
  const [textVersion, setTextVersion] = useState(0)

  const update = (patch: Partial<SongSlide>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    onChange(toSaveInput(next))
  }

  const previewContent = useMemo<TemporaryContent>(() => {
    const slides = song.slides.map((s) => (s.id === draft.id ? draft : s))
    return {
      type: 'song',
      data: {
        songId: song.id,
        title: song.title,
        keyLine: song.keyLine,
        slides: slides.map((s) => ({
          id: s.id,
          content: s.content,
          chords: s.chords,
          sortOrder: s.sortOrder,
          styleOverrides: s.styleOverrides,
        })),
        currentSlideIndex: Math.max(
          0,
          slides.findIndex((s) => s.id === draft.id),
        ),
        background: song.background,
      },
    }
  }, [song, draft])

  return (
    <div
      className="flex w-full flex-col items-center [container-type:size]"
      style={{ height: STAGE_HEIGHT }}
    >
      <StageCanvas
        screen={screen}
        previewContent={previewContent}
        canEdit
        startEditing
        fitReservePx={FRAME_PX}
        textVersion={textVersion}
        onEditText={(text) => update({ content: plainTextToSlideHtml(text) })}
        editingToolbar={
          <SlideStyleToolbar
            override={draft.styleOverrides}
            canvasWidth={screen.width}
            onChange={(styleOverrides: SlideStyleOverride | null) =>
              update({ styleOverrides })
            }
            onTextChange={(text) => {
              update({ content: plainTextToSlideHtml(text) })
              setTextVersion((version) => version + 1)
            }}
          />
        }
      />
    </div>
  )
}
