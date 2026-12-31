import type { ParsedScheduleItem } from '../../utils/parseScheduleText'

/**
 * The entries as a list to share: no codes, ids or comments, and neither notes
 * nor blank screens, which are only for those who run the presentation.
 */
export function plainScheduleText(
  text: string,
  items: ParsedScheduleItem[],
): string {
  const lines = text.split('\n')
  return items
    .filter((item) => item.type !== 'blank')
    .map(({ lineNumber }) =>
      lines[lineNumber - 1]
        .trim()
        .replace(/\s*\[(SC|S|C|A|VT|V|#\d+)\]$/i, '')
        .replace(/\s*\{\s*\}$/, '')
        .replace(/\s*\{([^{}]*)\}$/, ' ($1)')
        .replace(/\s+#\d+(?= \(|$)/, ''),
    )
    .join('\n')
}
