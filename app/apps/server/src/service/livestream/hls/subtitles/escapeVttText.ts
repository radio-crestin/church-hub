/**
 * Text safe in a WebVTT cue: `&`, `<` and `>` escaped (so no `-->` either),
 * and no blank line, which would end the cue.
 */
export function escapeVttText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}
