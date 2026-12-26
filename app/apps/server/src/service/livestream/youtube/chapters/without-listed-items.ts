/** The line between the operator's description and what Church Hub lists. */
export const SEPARATOR = '———'

/**
 * A broadcast's description as the operator wrote it: without the timeline
 * and the texts Church Hub added during a stream. Up to v0.1.119 the timeline
 * stood above the separator.
 */
export function withoutListedItems(description: string): string {
  const paragraphs = description.split('\n\n')
  const separator = paragraphs.indexOf(SEPARATOR)
  if (separator === -1) return description
  const isTimeline = paragraphs[separator - 1]?.startsWith('0:00 ')
  return paragraphs
    .slice(0, isTimeline ? separator - 1 : separator)
    .join('\n\n')
}
