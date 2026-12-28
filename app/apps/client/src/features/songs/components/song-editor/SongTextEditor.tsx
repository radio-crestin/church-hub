import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { SlideLabelPicker } from './SlideLabelPicker'
import { SongChordsView } from './SongChordsView'
import { SongTextMirror } from './SongTextMirror'
import { SongTextToolbar } from './SongTextToolbar'
import type { LocalSlide } from '../../types'
import { autoSlideLabels } from '../../utils/autoSlideLabels'
import { slideMarkRun } from '../../utils/slideMarkRun'
import { slideSpanHasMark } from '../../utils/slideSpanHasMark'
import { slidesToSongText } from '../../utils/slidesToSongText'
import { songTextLayout } from '../../utils/songTextLayout'
import { songTextLineAt } from '../../utils/songTextLineAt'
import {
  SONG_TEXT_MARKS,
  type SongTextMark,
  songTextMarks,
} from '../../utils/songTextMarks'
import { songTextSpanOnSlide } from '../../utils/songTextSpanOnSlide'
import { songTextToSlides } from '../../utils/songTextToSlides'
import { toggleSlideMark } from '../../utils/toggleSlideMark'

/** Pause in typing after which the text is turned back into slides. */
const PARSE_DELAY_MS = 200

/** Ctrl/Cmd + B, I, U, as in any text editor. */
const SHORTCUTS: Record<string, SongTextMark> = {
  b: 'bold',
  i: 'italic',
  u: 'underline',
}

/** Shared by the textarea and the text drawn under it, so both wrap alike. */
const TEXT_BOX =
  'col-start-1 row-start-1 whitespace-pre-wrap break-words py-3 pl-12 pr-3 text-[15px] leading-6'

interface SongTextEditorProps {
  /** The saved song; null for one not saved yet. */
  songId: number | null
  slides: LocalSlide[]
  /** Another number: the slides were read again, saved on another device. */
  loads?: number
  onSlidesChange: (slides: LocalSlide[]) => void
}

/**
 * The whole song as one text: a blank line between slides, each slide's label
 * (V1, C1, …) beside it, where a tap changes it. Labels not chosen by hand are
 * filled in by the song (`autoSlideLabels`), renumbered as slides come and go,
 * and written onto the slides with the first edit. Bold, italic and underline
 * show in the text the way the
 * screens show them, and the toolbar's buttons put them on the selection (or
 * the word at the caret). Its Chords button shows the chords over the words,
 * where a tap on a word sets its chord.
 *
 * The textarea's own letters are transparent over a copy of the text that
 * carries the styling (`SongTextMirror`), so typing stays a plain textarea's.
 * The text is turned back into slides once typing pauses (and before a style
 * is applied or the editor closes), not on every key.
 */
