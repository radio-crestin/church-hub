import type { WorkspaceSection } from '../types'

interface WorkspaceSectionButtonProps {
  id: string
  title: string
  section: WorkspaceSection
  onClick: () => void
}

/**
 * A section's button in the bar: its icon, and under it its name, read from
 * top to bottom. On a window too short for every name they are cut, never the
 * icons, and the tooltip says the whole one.
 */
export function WorkspaceSectionButton({
  id,
  title,
  section: { icon: Icon, isShown, badge },
  onClick,
}: WorkspaceSectionButtonProps) {
  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={isShown}
      data-tooltip={title}
      onClick={onClick}
      data-testid={`workspace-section-${id}`}
      className={`relative flex min-h-9 w-9 shrink flex-col items-center gap-1 rounded-lg py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus touch:min-h-11 touch:w-11 ${
        isShown
          ? 'bg-selected text-fg'
          : 'text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      <Icon size={16} strokeWidth={1.5} className="flex-none" aria-hidden />
      <span className="min-h-0 truncate text-xs font-medium [writing-mode:vertical-rl]">
        {title}
      </span>
      {badge && (
        <span className="absolute top-0.5 right-0.5 flex">{badge}</span>
      )}
    </button>
  )
}
