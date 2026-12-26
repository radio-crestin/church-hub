import type { ScreenWithConfigs } from '../types'

/** The screen as it is, but with its clock hidden, for a preview without one. */
export function withoutClock(screen: ScreenWithConfigs): ScreenWithConfigs {
  const { clockConfig } = screen.globalSettings
  if (!clockConfig || clockConfig.hidden) return screen
  return {
    ...screen,
    globalSettings: {
      ...screen.globalSettings,
      clockConfig: { ...clockConfig, hidden: true },
    },
  }
}
