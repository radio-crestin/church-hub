const SIZE_CLASS = {
  default: 'h-[18px] min-w-[18px] px-1.5 text-xs',
  /** On an icon (a collapsed sidebar, a phone tab), ringed off what it covers. */
  small: 'h-[14px] min-w-[14px] px-1 text-[10px] ring-2 ring-panel',
}

interface CountBadgeProps {
  /** Nothing shows at 0; above 99, "99+". */
  count: number
  /** Read out instead of the number ("3 unread"); none when the parent names it. */
  label?: string
  size?: keyof typeof SIZE_CLASS
  testId?: string
  className?: string
}

/**
 * A count of what is new (unread messages, waiting proposals): a primary
 * pill, as quiet as a keycap, the same wherever it shows.
 */
export function CountBadge({
  count,
  label,
  size = 'default',
  testId,
  className = '',
}: CountBadgeProps) {
  if (count <= 0) return null
  return (
    <>
      {label && <span className="sr-only">{label}</span>}
      <span
        aria-hidden
        data-testid={testId}
        className={`inline-flex flex-shrink-0 items-center justify-center rounded-full bg-primary font-medium leading-none text-white tabular-nums ${SIZE_CLASS[size]} ${className}`}
      >
        {count > 99 ? '99+' : count}
      </span>
    </>
  )
}
