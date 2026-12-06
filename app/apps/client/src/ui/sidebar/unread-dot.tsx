/**
 * The collapsed sidebar's sign that a page has unread messages: a primary dot
 * on its icon, as the notifications bell has.
 */
export function UnreadDot({ pageId }: { pageId: string }) {
  return (
    <span
      aria-hidden
      data-testid={`sidebar-unread-dot-${pageId}`}
      className="hidden md:block absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary ring-2 ring-panel"
    />
  )
}
