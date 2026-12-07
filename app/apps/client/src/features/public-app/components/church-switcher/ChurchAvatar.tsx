/** First letters of a church's name, skipping "Biserica" ("Biserica Harul Arad" → "HA"). */
function initialsOf(name: string): string {
  const words = name
    .split(/\s+/)
    .filter((word) => word && !/^biserica$/i.test(word))
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

/** A church's mark in the switcher: its initials on a quiet square. */
export function ChurchAvatar({
  name,
  size = 'md',
}: {
  name: string
  size?: 'sm' | 'md'
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-md bg-field font-semibold text-fg-label ${
        size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs'
      }`}
    >
      {initialsOf(name)}
    </span>
  )
}
