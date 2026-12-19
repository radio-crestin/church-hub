import { chordColorFor } from './chordColorFor'
import type { ChordStyle, TextStyle } from '../../../types'
import { getFontFamilyStack } from '../../../utils/getFontFamilyStack'

/**
 * A chord's CSS: the screen's chord look over the lyrics' own, at `scale`
 * of the lyrics size. Unset, a chord is bold, in the lyrics' font and shadow,
 * in the key gold that reads on the lyrics' colour.
 */
export function chordCss(
  look: ChordStyle | undefined,
  lyrics: TextStyle,
  scale: number,
): React.CSSProperties {
  const shadow = look?.shadow ?? lyrics.shadow
  return {
    fontSize: `${scale}em`,
    lineHeight: 1.15,
    fontFamily: look?.fontFamily
      ? getFontFamilyStack(look.fontFamily)
      : undefined,
    fontWeight: (look?.bold ?? true) ? 700 : 400,
    fontStyle: look?.italic ? 'italic' : 'normal',
    color: look?.color || chordColorFor(lyrics.color),
    textShadow: shadow ? '2px 2px 4px rgba(0, 0, 0, 0.5)' : 'none',
    // Keeps a chord wider than its word clear of the next one.
    paddingRight: '0.35em',
    whiteSpace: 'pre',
  }
}
