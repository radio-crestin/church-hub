import { ChurchAvatar } from './ChurchAvatar'

/** The church open, as a plain header: what the switcher shows when there is no other church. */
export function ChurchHeader({
  name,
  isCollapsed,
}: {
  name: string
  isCollapsed: boolean
}) {
  return (
    <div
      className={`flex min-h-11 items-center gap-2.5 px-1.5 md:min-h-10 ${isCollapsed ? 'md:justify-center' : ''}`}
      title={isCollapsed ? name : undefined}
      data-testid="church-header"
    >
      <ChurchAvatar name={name} />
      <span
        className={`min-w-0 flex-1 truncate text-sm font-medium text-fg ${isCollapsed ? 'md:hidden' : ''}`}
        data-testid="church-switcher-name"
      >
        {name}
      </span>
    </div>
  )
}
