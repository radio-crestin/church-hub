/**
 * The line under underlined slide text, drawn the same on every screen. All
 * its sizes are in em, so the 300 px projector text and the small preview look
 * alike.
 *
 * It is as thick as the letters' strokes: about 0.09em in the bundled fonts,
 * 0.15em in bold. Whatever makes text bold sets the thickness as a variable,
 * so words underlined inside it follow. It breaks around descenders and the
 * commas of ș and ț, which a line this thick would hide, and it ends above the
 * row below.
 */
const THICKNESS = '0.09em'
const BOLD_THICKNESS = '0.15em'
const LINE_THICKNESS = `var(--underline-thickness, ${THICKNESS})`
const OFFSET = '0.1em'

/**
 * For a text, or a part of it, that is underlined as a whole. The colour is a
 * variable too, so each word drawn on its own takes the text's.
 */
export const UNDERLINE_LINE: React.CSSProperties = {
  textDecorationLine: 'underline',
  textDecorationThickness: LINE_THICKNESS,
  textUnderlineOffset: OFFSET,
  textDecorationSkipInk: 'auto',
  textDecorationColor: 'var(--underline-color, currentColor)',
}

/**
 * The same line, as the `style` of a `<u>` in styled HTML: in the colour of
 * its words, unless the `<u>` names another.
 */
export const UNDERLINE_CSS = `text-decoration-line: underline; text-decoration-thickness: ${LINE_THICKNESS}; text-underline-offset: ${OFFSET}; text-decoration-skip-ink: auto;`

/** The `style` of a bold run in styled HTML: a line inside it is thicker. */
export const BOLD_RUN_CSS = `--underline-thickness: ${BOLD_THICKNESS};`

/** The same line, as classes for a box whose HTML holds `<u>`s (decks). */
export const UNDERLINE_CLASS =
  '[&_strong]:[--underline-thickness:0.15em] [&_u]:[text-decoration-thickness:var(--underline-thickness,0.09em)] [&_u]:[text-underline-offset:0.1em]'

/**
 * A slide text's own underline, and the thickness words underlined by hand
 * inside it take.
 */
export function underlineStyle(style: {
  underline: boolean
  bold: boolean
  underlineColor?: string
}): React.CSSProperties {
  return {
    ['--underline-thickness' as string]: style.bold
      ? BOLD_THICKNESS
      : THICKNESS,
    ['--underline-color' as string]: style.underlineColor || undefined,
    ...(style.underline ? UNDERLINE_LINE : { textDecorationLine: 'none' }),
  }
}
