import { CountBadge } from '~/ui/badge'
import { countOf } from './unread-badge'

/**
 * The collapsed sidebar's unread count, on the page's icon (named by the
 * row's title).
 */
export function UnreadDot({
  pageId,
  count,
}: {
  pageId: string
  count: string
}) {
  return (
    <CountBadge
      count={countOf(count)}
      size="small"
      testId={`sidebar-unread-dot-${pageId}`}
      className="absolute -top-1.5 -right-2 hidden md:inline-flex"
    />
  )
}
