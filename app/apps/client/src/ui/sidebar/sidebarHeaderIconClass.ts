/** A 32px icon link in the sidebar's header (the bell, Settings), selected on its page. */
export function sidebarHeaderIconClass(isActive: boolean): string {
  return `relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
    isActive
      ? 'bg-selected text-fg'
      : 'text-fg-label hover:bg-hover hover:text-fg'
  }`
}
