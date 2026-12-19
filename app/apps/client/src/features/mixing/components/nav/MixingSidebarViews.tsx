import type { SidebarSubmenuVariant } from '~/ui/sidebar/sidebar-submenu-types'
import { MixingSidebarViewLink } from './MixingSidebarViewLink'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'
import { useVisibleMixingViews } from '../../hooks/useVisibleMixingViews'

interface MixingSidebarViewsProps {
  variant: SidebarSubmenuVariant
  onNavigate: () => void
}

/** Mixing's views in the sidebar, in their order (the keys 1-8). */
export function MixingSidebarViews({
  variant,
  onNavigate,
}: MixingSidebarViewsProps) {
  const current = useCurrentMixingView()
  return useVisibleMixingViews(current ?? undefined).map((view) => (
    <MixingSidebarViewLink
      key={view}
      view={view}
      isCurrent={view === current}
      variant={variant}
      onNavigate={onNavigate}
    />
  ))
}
