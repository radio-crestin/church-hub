interface CountBadgeProps {
  count: number
  /** Read out instead of the number: "2 waiting". */
  label: string
  testId?: string
  className?: string
}

const MAX_SHOWN = 99

/**
 * How many are new or wait, as a quiet primary pill: a sidebar row, a panel
 * header, a phone tab. Nothing at zero; "99+" past 99.
 */
export function CountBadge({
  count,
  label,
  testId,
  className = '',
}: CountBadgeProps) {
  if (count <= 0) return null
  return (
    <>
      <span className="sr-only">{label}</span>
      <span
        aria-hidden
        data-testid={testId}
        className={`inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium leading-none text-white tabular-nums ${className}`}
      >
        {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
      </span>
    </>
  )
}
