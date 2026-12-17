import type { ProposalTarget, ProposalTargetInput } from '../types'

/**
 * Whether a proposal is of what a page would propose now: the same song
 * (any of its slides), or a passage from the same verse.
 */
export function isSameTarget(
  proposed: ProposalTarget,
  target: ProposalTargetInput,
): boolean {
  if (proposed.kind === 'song') {
    return target.kind === 'song' && proposed.songId === target.songId
  }
  return (
    target.kind === 'bible' &&
    proposed.translationId === target.translationId &&
    proposed.bookCode === target.bookCode &&
    proposed.startChapter === target.startChapter &&
    proposed.startVerse === target.startVerse
  )
}
