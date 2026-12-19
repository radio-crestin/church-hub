interface ChordLeadProps {
  /** The word's letters before the one the chord starts on */
  letters: string
  /** Sets the word's own font size when the chord row has another one */
  className?: string
}

/**
 * The room before a chord that starts on a later letter of its word: the
 * word's first letters, drawn invisibly at the word's size in the chord's
 * row, so the chord starts exactly over its letter in any font. In a flex
 * row it takes no height, so the row stays as tall as the chord.
 */
export function ChordLead({ letters, className }: ChordLeadProps) {
  if (!letters) return null
  return (
    <span
      aria-hidden
      className={className}
      style={{
        height: 0,
        overflow: 'hidden',
        visibility: 'hidden',
        whiteSpace: 'pre',
      }}
    >
      {letters}
    </span>
  )
}
