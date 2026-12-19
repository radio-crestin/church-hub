import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { ScreenManager } from '~/features/presentation/components/screen-manager/ScreenManager'
import { SettingsLeafGuard } from '~/features/settings'

interface ScreensSearch {
  /** The screen whose settings show. */
  screen?: number
}

export const Route = createFileRoute('/settings/screens')({
  component: ScreenSettings,
  validateSearch: (search: Record<string, unknown>): ScreensSearch => {
    const screen = Number(search.screen)
    return Number.isInteger(screen) && screen > 0 ? { screen } : {}
  },
})

function ScreenSettings() {
  const { screen } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <SettingsLeafGuard itemId="screens">
      <ScreenManager
        selectedId={screen}
        onSelect={(id) => navigate({ search: { screen: id }, replace: true })}
      />
    </SettingsLeafGuard>
  )
}
