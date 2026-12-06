interface UnreadBadgeProps {
  pageId: string
  count: string
  /** Read out instead of the number: "3 unread". */
  label: string
  isCollapsed: boolean
}

/**
 * A page's unread count at the end of its sidebar row: a primary pill, as
 * quiet as a keycap. The collapsed sidebar shows an UnreadDot instead.
 */
export function UnreadBadge({
  pageId,
  count,
  label,
  isCollapsed,
}: UnreadBadgeProps) {
  return (
    <>
      <span className="sr-only">{label}</span>
      <span
        aria-hidden
        data-testid={`sidebar-unread-${pageId}`}
        className={`ml-auto h-[18px] min-w-[18px] px-1.5 inline-flex flex-shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium leading-none text-white tabular-nums ${isCollapsed ? 'md:hidden' : ''}`}
      >
        {count}
      </span>
    </>
  )
}