export function SongTextEditor({
  songId,
  slides,
  loads = 0,
  onSlidesChange,
}: SongTextEditorProps) {
  const { t } = useTranslation('songs')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [chordsOn, setChordsOn] = usePersistedBoolean(
    'song-text-editor:chords',
    false,
  )
  const [initialText, setInitialText] = useState(() => slidesToSongText(slides))
  const [text, setText] = useState(initialText)
  const [selection, setSelection] = useState({ start: 0, end: 0 })
  const [autoFocus] = useState(
    () => window.matchMedia('(pointer: fine)').matches,
  )

  // What the parent last had, so an edit is turned into slides against it.
  const slidesRef = useRef(slides)
  slidesRef.current = slides
  const onSlidesChangeRef = useRef(onSlidesChange)
  onSlidesChangeRef.current = onSlidesChange
  const parsedTextRef = useRef(initialText)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // The slides whose label the song fills in: those with none when they were
  // read or added, until one is chosen for them.
  const autoIds = useRef(new Set<LocalSlide['id']>())
  const isAuto = useCallback(
    (slide: LocalSlide) =>
      !slide.label?.trim() || autoIds.current.has(slide.id),
    [],
  )
  /** The slides with the labels the song fills in written on them. */
  const withLabels = useCallback(
    (next: LocalSlide[]) => {
      const labels = autoSlideLabels(next, isAuto)
      return next.map((slide, i) =>
        slide.label === labels[i] ? slide : { ...slide, label: labels[i] },
      )
    },
    [isAuto],
  )
  const [labelSlide, setLabelSlide] = useState<number | null>(null)

  /** Hands what was typed to the parent; returns the slides it now has. */
  const flush = useCallback((): LocalSlide[] => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    const value = textareaRef.current?.value
    if (value === undefined || value === parsedTextRef.current) {
      return slidesRef.current
    }
    parsedTextRef.current = value
    const parsed = songTextToSlides(value, slidesRef.current)
    // A `#C1` typed on a slide is chosen by hand; a new slide is the song's.
    const { lines, blocks } = songTextLayout(value)
    parsed.forEach((slide, i) => {
      if (lines[blocks[i].lines[0]].isLabel) autoIds.current.delete(slide.id)
      else if (!slide.label?.trim()) autoIds.current.add(slide.id)
    })
    const next = withLabels(parsed)
    slidesRef.current = next
    onSlidesChangeRef.current(next)
    return next
  }, [withLabels])

  // Closing the editor (back to the slides) or leaving its page keeps what was
  // typed last. A layout effect: the textarea is gone when the others end.
  useLayoutEffect(
    () => () => {
      flush()
    },
    [flush],
  )

  const layout = useMemo(() => songTextLayout(text), [text])
  const marks = useMemo(() => songTextMarks(layout, slides), [layout, slides])
  const caretLine = songTextLineAt(layout, selection.start)
  const caretLineIndex = layout.lines.indexOf(caretLine)
  const activeSlide =
    caretLine.slide ??
    // On a blank line between slides: the slide it is about to start.
    layout.lines.find((l) => l.start > selection.start && l.slide !== null)
      ?.slide ??
    null

  const span = songTextSpanOnSlide(
    layout,
    slides,
    selection.start,
    selection.end,
  )
  const pressed = Object.fromEntries(
    SONG_TEXT_MARKS.map((mark) => [
      mark,
      !!span && slideSpanHasMark(slides[span.slide], span, mark),
    ]),
  ) as Record<SongTextMark, boolean>

  const trackSelection = useCallback(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    setSelection({ start: textarea.selectionStart, end: textarea.selectionEnd })
  }, [])

  // A caret moved by the phone's handles or by script fires no key or pointer
  // event, only the document's selectionchange.
  useEffect(() => {
    const onSelectionChange = () => {
      if (document.activeElement === textareaRef.current) trackSelection()
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () =>
      document.removeEventListener('selectionchange', onSelectionChange)
  }, [trackSelection])

  const handleInput = useCallback(() => {
    setText(textareaRef.current?.value ?? '')
    trackSelection()
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, PARSE_DELAY_MS)
  }, [flush, trackSelection])

  // While typing, the caret's line stays in sight above the sticky toolbar
  // (and the phone's keyboard under it).
  const rootRef = useRef<HTMLDivElement>(null)
  useEffectOnChange(() => {
    if (document.activeElement !== textareaRef.current) return
    rootRef.current
      ?.querySelector('[data-caret]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [text])

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return
    const mark = SHORTCUTS[event.key.toLowerCase()]
    if (!mark) return
    event.preventDefault()
    handleMark(mark)
  }

  const handleMark = (mark: SongTextMark) => {
    const textarea = textareaRef.current
    if (!textarea) return
    const current = flush()
    const target = songTextSpanOnSlide(
      songTextLayout(textarea.value),
      current,
      textarea.selectionStart,
      textarea.selectionEnd,
    )
    if (!target) return
    // With no selection, B on a bold word takes off the whole bold phrase.
    const caretOnly = textarea.selectionStart === textarea.selectionEnd
    const slide = current[target.slide]
    const span =
      caretOnly && slideSpanHasMark(slide, target, mark)
        ? slideMarkRun(slide, target, mark)
        : target
    onSlidesChange(toggleSlideMark(current, span, mark))
  }

  const labels = useMemo(
    () => autoSlideLabels(slides, isAuto),
    [slides, isAuto],
  )

  const handleLabelTap = useCallback(
    (slide: number) => {
      flush()
      setLabelSlide(slide)
    },
    [flush],
  )

  const handleLabelPick = (label: string | null) => {
    const current = flush()
    const slide = labelSlide === null ? undefined : current[labelSlide]
    setLabelSlide(null)
    if (!slide) return
    if (label === null) autoIds.current.add(slide.id)
    else autoIds.current.delete(slide.id)
    const next = withLabels(
      current.map((s) => (s === slide && label ? { ...s, label } : s)),
    )
    slidesRef.current = next
    onSlidesChange(next)
  }

  const labelPicker = (() => {
    const slide = labelSlide === null ? undefined : slides[labelSlide]
    if (labelSlide === null || !slide) return null
    return (
      <SlideLabelPicker
        number={labelSlide + 1}
        current={labels[labelSlide]}
        isAuto={isAuto(slide)}
        autoLabel={
          autoSlideLabels(slides, (s) => s.id === slide.id || isAuto(s))[
            labelSlide
          ]
        }
        onPick={handleLabelPick}
        onClose={() => setLabelSlide(null)}
      />
    )
  })()

  /** Writes the text again from the slides. */
  const rewriteText = useCallback(() => {
    const next = slidesToSongText(slidesRef.current)
    parsedTextRef.current = next
    if (textareaRef.current) textareaRef.current.value = next
    setInitialText(next)
    setText(next)
  }, [])

  useEffectOnChange(() => {
    autoIds.current = new Set(
      slidesRef.current.filter((s) => !s.label?.trim()).map((s) => s.id),
    )
    // Typed a moment ago and not yet in the draft: that stays.
    if (!timerRef.current) rewriteText()
  }, [loads, rewriteText])

  const handleChordsChange = (on: boolean) => {
    if (on) flush()
    // Chords placed since and all.
    else rewriteText()
    setChordsOn(on)
  }

  return (
    <div
      ref={rootRef}
      data-testid="song-text-editor"
      className="flex h-full min-h-[60vh] flex-col gap-2 lg:min-h-0"
    >
      <div
        data-testid="song-text-scroll"
        className="relative min-h-0 flex-1 overflow-y-auto rounded-xl border border-line bg-panel focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/20 scrollbar-thin"
      >
        {chordsOn ? (
          <SongChordsView
            songId={songId}
            slides={slides}
            labels={labels}
            onLabelTap={handleLabelTap}
            onSlidesChange={onSlidesChange}
          />
        ) : (
          <div className="relative grid min-h-full">
            <div
              aria-hidden
              className="absolute inset-y-0 left-0 w-10 border-r border-line bg-field"
            />
            <SongTextMirror
              lines={layout.lines}
              marks={marks}
              labels={labels}
              onLabelTap={handleLabelTap}
              activeSlide={activeSlide}
              caretLine={caretLineIndex}
              // Over the textarea, so its labels take taps.
              className={`${TEXT_BOX} relative z-[1] text-fg`}
            />
            <textarea
              ref={textareaRef}
              data-testid="song-text-input"
              defaultValue={initialText}
              onInput={handleInput}
              onSelect={trackSelection}
              onKeyDown={handleKeyDown}
              onBlur={flush}
              placeholder={t('textEditor.placeholder')}
              aria-label={t('textEditor.inputLabel')}
              spellCheck={false}
              autoFocus={autoFocus}
              rows={1}
              className={`${TEXT_BOX} relative resize-none overflow-hidden border-0 bg-transparent text-transparent caret-fg outline-none placeholder:text-fg-hint focus:ring-0`}
            />
          </div>
        )}
      </div>
      <div className="sticky bottom-0 z-10 bg-app pb-1 md:static md:order-first md:pb-0">
        <SongTextToolbar
          pressed={chordsOn ? null : pressed}
          onMark={handleMark}
          chordsOn={chordsOn}
          onChordsChange={handleChordsChange}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs text-fg-hint">
        <span data-testid="song-text-slide-count" className="tabular-nums">
          {t('textEditor.slideCount', { count: layout.blocks.length })}
        </span>
        <span className="flex flex-wrap gap-x-3 gap-y-1">
          <span>{t('textEditor.help.newSlide')}</span>
          <span>{t('textEditor.help.label')}</span>
        </span>
      </div>
      {labelPicker}
    </div>
  )
}
