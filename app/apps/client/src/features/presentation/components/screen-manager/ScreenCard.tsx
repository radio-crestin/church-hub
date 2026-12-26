import { useOthersOnTheme } from './hooks/useOthersOnTheme'
import { ScreenIdleSettings } from './ScreenIdleSettings'
import { ScreenMonitorPicker } from './ScreenMonitorPicker'
import { ScreenMoreOptions } from './ScreenMoreOptions'
import { ScreenThemeSection } from './ScreenThemeSection'
import { ScreenWindowRow } from './ScreenWindowRow'
import type { Screen } from '../../types'

interface ScreenCardProps {
  screen: Screen
  /** Opens its theme in the editor. */
  onEditTheme: () => void
  /** The previews mirror this screen (chosen, or the main one by default). */
  isShownInPreviews: boolean
}

/**
 * The chosen screen in Settings → Screens (its tab names it): its theme
 * first, then what it shows when nothing is live, its window and its monitor.
 * What a church sets once waits under "More options". Its rows follow the
 * card's own width: beside the two sidebars a tablet leaves it narrow.
 */
export function ScreenCard({
  screen,
  onEditTheme,
  isShownInPreviews,
}: ScreenCardProps) {
  const others = useOthersOnTheme(screen)

  return (
    <div
      role="tabpanel"
      aria-label={screen.name}
      data-testid="screen-card"
      data-screen-id={screen.id}
      className="@container divide-y divide-line rounded-xl border border-line bg-panel px-3 md:px-4"
    >
      <ScreenThemeSection
        screen={screen}
        others={others}
        onEdit={onEditTheme}
      />
      <ScreenIdleSettings screen={screen} isThemeShared={others.length > 0} />
      <ScreenWindowRow screen={screen} />
      <ScreenMonitorPicker screen={screen} />
      <ScreenMoreOptions
        screen={screen}
        isShownInPreviews={isShownInPreviews}
      />
    </div>
  )
}
