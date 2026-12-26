/** A stanza that only says "repeat the chorus here", with no lyrics of its own. */
const CHORUS_PLACEHOLDER = /^refren:?$/i

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The site's plain-text lyrics as slides, one per stanza. */
export function lyricsToSlides(
  lyrics: string,
): Array<{ content: string; label: string }> {
  return lyrics
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((stanza) =>
      stanza
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter(
      (lines) =>
        lines.length > 0 &&
        !(lines.length === 1 && CHORUS_PLACEHOLDER.test(lines[0] ?? '')),
    )
    .map((lines, index) => ({
      content: lines.map((line) => `<p>${escapeHtml(line)}</p>`).join(''),
      label: `V${index + 1}`,
    }))
}
