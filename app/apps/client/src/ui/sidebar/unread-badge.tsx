import { CountBadge } from '~/ui/badge'

interface UnreadBadgeProps {
  pageId: string
  count: string
  /** Read out instead of the number: "3 unread". */
  label: string
  isCollapsed: boolean
}

/** "3" or "99+" as the number CountBadge shows. */
export const countOf = (count: string) =>
  count.endsWith('+') ? 100 : Number.parseInt(count, 10)

/**
 * A page's unread count at the end of its sidebar row. The collapsed
 * sidebar shows it on the page's icon instead (UnreadDot).
 */
export function UnreadBadge({
  pageId,
  count,
  label,
  isCollapsed,
}: UnreadBadgeProps) {
  return (
    <CountBadge
      count={countOf(count)}
      label={label}
      testId={`sidebar-unread-${pageId}`}
      className={`ml-auto ${isCollapsed ? 'md:hidden' : ''}`}
    />
  )
}
