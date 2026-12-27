import { useAppAutostart } from '~/features/app-autostart'
import type { AutomationItem } from '../types'

/** Opening Church Hub with the computer, as one more automation; null anywhere but in the desktop app. */
export function useAppAutostartItem() {
  const { enabled, change } = useAppAutostart()
  const item: AutomationItem | null =
    enabled === null
      ? null
      : {
          key: 'appAutostart',
          type: 'background',
          what: { kind: 'appAutostart' },
          enabled,
          paused: false,
          canChange: true,
          problems: [],
          lastRunAt: null,
        }
  return { item, change }
}
