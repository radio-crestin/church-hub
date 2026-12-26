import { slideChordLines } from '@church-hub/song-formats'
import { Fragment, useLayoutEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ChordLead } from '~/features/songs/components/ChordLead'
import type { ChordMapping } from '~/features/songs/types'
import { localizeChordName } from '~/features/songs/utils/localizeChordName'
import { chordCss } from './utils/chordCss'
import { fitChordedText } from './utils/fitChordedText'
import { getTextStyles } from './utils/getTextStyles'
import { useFontsLoadedVersion } from '../../hooks/useFontsLoadedVersion'
import type { ChordStyle, TextStyle } from '../../types'
import { UNDERLINE_LINE } from '../../utils/underlineStyle'

/** The chord size's share of the lyrics size when the template sets none. */
export const DEFAULT_CHORD_SCALE = 0.6

interface ChordedTextProps {
  /** The slide's HTML */
  content: string
  chords: ChordMapping[]
  /** The lyrics style, already scaled to the drawn size (scaleTextStyle) */
  style: TextStyle
  width: number
  height: number
  left: number
  top: number
  /** The slide's own font scale, applied to the fitted size */
  contentScale: number
  /** The chord size as a share of the lyrics size */
  chordScale?: number
  /** The screen's chord look (SongContentConfig.chordStyle) */
  chordLook?: ChordStyle
  onChordClick?: (chord: string) => void
}

const ALIGN_ITEMS = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
} as const

/**
 * The slide's lyrics with each chord over the word it is played on.
 *
 * Each word is a column, its chord on top, so the chord starts exactly where
 * its word starts at any size, alignment or wrap: there is nothing to line up.
 * Lyrics and chords are fitted to the box together (fitChordedText).
 */
export function ChordedText({
  content,
  chords,
  style,
  width,
  height,
  left,
  top,
  contentScale,
  chordScale = DEFAULT_CHORD_SCALE,
  chordLook,
  onChordClick,
}: ChordedTextProps) {
  const { i18n } = useTranslation()
  const language = i18n.language?.split('-')[0] || 'en'
  const textRef = useRef<HTMLDivElement>(null)
  const fontsLoadedVersion = useFontsLoadedVersion(style.fontFamily)
  const chordFontsVersion = useFontsLoadedVersion(
    chordLook?.fontFamily ?? style.fontFamily,
  )

  const lines = useMemo(
    () => slideChordLines(content, chords),
    [content, chords],
  )
  const desired = style.maxFontSize * contentScale

  useLayoutEffect(() => {
    if (!textRef.current) return
    const fitted = fitChordedText(
      textRef.current,
      desired,
      style.minFontSize ?? 12,
      width,
      height,
    )
    textRef.current.style.fontSize = `${fitted}px`
  }, [
    lines,
    desired,
    width,
    height,
    chordScale,
    style.minFontSize,
    style.fontFamily,
    style.bold,
    style.italic,
    style.lineHeight,
    chordLook,
    fontsLoadedVersion,
    chordFontsVersion,
  ])

  const chordStyle = chordCss(chordLook, style, chordScale)
  // A word box doesn't take its line's underline, so it draws its own
  const underline = style.underline ? UNDERLINE_LINE : undefined
  const spacing = `${chordLook?.spacing ?? 0}em`

  return (
    <div
      data-testid="chorded-text"
      style={{
        ...getTextStyles(style),
        // Each line and word draws it, at the fitted size
        textDecorationLine: 'none',
        position: 'absolute',
        left,
        top,
        width,
        height,
        overflow: 'hidden',
        display: 'flex',
        alignItems: ALIGN_ITEMS[style.verticalAlignment ?? 'middle'],
      }}
    >
      <div
        ref={textRef}
        style={{
          width: '100%',
          fontSize: `${desired}px`, // Refined by the fit
          overflowWrap: 'normal',
        }}
      >
        {lines.map((line, lineIndex) => {
          if (line.length === 0) {
            return <div key={lineIndex} style={{ height: '0.6em' }} />
          }
          const withChords = line.some((word) => word.chord)
          return (
            <div key={lineIndex} data-chord-line style={underline}>
              {line.map(({ word, wordIndex, chord, charIndex }, index) => (
                <Fragment key={wordIndex}>
                  {index > 0 && ' '}
                  <span
                    style={{
                      display: 'inline-flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      verticalAlign: 'bottom',
                    }}
                  >
                    {withChords && (
                      <span style={{ display: 'flex', paddingBottom: spacing }}>
                        <ChordLead letters={word.slice(0, charIndex ?? 0)} />
                        <span
                          data-chord={chord}
                          data-chord-at={charIndex ?? 0}
                          onClick={
                            chord
                              ? (event) => {
                                  event.stopPropagation()
                                  onChordClick?.(chord)
                                }
                              : undefined
                          }
                          style={{
                            ...chordStyle,
                            cursor:
                              chord && onChordClick ? 'pointer' : undefined,
                          }}
                        >
                          {chord
                            ? localizeChordName(chord, language)
                            : '\u00a0'}
                        </span>
                      </span>
                    )}
                    <span data-chord-word={wordIndex} style={underline}>
                      {word}
                    </span>
                  </span>
                </Fragment>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
