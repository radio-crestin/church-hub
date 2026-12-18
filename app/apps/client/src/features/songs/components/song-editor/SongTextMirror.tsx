import { memo } from 'react'

import type { SongTextLine } from '../../utils/songTextLayout'
import type { SongTextSegment } from '../../utils/songTextMarks'

interface SongTextMirrorProps {
  lines: SongTextLine[]
  marks: SongTextSegment[][]
  activeSlide: number | null
  /** The line the caret is on, kept in sight above the toolbar. */
  caretLine: number
  className: string
}

/**
 * The song's text drawn under the transparent textarea, line for line, with
 * what a textarea cannot show: each slide's number beside its first line, the
 * `#C1` labels set apart, and the bold, italic and underline the screens show.
 *
 * Every style here keeps each letter's width (bold is drawn with an outline,
 * not a heavier font), so the text wraps exactly where the textarea's does and
 * the caret stays on its letter.
 */
export const SongTextMirror = memo(function SongTextMirror({
  lines,
  marks,
  activeSlide,
  caretLine,
  className,
}: SongTextMirrorProps) {
  return (
    <div aria-hidden className={`pointer-events-none ${className}`}>
      {lines.map((line, index) => (
        <div
          key={index}
          data-caret={index === caretLine || undefined}
          className="relative min-h-6 scroll-mb-20 scroll-mt-4"
        >
          {line.isFirst && line.slide !== null && (
            <span
              data-testid="song-text-slide-number"
              className={`absolute -left-12 top-0 w-9 select-none text-center text-xs tabular-nums ${
                line.slide === activeSlide
                  ? 'font-semibold text-fg'
                  : 'text-fg-hint'
              }`}
            >
              {line.slide + 1}
            </span>
          )}
          {line.isLabel ? (
            <LabelLine text={line.text} />
          ) : (
            marks[index].map((segment, i) => (
              <span
                key={i}
                data-mark={segment.marks.join(' ') || undefined}
                className={markClass(segment.marks)}
              >
                {segment.text}
              </span>
            ))
          )}
        </div>
      ))}
    </div>
  )
})

/** `#C1`: the hash faint, the label itself like the slide's tag. */
function LabelLine({ text }: { text: string }) {
  const hash = text.indexOf('#')
  return (
    <span data-testid="song-text-label" className="text-fg-label">
      {text.slice(0, hash)}
      <span className="text-fg-hint">#</span>
      <span className={FAUX_BOLD}>{text.slice(hash + 1)}</span>
    </span>
  )
}

/** Bold without changing any letter's width. */
const FAUX_BOLD = '[-webkit-text-stroke:0.6px_currentColor]'

function markClass(marks: SongTextSegment['marks']): string | undefined {
  if (marks.length === 0) return undefined
  return [
    marks.includes('bold') && FAUX_BOLD,
    marks.includes('italic') && 'italic',
    marks.includes('underline') && 'underline underline-offset-4',
  ]
    .filter(Boolean)
    .join(' ')
}
