import type { TemporaryContent } from '../types'

/**
 * The template what is shown is drawn with: a verse list's entry may carry
 * its own (a Bible topic passage's) over the slide's.
 */
export function shownTemplateId(
  content: TemporaryContent | null | undefined,
): number | null | undefined {
  if (content?.type === 'versete_tineri') {
    const entry = content.data.entries[content.data.currentEntryIndex]
    return entry?.templateId ?? content.data.templateId
  }
  return (content?.data as { templateId?: number | null } | undefined)
    ?.templateId
}
