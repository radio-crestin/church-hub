/**
 * The line between the operator's description and what Church Hub lists: one
 * nobody types, so that everything under it is known to be Church Hub's.
 */
export const SEPARATOR = '─── • ───'

/** Up to v0.1.119 the timeline stood above this line, the texts under it. */
const OLD_SEPARATOR = '———'
const OLD_TIMELINE = /^0:00 .+(\n(\d+:)?\d+:\d\d .+)*$/

/**
 * A broadcast's description as the operator wrote it: without the timeline
 * and the texts Church Hub added during a stream. An operator's own "———" is
 * kept: v0.1.119's always had its timeline right above it.
 */
export function withoutListedItems(description: string): string {
  const paragraphs = description.split('\n\n')
  const end = paragraphs.findIndex(
    (paragraph, i) =>
      paragraph === SEPARATOR ||
      (paragraphs[i + 1] === OLD_SEPARATOR && OLD_TIMELINE.test(paragraph)),
  )
  return end === -1 ? description : paragraphs.slice(0, end).join('\n\n')
}
