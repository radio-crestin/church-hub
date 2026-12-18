/**
 * A notes replace that cuts the text by more than half is usually a slip (an
 * agent lost part of the old notes and sent the rest back): the old text
 * comes back in the warning so it can be put back.
 */
export function notesShrinkWarning(
  previous: string | undefined,
  next: string | undefined,
): string | undefined {
  if (!previous) return undefined
  if ((next?.length ?? 0) > previous.length / 2) return undefined
  return `The notes went from ${previous.length} to ${next?.length ?? 0} characters: more than half the text is gone. Use appendNote to add a line instead of replacing the notes. The text as it was:\n${previous}`
}
