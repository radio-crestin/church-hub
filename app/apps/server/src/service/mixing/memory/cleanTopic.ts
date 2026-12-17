/** One grep-able word: "Feedback Hz" → "feedback-hz"; "note" when nothing is left. */
export function cleanTopic(topic: string): string {
  return (
    topic
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'note'
  )
}
