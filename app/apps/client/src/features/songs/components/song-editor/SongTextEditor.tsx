import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { SongChordsView } from './SongChordsView'
import { SongTextMirror } from './SongTextMirror'
import { SongTextToolbar } from './SongTextToolbar'
import type { LocalSlide } from '../../types'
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
  onSlidesChange: (slides: LocalSlide[]) => void
}

/**
 * The whole song as one text: a blank line between slides, `#C1` for a
 * slide's label. Bold, italic and underline show in the text the way the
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

  /** Hands what was typed to the parent; returns the slides it now has. */
  const flush = useCallback((): LocalSlide[] => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    const value = textareaRef.current?.value
    if (value === undefined || value === parsedTextRef.current) {
      return slidesRef.current
    }
    parsedTextRef.current = value
    const next = songTextToSlides(value, slidesRef.current)
    slidesRef.current = next
    onSlidesChangeRef.current(next)
    return next
  }, [])

  // Closing the editor (back to the slides) keeps what was typed last.
  useEffect(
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
  useEffect(() => {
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

  const handleChordsChange = (on: boolean) => {
    if (on) {
      flush()
    } else {
      // The text comes back from the slides, chords placed since and all.
      const next = slidesToSongText(slidesRef.current)
      parsedTextRef.current = next
      setInitialText(next)
      setText(next)
    }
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
            onSlidesChange={onSlidesChange}
          />
        ) : (
          <div className="relative grid min-h-full">
            <div
              aria-hidden
              className="absolute inset-y-0 left-0 w-9 border-r border-line bg-field"
            />
            <SongTextMirror
              lines={layout.lines}
              marks={marks}
              activeSlide={activeSlide}
              caretLine={caretLineIndex}
              className={`${TEXT_BOX} text-fg`}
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
          <span>
            <code className="text-fg">#C1</code> {t('textEditor.help.label')}
          </span>
        </span>
      </div>
    </div>
  )
}
