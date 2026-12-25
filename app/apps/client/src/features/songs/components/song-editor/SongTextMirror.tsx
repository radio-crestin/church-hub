import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import type { SongTextLine } from '../../utils/songTextLayout'
import type { SongTextSegment } from '../../utils/songTextMarks'

interface SongTextMirrorProps {
  lines: SongTextLine[]
  marks: SongTextSegment[][]
  /** Each slide's label (V1, C1, …), drawn beside its first line. */
  labels: string[]
  /** A tap on a slide's label, to change it. */
  onLabelTap: (slide: number) => void
  activeSlide: number | null
  /** The line the caret is on, kept in sight above the toolbar and the phone's keyboard (followKeyboard). */
  caretLine: number
  className: string
}

/**
 * The song's text drawn over the transparent textarea, line for line, with
 * what a textarea cannot show: each slide's label beside its first line (a
 * button, to change it), a `#C1` typed set apart, and the bold, italic and
 * underline the screens show. Taps go through it to the textarea, but for the
 * labels'.
 *
 * Every style here keeps each letter's width (bold is drawn with an outline,
 * not a heavier font), so the text wraps exactly where the textarea's does and
 * the caret stays on its letter.
 */
export const SongTextMirror = memo(function SongTextMirror({
  lines,
  marks,
  labels,
  onLabelTap,
  activeSlide,
  caretLine,
  className,
}: SongTextMirrorProps) {
  const { t } = useTranslation('songs')
  return (
    <div className={`pointer-events-none ${className}`}>
      {lines.map((line, index) => (
        <div
          key={index}
          data-caret={index === caretLine || undefined}
          className="relative min-h-6 scroll-mb-20 scroll-mt-4"
        >
          {line.isFirst && line.slide !== null && labels[line.slide] && (
            <button
              type="button"
              onClick={() => onLabelTap(line.slide as number)}
              aria-label={t('textEditor.labelOf', {
                number: line.slide + 1,
                label: labels[line.slide],
              })}
              data-testid="song-text-slide-label"
              className={`pointer-events-auto absolute -left-12 -top-2.5 flex h-11 w-10 select-none items-center justify-center rounded-md text-[11px] font-semibold hover:bg-hover ${
                line.slide === activeSlide ? 'text-fg' : 'text-fg-label'
              }`}
            >
              <span className="truncate">{labels[line.slide]}</span>
            </button>
          )}
          <span aria-hidden>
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
          </span>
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
