import { runSyncCycle } from '../../sync/runSyncCycle'
import { getSyncConfig, upsertSyncConfig } from '../../sync/syncConfigStore'
import type { AutomationProvider } from '../list/types'

/** The church's computers kept alike. */
export const syncProvider: AutomationProvider = {
  kind: 'sync',
  type: 'background',
  view: ['settings.view'],
  change: 'settings.edit',
  onlyHere: true,
  keepsRunning: true,
  list: async () => [
    {
      key: 'sync',
      what: { kind: 'sync' },
      enabled: (await getSyncConfig()).syncEnabled,
      problems: [],
    },
  ],
  setEnabled: async (_, syncEnabled) => {
    await upsertSyncConfig({ syncEnabled })
    // As in Settings: it starts right away.
    if (syncEnabled) void runSyncCycle()
  },
}
